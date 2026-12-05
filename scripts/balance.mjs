// Runs the balance round-robin across all CPU cores and prints a report. See test/balance.ts.
import { build } from "esbuild";
import { spawn } from "node:child_process";
import os from "node:os";
await build({ entryPoints: ["test/balance.ts"], bundle: true, platform: "node", format: "esm", outfile: "node_modules/.cache/balance.mjs", logLevel: "error" });
const n = Math.max(1, os.cpus().length - 1);
const parts = await Promise.all(Array.from({ length: n }, (_, i) => new Promise((res, rej) => {
  let buf = "";
  const p = spawn("node", ["node_modules/.cache/balance.mjs"], { env: { ...process.env, SLICE: `${i}/${n}` } });
  p.stdout.on("data", (d) => (buf += d)); p.stderr.on("data", (d) => process.stderr.write(d));
  p.on("close", (c) => (c ? rej(new Error("worker " + i + " exit " + c)) : res(JSON.parse(buf))));
})));
const all = {}; let t0 = 0, gm = 0, mg = 0;
for (const { out, side } of parts) { t0 += side.team0Wins; gm += side.games; mg += side.margin; for (const [a, o] of Object.entries(out)) Object.assign((all[a] ??= {}), o); }
const rows = Object.entries(all).map(([team, opps]) => {
  const s = { w: 0, l: 0, t: 0, pf: 0, pa: 0, n: 0, dnf: 0, dunks: 0, tpm: 0, fga: 0, fgm: 0, blk: 0, stl: 0, reb: 0 };
  for (const r of Object.values(opps)) for (const k in s) s[k] += r[k];
  return { team, ...s, wp: (s.w + s.t / 2) / s.n, worst: Math.min(...Object.values(opps).map((r) => (r.w + r.t / 2) / r.n)), best: Math.max(...Object.values(opps).map((r) => (r.w + r.t / 2) / r.n)) };
}).sort((a, b) => b.wp - a.wp);
const pct = (x) => (100 * x).toFixed(1).padStart(5) + "%";
console.log(`\n${gm} games. Side 0 (tips first) won ${pct(t0 / gm)}.  Avg margin: ${(mg / gm).toFixed(1)}.  DNF: ${rows.reduce((a, r) => a + r.dnf, 0)}\n`);
console.log("team".padEnd(24) + "win%    worst   best   pts/g  opp/g  dunks  3pm   fg%   blk  stl  reb  (per team-game)");
for (const r of rows) {
  const g = r.n;
  console.log(r.team.padEnd(22) + pct(r.wp) + "  " + pct(r.worst) + " " + pct(r.best) + "  " + (r.pf / g).toFixed(0).padStart(4) + "   " + (r.pa / g).toFixed(0).padStart(4) + "   " + (r.dunks / g).toFixed(1).padStart(4) + " " + (r.tpm / g).toFixed(1).padStart(5) + " " + (100 * r.fgm / Math.max(1, r.fga)).toFixed(0).padStart(4) + "% " + (r.blk / g).toFixed(1).padStart(4) + " " + (r.stl / g).toFixed(1).padStart(4) + " " + (r.reb / g).toFixed(1).padStart(4));
}
import fs from "node:fs"; fs.mkdirSync("node_modules/.cache", { recursive: true });
fs.writeFileSync("node_modules/.cache/balance-result.json", JSON.stringify(all));
