// Builds dunk-viewer.html: every dunk and layup animation looping on one page, for review. Open the file in a browser.
import { build } from "esbuild";
import { writeFileSync } from "node:fs";
const r = await build({ entryPoints: ["scripts/dunk-viewer-entry.js"], bundle: true, write: false, format: "iife", minify: true });
const js = r.outputFiles[0].text.replace(/<\/script/g, "<\\/script");
const html = `<!doctype html><meta charset="utf-8"><title>Dunk Review</title>
<style>body{background:#14102a;color:#e8e4ff;font:14px system-ui;margin:0;padding:16px 24px}
h1{margin:0 0 8px}h2{margin:24px 0 8px;color:#ffd23f;font-size:16px}
.bar{display:flex;gap:20px;align-items:center;flex-wrap:wrap;position:sticky;top:0;background:#14102a;padding:8px 0;z-index:2}
.row{display:flex;gap:12px;flex-wrap:wrap}.card{background:#0b0918;border:1px solid #3a3550}.card canvas{display:block}
.card div{padding:6px 8px;font-weight:600}</style>
<h1>Dunk Review</h1>
<div class="bar"><button id="pause">Pause</button>
<label>Speed <input id="speed" type="range" min="0.1" max="2" step="0.05" value="1"> <span id="sv">1.00x</span></label>
<label>Facing <input id="facing" type="range" min="0" max="6.28" step="0.785" value="0"></label>
<label><input id="ball" type="checkbox" checked> Ball</label></div>
<p style="color:#8a86a8">Schematic: motion toward the rim is approximate; the poses are the real sprite animations. Set Facing to 0 for side view, 1.57 faces the camera.</p>
<div id="root"></div><script>${js}</script>`;
writeFileSync("dunk-viewer.html", html);
console.log("wrote dunk-viewer.html", (html.length / 1024) | 0, "KB");
