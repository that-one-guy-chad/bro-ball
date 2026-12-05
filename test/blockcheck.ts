import { createGame, step } from "../src/sim/sim";
import { cpuInput, createBrain } from "../src/sim/ai";
import type { PlayerSetup } from "../src/sim/types";
let seen = 0, ok = 0, bad: string[] = [];
for (let g = 0; g < 400 && seen < 40; g++) {
  const setups: PlayerSetup[] = [0, 1, 2, 3].map((i) => ({ name: "P" + i, team: (i < 2 ? 0 : 1) as 0 | 1, human: false, look: i, archetype: "power", ratings: i % 2 ? { dnk: 5, blk: 5 } : { dnk: 4, blk: 4 } }));
  const st = createGame(setups, { quarterSeconds: 120, quarters: 4, cpuLevel: "pro", seed: 300 + g });
  const brains = st.players.map((p) => createBrain(p.id + g));
  let t = 0;
  while (st.phase !== "over" && t++ < 60 * 60 * 20 && seen < 40) {
    step(st, st.players.map((p) => cpuInput(st, p, brains[p.id], "pro")));
    for (const e of st.events) if (e.type === "block" && e.on === "dunk") {
      seen++; const v = st.players[e.victim], b = st.players[e.player];
      const c = [st.ball.state === "held" && st.ball.holder === b.id, v.knockdown > 0.6, v.stun > v.knockdown, st.possession === b.team];
      if (c.every(Boolean)) ok++; else bad.push(JSON.stringify(c));
    }
    st.events.length = 0;
  }
}
console.log(`blocked dunks checked ${seen}, correct ${ok}`, bad.slice(0, 5));
