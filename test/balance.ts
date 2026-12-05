// Balance sim: round-robin of two-player teams built from stat "builds", CPU vs CPU, headless.
// Usage: node scripts/balance.mjs   (env: GAMES per matchup, LEVEL, QSEC). Worker mode: SLICE=i/n prints JSON.
import { createGame, step } from "../src/sim/sim";
import { cpuInput, createBrain } from "../src/sim/ai";
import { RATING_BUDGET, RATING_MAX, type Ratings } from "../src/sim/archetypes";
import type { PlayerSetup } from "../src/sim/types";
import { TUNING, type CpuLevel } from "../src/sim/tuning";

type R = [number, number, number, number, number, number, number, number]; // spd pas stl dnk blk thr reb pow
const mk = (a: R): Ratings => ({ spd: a[0], pas: a[1], stl: a[2], dnk: a[3], blk: a[4], thr: a[5], reb: a[6], pow: a[7] });
import { ROSTER } from "../src/client/roster/roster";
import { SEEDS } from "../src/client/roster/seeds";
// ROSTER=1: the real players (no Rocky) instead of the generic builds. Ratings are the built-in ones, not league edits.
const REAL: Record<string, Ratings> = {};
for (const c of [...ROSTER, ...SEEDS.filter((s) => !ROSTER.some((r) => r.id === s.id))]) if (c.archetype !== "dog" && c.ratings.spd != null) REAL[c.name] = c.ratings as Ratings;
export const BUILDS: Record<string, Ratings> = process.env.ROSTER ? REAL : {
  balanced: mk([3, 3, 3, 3, 3, 3, 3, 3]),
  shooter: mk([4, 3, 2, 1, 2, 5, 4, 3]),
  dunker: mk([4, 2, 2, 5, 3, 1, 3, 4]),
  defender: mk([3, 2, 5, 1, 5, 1, 4, 3]),
  speedster: mk([5, 4, 4, 3, 1, 2, 2, 3]),
  bruiser: mk([2, 1, 3, 3, 4, 1, 5, 5]),
  playmaker: mk([4, 5, 4, 2, 2, 3, 2, 2]),
};
if (!process.env.ROSTER) for (const [k, r] of Object.entries(BUILDS)) {
  const sum = Object.values(r).reduce((a, b) => a + b, 0);
  if (sum !== RATING_BUDGET || Math.max(...Object.values(r)) > RATING_MAX) throw new Error(`build ${k} sums to ${sum}`);
}
const names = Object.keys(BUILDS);
export const TEAMS: [string, string][] = [];
for (let i = 0; i < names.length; i++) for (let j = i; j < names.length; j++) TEAMS.push([names[i], names[j]]);
const label = (t: [string, string]) => (t[0] === t[1] ? `2x ${t[0]}` : `${t[0]}+${t[1]}`);

if (process.env.TUNE) Object.assign(TUNING, JSON.parse(process.env.TUNE)); // e.g. TUNE='{"threeBase":0.5}'
const GAMES = Number(process.env.GAMES ?? 100);
const LEVEL = (process.env.LEVEL ?? "pro") as CpuLevel;
const QSEC = Number(process.env.QSEC ?? 120);

function play(a: [string, string], b: [string, string], seed: number) {
  const setups: PlayerSetup[] = [a[0], a[1], b[0], b[1]].map((n, i) => ({
    name: n, team: (i < 2 ? 0 : 1) as 0 | 1, human: false, look: i, archetype: "power", ratings: BUILDS[n],
  }));
  const st = createGame(setups, { quarterSeconds: QSEC, quarters: 4, cpuLevel: LEVEL, bs: (process.env.BS ?? "none") as "none" | "little" | "lot", seed });
  const brains = st.players.map((p) => createBrain(p.id + seed * 10));
  let ticks = 0;
  while (st.phase !== "over" && ticks < 60 * 60 * 25) {
    step(st, st.players.map((p) => cpuInput(st, p, brains[p.id], LEVEL)));
    st.events.length = 0;
    ticks++;
  }
  return { score: st.score, done: st.phase === "over", stats: st.players.map((p) => p.stats) };
}

const [si, sn] = (process.env.SLICE ?? "0/1").split("/").map(Number);
type Rec = { w: number; l: number; t: number; pf: number; pa: number; dnf: number; pts: number; dunks: number; tpm: number; fga: number; fgm: number; blk: number; stl: number; reb: number; n: number };
const rec = (): Rec => ({ w: 0, l: 0, t: 0, pf: 0, pa: 0, dnf: 0, pts: 0, dunks: 0, tpm: 0, fga: 0, fgm: 0, blk: 0, stl: 0, reb: 0, n: 0 });
const out: Record<string, Record<string, Rec>> = {}; // team -> opponent -> record
const side = { team0Wins: 0, games: 0, margin: 0 };
let m = 0;
for (let i = 0; i < TEAMS.length; i++) for (let j = i + 1; j < TEAMS.length; j++) {
  if (m++ % sn !== si) continue;
  const A = label(TEAMS[i]), B = label(TEAMS[j]);
  const ra = ((out[A] ??= {})[B] = rec()), rb = ((out[B] ??= {})[A] = rec());
  for (let g = 0; g < GAMES; g++) {
    const swap = g % 2 === 1; // alternate which team is on side 0 (home / tips first)
    const seed = 5000 + i * 100003 + j * 1009 + g;
    const res = swap ? play(TEAMS[j], TEAMS[i], seed) : play(TEAMS[i], TEAMS[j], seed);
    const [sa, sb] = swap ? [res.score[1], res.score[0]] : res.score;
    const [stA, stB] = swap ? [res.stats.slice(2), res.stats.slice(0, 2)] : [res.stats.slice(0, 2), res.stats.slice(2)];
    side.games++; side.margin += Math.abs(res.score[0] - res.score[1]); if (res.score[0] > res.score[1]) side.team0Wins++;
    for (const [r, f, a, st] of [[ra, sa, sb, stA], [rb, sb, sa, stB]] as const) {
      r.n++; r.pf += f; r.pa += a; if (!res.done) r.dnf++;
      if (f > a) r.w++; else if (f < a) r.l++; else r.t++;
      for (const s of st) { r.pts += s.pts; r.dunks += s.dunks; r.tpm += s.tpm; r.fga += s.fga; r.fgm += s.fgm; r.blk += s.blk; r.stl += s.stl; r.reb += s.reb; }
    }
  }
}
console.log(JSON.stringify({ out, side }));
