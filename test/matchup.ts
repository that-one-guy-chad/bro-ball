import { createGame, step } from "../src/sim/sim";
import { cpuInput, createBrain } from "../src/sim/ai";
import { TUNING } from "../src/sim/tuning";
import type { Ratings } from "../src/sim/archetypes";
const mk = (a: number[]): Ratings => ({ spd: a[0], pas: a[1], stl: a[2], dnk: a[3], blk: a[4], thr: a[5], reb: a[6], pow: a[7] });
const B: Record<string, Ratings> = { balanced: mk([3,3,3,3,3,3,3,3]), shooter: mk([4,3,2,1,2,5,4,3]), dunker: mk([4,2,2,5,3,1,3,4]), defender: mk([3,2,5,1,5,1,4,3]), speedster: mk([5,4,4,3,1,2,2,3]), bruiser: mk([2,1,3,3,4,1,5,5]), playmaker: mk([4,5,4,2,2,3,2,2]) };
if (process.env.TUNE) Object.assign(TUNING, JSON.parse(process.env.TUNE));
const [A, Bt] = process.argv.slice(2).map((s) => s.split("+"));
const N = 200; const tot = [0, 1].map(() => ({ pts: 0, fgm: 0, fga: 0, dunks: 0, tpm: 0, reb: 0, stl: 0, blk: 0, ast: 0, poss: 0 })); let wins = 0;
const per: Record<string, any> = {};
for (let g = 0; g < N; g++) {
  const swap = g % 2; const names = swap ? [...Bt, ...A] : [...A, ...Bt];
  const st = createGame(names.map((n, i) => ({ name: n, team: (i < 2 ? 0 : 1) as 0 | 1, human: false, look: i, archetype: "power" as const, ratings: B[n] })), { quarterSeconds: 120, quarters: 4, cpuLevel: "pro", seed: 77 + g });
  const br = st.players.map((p) => createBrain(p.id + g)); let t = 0;
  while (st.phase !== "over" && t++ < 60 * 60 * 25) { step(st, st.players.map((p) => cpuInput(st, p, br[p.id], "pro"))); st.events.length = 0; }
  const ta = swap ? 1 : 0; if (st.score[ta] > st.score[1 - ta]) wins++;
  st.players.forEach((p) => { const k = (p.team === ta ? 0 : 1); for (const f of Object.keys(p.stats)) if (f in tot[k]) (tot[k] as any)[f] += (p.stats as any)[f]; const key = (k ? "B:" : "A:") + p.name; (per[key] ??= { n: 0, pts: 0, fga: 0, fgm: 0, dunks: 0, tpm: 0 }); per[key].n++; per[key].pts += p.stats.pts; per[key].fga += p.stats.fga; per[key].fgm += p.stats.fgm; per[key].dunks += p.stats.dunks; per[key].tpm += p.stats.tpm; });
}
console.log(`${A.join("+")} wins ${(100 * wins / N).toFixed(0)}% vs ${Bt.join("+")}   (per game, per team)`);
tot.forEach((t, k) => console.log((k ? Bt : A).join("+").padEnd(20), Object.entries(t).filter(([f]) => f !== "poss").map(([f, v]) => `${f} ${(v / N).toFixed(1)}`).join("  ")));
for (const [k, v] of Object.entries(per)) console.log(k.padEnd(16), `pts ${(v.pts / v.n).toFixed(1)} fga ${(v.fga / v.n).toFixed(1)} fg ${(100 * v.fgm / v.fga).toFixed(0)}% dunks ${(v.dunks / v.n).toFixed(1)} 3pm ${(v.tpm / v.n).toFixed(1)}`);
