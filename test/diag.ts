import { createGame, step } from "../src/sim/sim";
import { cpuInput, createBrain } from "../src/sim/ai";
import { TUNING } from "../src/sim/tuning";
import type { Ratings } from "../src/sim/archetypes";
import type { PlayerSetup } from "../src/sim/types";
const mk = (a: number[]): Ratings => ({ spd: a[0], pas: a[1], stl: a[2], dnk: a[3], blk: a[4], thr: a[5], reb: a[6], pow: a[7] });
const B: Record<string, Ratings> = {
  balanced: mk([3, 3, 3, 3, 3, 3, 3, 3]), shooter: mk([4, 3, 2, 1, 2, 5, 4, 3]), dunker: mk([4, 2, 2, 5, 3, 1, 3, 4]),
  defender: mk([3, 2, 5, 1, 5, 1, 4, 3]), speedster: mk([5, 4, 4, 3, 1, 2, 2, 3]), bruiser: mk([2, 1, 3, 3, 4, 1, 5, 5]), playmaker: mk([4, 5, 4, 2, 2, 3, 2, 2]),
  // single-variable variants of balanced (still 24 points)
  "bal thr1 pas5": mk([3, 5, 3, 3, 3, 1, 3, 3]),
  "bal dnk1 pas5": mk([3, 5, 3, 1, 3, 3, 3, 3]),
  "bal thr5 pas1": mk([3, 1, 3, 3, 3, 5, 3, 3]),
  "bal dnk5 pas1": mk([3, 1, 3, 5, 3, 3, 3, 3]),
  "bal thr1 dnk5": mk([3, 3, 3, 5, 3, 1, 3, 3]),
};
const BASE = { ...TUNING } as Record<string, any>;
const tune = (o: Record<string, number>) => { Object.assign(TUNING, BASE, o); };
type Prof = { n: number; dunkTry: number; dunkMake: number; blkDunk: number; jump: number; three: number; threeMake: number; twoMake: number; layMake: number; blk: number; pts: number; tov: number };
function run(a: string, b: string, games: number) {
  let wins = 0, ties = 0; const prof: Prof[] = [0, 1].map(() => ({ n: 0, dunkTry: 0, dunkMake: 0, blkDunk: 0, jump: 0, three: 0, threeMake: 0, twoMake: 0, layMake: 0, blk: 0, pts: 0, tov: 0 }));
  for (let g = 0; g < games; g++) {
    const swap = g % 2 === 1; const A = a.split('+'), Bn = b.split('+'); if (A.length < 2) A.push(A[0]); if (Bn.length < 2) Bn.push(Bn[0]); const names = swap ? [...Bn, ...A] : [...A, ...Bn];
    const setups: PlayerSetup[] = names.map((n, i) => ({ name: n, team: (i < 2 ? 0 : 1) as 0 | 1, human: false, look: i, archetype: "power", ratings: B[n] }));
    const st = createGame(setups, { quarterSeconds: 120, quarters: 4, cpuLevel: "pro", seed: 900 + g });
    const brains = st.players.map((p) => createBrain(p.id + g * 10));
    const ta = swap ? 1 : 0; let t = 0;
    while (st.phase !== "over" && t < 60 * 60 * 25) {
      step(st, st.players.map((p) => cpuInput(st, p, brains[p.id], "pro")));
      for (const e of st.events) {
        if (e.type === "dunkStart") { const tm = st.players[e.player].team; prof[tm === ta ? 0 : 1].dunkTry++; }
        if (e.type === "shot") { const tm = st.players[e.player].team; prof[tm === ta ? 0 : 1].jump++; if (e.three) prof[tm === ta ? 0 : 1].three++; }
        if (e.type === "score") { const pr = prof[e.team === ta ? 0 : 1]; if (e.kind === "dunk") pr.dunkMake++; else if (e.kind === "three") pr.threeMake++; else if (e.kind === "two") pr.twoMake++; else pr.layMake++; }
        if (e.type === "block") { const tm = st.players[e.player].team; prof[tm === ta ? 0 : 1].blk++; if (e.on === "dunk") prof[tm === ta ? 1 : 0].blkDunk++; }
      }
      st.events.length = 0; t++;
    }
    const sa = st.score[ta], sb = st.score[1 - ta]; if (sa > sb) wins++; else if (sa === sb) ties++;
    prof[0].pts += sa; prof[1].pts += sb; prof[0].n++; prof[1].n++;
  }
  return { wp: (wins + ties / 2) / games, prof };
}
const G = Number(process.env.GAMES ?? 300);
const mode = process.env.MODE ?? "profile";
const f = (x: number, n: number) => (x / n).toFixed(1);
if (mode === "profile") {
  console.log("each build (2x) vs 2x balanced, per team-game:  win%  pts | dunk att/make/%  | jumpers  threes att/make/%  | other 2s made | blocked-dunks-against");
  for (const nm of ["balanced", "shooter", "dunker", "defender", "speedster", "bruiser", "playmaker"]) {
    tune({}); const r = run(nm, "balanced", G); const p = r.prof[0], n = p.n;
    console.log(nm.padEnd(10), (100 * r.wp).toFixed(0).padStart(3) + "%", f(p.pts, n).padStart(5), "| dunk", f(p.dunkTry, n), f(p.dunkMake, n), (100 * p.dunkMake / Math.max(1, p.dunkTry)).toFixed(0) + "%", "| jump", f(p.jump, n), "3s", f(p.three, n), f(p.threeMake, n), (100 * p.threeMake / Math.max(1, p.three)).toFixed(0) + "%", "| 2s", f(p.twoMake + p.layMake, n), "| dunk-blocked", f(r.prof[1].blkDunk, n));
  }
} else {
  const pairs = JSON.parse(process.env.PAIRS!) as [string, string][];
  const tunes = JSON.parse(process.env.TUNES!) as Record<string, Record<string, number>>;
  for (const [label, o] of Object.entries(tunes)) {
    tune(o); const row = pairs.map(([a, b]) => `${a} vs ${b}: ${(100 * run(a, b, G).wp).toFixed(0)}%`).join("   ");
    console.log(label.padEnd(26), row);
  }
}
