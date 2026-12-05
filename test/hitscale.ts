// Dev check: how each hitbox scale changes shoves, blocks, dunks and scoring in CPU vs CPU games.
import { createGame, step } from "../src/sim/sim";
import { cpuInput, createBrain } from "../src/sim/ai";
import { scaleHitbox, type HitboxKind } from "../src/sim/tuning";
import type { PlayerSetup } from "../src/sim/types";

const GAMES = Number(process.env.GAMES ?? 16), QSEC = 60;
const R = [[3, 3, 3, 3, 3, 3, 3, 3], [4, 3, 2, 1, 2, 5, 4, 3], [4, 2, 2, 5, 3, 1, 3, 4], [3, 2, 5, 1, 5, 1, 4, 3]];
function run(): Record<string, number> {
  const t = { shoves: 0, blocks: 0, dunks: 0, dunkAtt: 0, pts: 0, fga: 0, fgm: 0 };
  for (let g = 0; g < GAMES; g++) {
    const setups: PlayerSetup[] = [0, 1, 2, 3].map((i) => {
      const a = R[(i + g) % 4];
      return { name: "p" + i, team: (i < 2 ? 0 : 1) as 0 | 1, human: false, look: i, archetype: "power", ratings: { spd: a[0], pas: a[1], stl: a[2], dnk: a[3], blk: a[4], thr: a[5], reb: a[6], pow: a[7] } };
    });
    const st = createGame(setups, { quarterSeconds: QSEC, quarters: 4, cpuLevel: "pro", seed: 900 + g });
    const brains = st.players.map((p) => createBrain(p.id + g));
    for (let n = 0; st.phase !== "over" && n < 60 * 60 * 15; n++) {
      step(st, st.players.map((p) => cpuInput(st, p, brains[p.id], "pro")));
      for (const e of st.events) if (e.type === "shove") t.shoves++;
      st.events.length = 0;
    }
    for (const p of st.players) { t.blocks += p.stats.blk; t.dunks += p.stats.dunks; t.pts += p.stats.pts; t.fga += p.stats.fga; t.fgm += p.stats.fgm; }
  }
  return t;
}
console.log("games per cell:", GAMES);
for (const kind of ["shove", "dunks", "block"] as HitboxKind[]) {
  console.log(`\n${kind.toUpperCase()}  scale | shoves/g blocks/g dunks/g  fg%   pts/g(both teams)`);
  for (const m of [0.5, 1, 1.5, 2, 3]) {
    scaleHitbox(kind, m);
    const t = run();
    console.log(`  ${m.toFixed(2).padStart(5)}x | ${(t.shoves / GAMES).toFixed(1).padStart(7)} ${(t.blocks / GAMES).toFixed(1).padStart(8)} ${(t.dunks / GAMES).toFixed(1).padStart(7)}  ${(100 * t.fgm / t.fga).toFixed(0).padStart(3)}%  ${(t.pts / GAMES).toFixed(0).padStart(5)}`);
  }
  scaleHitbox(kind, 1);
}
