import { createGame, step } from "../src/sim/sim";
import { cpuInput, createBrain } from "../src/sim/ai";
import type { PlayerSetup } from "../src/sim/types";
const R = [{ spd: 3, pas: 3, stl: 3, dnk: 1, blk: 3, thr: 1, reb: 3, pow: 3 }, { spd: 3, pas: 3, stl: 3, dnk: 5, blk: 3, thr: 1, reb: 3, pow: 3 }];
const n = [0, 0, 0, 0].map(() => ({ a: 0, m: 0 })); let bad = 0;
for (let g = 0; g < 300; g++) {
  const setups: PlayerSetup[] = [0, 1, 2, 3].map((i) => ({ name: "P" + i, team: (i < 2 ? 0 : 1) as 0 | 1, human: false, look: i, archetype: "power", ratings: R[i % 2] }));
  const st = createGame(setups, { quarterSeconds: 120, quarters: 4, cpuLevel: "pro", seed: 40 + g });
  const brains = st.players.map((p) => createBrain(p.id + g));
  const before = new Map<number, number>(); let t = 0;
  while (st.phase !== "over" && t++ < 60 * 60 * 20) {
    const pre = st.players.map((p) => p.rimMisses);
    step(st, st.players.map((p) => cpuInput(st, p, brains[p.id], "pro")));
    st.players.forEach((p, i) => {
      if (p.rimMisses > pre[i]) { n[Math.min(pre[i], 3)].a++; if (pre[i] >= 3 && p.rimMisses !== pre[i] + 1) bad++; }
      else if (pre[i] > 0 && p.rimMisses === 0) { n[Math.min(pre[i], 3)].a++; n[Math.min(pre[i], 3)].m++; }
      else if (pre[i] === 0 && p.rimMisses === 0 && st.events.some((e) => e.type === "score" && (e.kind === "dunk" || e.kind === "layup") && e.player === i)) { n[0].a++; n[0].m++; }
    });
    st.events.length = 0;
  }
}
console.log("make rate at the rim by straight misses before:", n.map((x, k) => `${k === 3 ? "3+" : k}: ${(100 * x.m / Math.max(1, x.a)).toFixed(0)}% (${x.a})`).join("  "));
