// Renders the film frame by frame and encodes it with its soundtrack.
//   node demo/render.mjs                  the film        -> demo/upshift-demo.mp4
//   node demo/render.mjs --stills 1,4.5   review stills   -> demo/out/still-<t>.png
//   SAMPLES=4 FPS=30 node demo/render.mjs --draft          -> demo/out/draft.mp4
// Finished frames are kept in demo/out/frames, so an interrupted render resumes.
import { chromium } from "@playwright/test";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { bundle } from "./build.mjs";
import { soundtrack } from "./sound.mjs";

const here = path.dirname(fileURLToPath(import.meta.url)), out = path.join(here, "out");
const arg = (n) => { const i = process.argv.indexOf(n); return i < 0 ? null : process.argv[i + 1] ?? ""; };
const FPS = Number(process.env.FPS || 60), SAMPLES = Number(process.env.SAMPLES || 8), WORKERS = Number(process.env.WORKERS || 2);
const draft = arg("--draft") !== null;
fs.mkdirSync(out, { recursive: true });
await bundle();

async function open() {
  const browser = await chromium.launch({ executablePath: process.env.UPSHIFT_CHROMIUM_PATH || undefined, args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--force-color-profile=srgb", "--disable-lcd-text"] });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on("pageerror", (e) => console.error("page:", e.message));
  page.on("console", (m) => m.type() === "error" && console.error("page:", m.text().slice(0, 600)));
  await page.goto(`file://${path.join(here, "film.html")}?render&samples=${SAMPLES}`);
  await page.waitForFunction(() => window.ready === true, null, { timeout: 120_000 });
  const shot = async (t, file) => { await page.evaluate((t) => window.film.render(t), t); fs.writeFileSync(file, await page.screenshot({ type: "png" })); };
  return { browser, page, shot };
}

if (arg("--profile")) { const w = await open(); for (const t of arg("--profile").split(",").map(Number)) console.log(t, JSON.stringify(await w.page.evaluate((t) => window.film.profile(t), t))); await w.browser.close(); process.exit(0); }
const stills = arg("--stills");
if (stills) {
  const w = await open();
  for (const t of stills.split(",").map(Number)) { const a = Date.now(); await w.shot(t, path.join(out, `still-${t.toFixed(2)}.png`)); console.log(t, `${Date.now() - a} ms`); }
  await w.browser.close();
  process.exit(0);
}

const frames = path.join(out, draft ? "draft" : "frames"); fs.mkdirSync(frames, { recursive: true });
const first = await open(), { dur, cues } = await first.page.evaluate(() => ({ dur: window.film.dur, cues: window.film.cues }));
const total = Math.round(dur * FPS), t0 = Date.now(); let next = 0, done = 0;
const name = (f) => path.join(frames, `${String(f).padStart(5, "0")}.png`);
async function work(w) {
  while (next < total) { const f = next++; if (!fs.existsSync(name(f))) { await w.shot(f / FPS, name(f) + ".tmp"); fs.renameSync(name(f) + ".tmp", name(f)); } if (++done % 30 === 0) console.log(`frame ${done}/${total}  ${((Date.now() - t0) / 1000).toFixed(0)}s`); }
  await w.browser.close();
}
await Promise.all([work(first), ...Array.from({ length: WORKERS - 1 }, () => open().then(work))]);
const wav = path.join(out, "soundtrack.wav"), mp4 = draft ? path.join(out, "draft.mp4") : path.join(here, "upshift-demo.mp4");
fs.writeFileSync(wav, soundtrack(cues, dur));
const r = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", path.join(frames, "%05d.png"), "-i", wav, "-c:v", "libx264", "-preset", "medium", "-crf", "21", "-maxrate", "18M", "-bufsize", "27M", "-profile:v", "high", "-pix_fmt", "yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-vf", "scale=out_color_matrix=bt709", "-c:a", "aac", "-b:a", "224k", "-movflags", "+faststart", mp4], { stdio: "inherit" });
if (r.status) process.exit(r.status);
console.log(`wrote ${path.relative(process.cwd(), mp4)}`);
