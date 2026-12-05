// Builds two single-file outputs: dist/index.html (a full page to host anywhere,
// including any static web host) and dist/artifact.html (the body-only page for a claude.ai artifact).
import { build } from "esbuild";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";

const res = await build({ entryPoints: ["src/client/main.ts"], bundle: true, minify: true, format: "iife", target: "es2020", write: false, logLevel: "error", loader: { ".jpg": "dataurl", ".png": "dataurl" } });
const js = res.outputFiles[0].text.replace(/<\/script/g, "<\\/script");
const head = readFileSync("src/client/shell/head.html", "utf8");
const body = readFileSync("src/client/shell/body.html", "utf8");
mkdirSync("dist", { recursive: true });
const full = readFileSync("index.html", "utf8")
  .replace("<!--HEAD-->", () => head)
  .replace("<!--BODY-->", () => body)
  .replace(/<script type="module" src="\/src\/client\/main.ts"><\/script>/, () => `<script>${js}</script>`);
writeFileSync("dist/index.html", full);
writeFileSync("dist/artifact.html", `<title>Bro Ball</title>\n${head}\n${body}\n<script>${js}</script>\n`);
console.log(`built dist/index.html (${(full.length / 1024).toFixed(0)} KB)`);
if (existsSync("public/sounds")) {
  rmSync("dist/sounds", { recursive: true, force: true });
  cpSync("public/sounds", "dist/sounds", { recursive: true });
  console.log("copied public/sounds -> dist/sounds");
}
