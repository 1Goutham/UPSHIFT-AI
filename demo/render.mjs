// Renders demo/film.html frame by frame and encodes it with the soundtrack.
//   node demo/render.mjs                 full film -> demo/upshift-demo.mp4
//   node demo/render.mjs --stills 1,4.5  PNG stills -> demo/out/still-<t>.png (for review)
import { chromium } from "@playwright/test";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { soundtrack } from "./sound.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const FPS = Number(process.env.FPS || 60);
const out = path.join(here, "out");
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ executablePath: process.env.UPSHIFT_CHROMIUM_PATH || undefined, args: ["--disable-lcd-text", "--force-color-profile=srgb"] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
await page.goto("file://" + path.join(here, "film.html") + "?render", { waitUntil: "load" });
await page.waitForFunction(() => window.ready === true);
const dur = await page.evaluate(() => window.DUR);
const frame = page.locator("#frame");

const stills = process.argv.indexOf("--stills");
if (stills > 0) {
  for (const t of process.argv[stills + 1].split(",").map(Number)) {
    await page.evaluate((t) => window.render(t), t);
    await frame.screenshot({ path: path.join(out, `still-${t.toFixed(2)}.png`) });
  }
  await browser.close();
  process.exit(0);
}

const cues = await page.evaluate(() => window.CUES);
const wav = path.join(out, "soundtrack.wav");
fs.writeFileSync(wav, soundtrack(cues, dur + 0.6));

const mp4 = path.join(here, "upshift-demo.mp4");
const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(FPS), "-i", "-", "-i", wav,
  "-c:v", "libx264", "-preset", "slow", "-crf", "15", "-pix_fmt", "yuv420p", "-tune", "animation",
  "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", mp4], { stdio: ["pipe", "inherit", "inherit"] });
const total = Math.round((dur + 0.6) * FPS);
const t0 = Date.now();
for (let f = 0; f < total; f++) {
  await page.evaluate((t) => window.render(t), f / FPS);
  const buf = await frame.screenshot({ type: "png" });
  if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once("drain", r));
  if (f % 60 === 0) process.stdout.write(`\rframe ${f}/${total}  ${((Date.now() - t0) / 1000).toFixed(0)}s`);
}
ff.stdin.end();
await new Promise((r) => ff.on("close", r));
await browser.close();
console.log(`\nwrote ${path.relative(process.cwd(), mp4)}`);
