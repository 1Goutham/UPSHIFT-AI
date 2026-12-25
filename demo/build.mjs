// Bundles the film into one file with its images and fonts inlined, so film.html opens straight from disk.
import { build } from "esbuild";
import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
export const bundle = () => build({ entryPoints: [path.join(here, "src/film.js")], outfile: path.join(here, "film.bundle.js"), bundle: true, format: "iife", minify: true, target: "es2022", loader: { ".png": "dataurl", ".woff": "dataurl" }, logLevel: "warning" });
