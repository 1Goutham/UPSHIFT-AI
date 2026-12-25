import { expect, test, type Page } from "@playwright/test";

const PUBLIC = ["/", "/extension", "/login", "/signup"];
const PRIVATE = ["/app", "/app/refine", "/app/tokens", "/app/insights", "/app/memory", "/app/playbooks", "/app/settings", "/extension/connect"];

function watch(page: Page) {
  const problems: string[] = [];
  page.on("console", (m) => m.type() === "error" && problems.push(m.text()));
  page.on("pageerror", (e) => problems.push(e.message));
  page.on("response", (r) => r.status() >= 400 && problems.push(`${r.status()} ${r.url()}`));
  return problems;
}
async function sweep(page: Page, paths: string[], problems: string[]) {
  for (const path of paths)
    for (const [width, height] of [[1440, 900], [390, 844]]) {
      await page.setViewportSize({ width, height });
      const res = await page.goto(path, { waitUntil: "networkidle" });
      expect(res?.status(), path).toBe(200);
      expect(new URL(page.url()).pathname, "no unexpected redirect").toBe(path);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${path} at ${width}px scrolls sideways`).toBeLessThanOrEqual(0);
      expect(problems, `${path} at ${width}px`).toEqual([]);
    }
}

test("the deployment is healthy and serves the extension", async ({ request }) => {
  const health = await (await request.get("/api/health")).json();
  expect(health).toMatchObject({ status: "ok", db: { status: "ok" }, storage: "database" });
  const zip = await request.get("/upshift-extension.zip");
  expect(zip.status()).toBe(200);
  expect((await zip.body()).subarray(0, 2).toString()).toBe("PK");
});

test("every public page loads cleanly on desktop and phone", async ({ page }) => {
  await sweep(page, PUBLIC, watch(page));
});

test("a new account can use every page, refine and compress", async ({ page }) => {
  const problems = watch(page);
  await page.goto("/signup");
  await page.getByLabel("Name").fill("Prod");
  await page.getByLabel("Email").fill(`prod-${Date.now()}@example.com`);
  await page.getByLabel("Password").fill("correct-horse-battery");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/app$/);
  await sweep(page, PRIVATE, problems);

  await page.goto("/app/refine");
  await page.getByLabel("Prompt").fill("build me a cool website");
  await page.getByRole("button", { name: "Refine", exact: true }).click();
  await expect(page.getByText("Intent kept")).toBeVisible();
  await page.goto("/app/tokens");
  await page.getByRole("textbox", { name: "Prompt" }).fill("Hi! Could you please write a polite email to my landlord? Thanks!");
  await page.getByRole("button", { name: "Compress", exact: true }).click();
  await expect(page.getByText("Nothing lost")).toBeVisible();
  await page.goto("/app");
  await expect(page.getByText("prompt refined")).toBeVisible();
  expect(problems).toEqual([]);
});
