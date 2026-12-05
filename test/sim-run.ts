// Headless check: CPU-only games must finish, score sensibly and never produce NaN.
import { createGame, step } from "../src/sim/sim";
import { cpuInput, createBrain } from "../src/sim/ai";
import { ARCHETYPE_ORDER } from "../src/sim/archetypes";
import { COURT, TUNING } from "../src/sim/tuning";
import type { PlayerSetup } from "../src/sim/types";

const games = Number(process.env.GAMES ?? 12);
let fails = 0;
const three: Record<string, { a: number; m: number }> = {};
const totals = { pts: 0, dunks: 0, tpm: 0, blk: 0, stl: 0, reb: 0, fga: 0, fgm: 0, fire: 0, shotClock: 0, ticks: 0, jumpers: 0, dunkTries: 0, blkShot: 0, blkDunk: 0 };
for (let g = 0; g < games; g++) {
  const setups: PlayerSetup[] = [0, 1, 2, 3].map((i) => ({
    name: "CPU" + i, team: (i < 2 ? 0 : 1) as 0 | 1, human: false, look: i,
    archetype: ARCHETYPE_ORDER[(g + i * 2) % ARCHETYPE_ORDER.length],
  }));
  const st = createGame(setups, { quarterSeconds: 120, quarters: 4, cpuLevel: "pro", seed: 1000 + g });
  const brains = st.players.map((p) => createBrain(p.id + g * 10));
  let ticks = 0;
  while (st.phase !== "over" && ticks < 60 * 60 * 20) {
    const inputs = st.players.map((p) => cpuInput(st, p, brains[p.id], st.settings.cpuLevel));
    step(st, inputs);
    for (const e of st.events) {
      if (e.type === "onFire") totals.fire++;
      if (e.type === "shotClock") totals.shotClock++;
      if (e.type === "shot") {
        totals.jumpers++;
        if (e.three) (three[st.players[e.player].archetype] ??= { a: 0, m: 0 }).a++;
        const lb = st.players[e.player].lastBreak as any;
        if (process.env.BREAK && e.three && st.players[e.player].archetype === "sharpshooter" && lb) for (const k of ["deep", "contest", "timing", "chance"]) (globalThis as any)[k] = ((globalThis as any)[k] ?? 0) + lb[k];
      }
      if (e.type === "score" && e.kind === "three") (three[st.players[e.player].archetype] ??= { a: 0, m: 0 }).m++;
      if (e.type === "dunkStart") totals.dunkTries++;
      if (e.type === "block") { if (e.on === "dunk") totals.blkDunk++; else totals.blkShot++; }
    }
    st.events.length = 0;
    ticks++;
    for (const p of st.players) if (!Number.isFinite(p.x + p.y + p.z)) { console.log("NaN player", g); fails++; break; }
    if (!Number.isFinite(st.ball.x + st.ball.y + st.ball.z)) { console.log("NaN ball", g); fails++; break; }
  }
  totals.ticks += ticks;
  if (st.phase !== "over") { console.log(`game ${g} did not finish (q${st.quarter} ${st.phase})`); fails++; }
  const line = st.players.map((p) => `${p.archetype.slice(0, 5)} ${p.stats.pts}p ${p.stats.dunks}d ${p.stats.tpm}x3 ${p.stats.blk}b ${p.stats.stl}s`).join(" | ");
  console.log(`game ${g}: ${st.score[0]}-${st.score[1]} q${st.quarter}  ${line}`);
  for (const p of st.players) {
    totals.pts += p.stats.pts; totals.dunks += p.stats.dunks; totals.tpm += p.stats.tpm; totals.blk += p.stats.blk;
    totals.stl += p.stats.stl; totals.reb += p.stats.reb; totals.fga += p.stats.fga; totals.fgm += p.stats.fgm;
  }
}
const per = (k: keyof typeof totals) => (totals[k] / games).toFixed(1);
console.log(`per game: pts ${per("pts")} dunks ${per("dunks")} threes ${per("tpm")} blocks ${per("blk")} steals ${per("stl")} reb ${per("reb")} fg ${(100 * totals.fgm / Math.max(1, totals.fga)).toFixed(0)}% fire ${per("fire")} shotclock ${per("shotClock")}`);
console.log(`blocks: jumpers ${per("blkShot")} of ${per("jumpers")} (${(100 * totals.blkShot / Math.max(1, totals.jumpers)).toFixed(0)}%)  dunks ${per("blkDunk")} of ${per("dunkTries")} (${(100 * totals.blkDunk / Math.max(1, totals.dunkTries)).toFixed(0)}%)`);
if (process.env.BREAK) console.log(["deep", "contest", "timing", "chance"].map((k) => k + " " + ((globalThis as any)[k] / three.sharpshooter.a).toFixed(2)).join(" "));
console.log("threes by archetype: " + Object.entries(three).map(([k, v]) => `${k} ${v.m}/${v.a} (${(100 * v.m / Math.max(1, v.a)).toFixed(0)}%)`).join("  "));

// Scripted human actions: dunk, jump shot, pass, steal attempt.
{
  const setups: PlayerSetup[] = [0, 1, 2, 3].map((i) => ({ name: "P" + i, team: (i < 2 ? 0 : 1) as 0 | 1, human: true, look: i, archetype: "power" as const }));
  const fresh = () => {
    const st = createGame(setups, { quarterSeconds: 120, quarters: 4, cpuLevel: "pro", seed: 7 });
    st.phase = "play"; st.clockRunning = true; st.tip = null;
    for (const p of st.players) { p.x = 20; p.z = 5 + p.id * 10; }
    st.ball.state = "held"; st.ball.holder = 0;
    return st;
  };
  const idle = { mx: 0, mz: 0, turbo: false, pass: false, shoot: false };
  const run = (st: ReturnType<typeof fresh>, n: number, inp: typeof idle) => {
    const ev: string[] = [];
    for (let i = 0; i < n; i++) { step(st, [inp, idle, idle, idle]); ev.push(...st.events.map((e) => e.type)); st.events.length = 0; }
    return ev;
  };
  const check = (name: string, ok: boolean) => { console.log(`${ok ? "ok  " : "FAIL"} ${name}`); if (!ok) fails++; };

  let st = fresh(); st.players[0].x = 84; st.players[0].z = 25;
  let ev = run(st, 1, { ...idle, turbo: true, shoot: true });
  check("L near the rim with turbo starts a dunk", ev.includes("dunkStart"));
  ev = run(st, 90, idle);
  check("dunk finishes with a score or a miss", ev.includes("score") || ev.includes("miss") || ev.includes("block"));
  check("dunker lands back on the floor", st.players[0].y === 0 && !st.players[0].airborne);

  st = fresh(); st.players[0].x = 64; st.players[0].z = 25;
  run(st, 26, { ...idle, shoot: true });
  ev = run(st, 1, idle);
  check("holding then releasing L shoots a jumper", ev.includes("shot"));
  check("shot from 24.75 ft counts as a three", st.ball.flight?.points === 3);

  st = fresh();
  ev = run(st, 1, { ...idle, pass: true });
  check("K with the ball passes to the teammate", ev.includes("pass"));
  ev = run(st, 60, idle);
  check("teammate catches the pass", st.ball.state === "held" && st.ball.holder === 1);

  st = fresh();
  run(st, 120, { ...idle, mx: 1, turbo: true });
  check("turbo drains while sprinting", st.players[0].turbo < TUNING.turboMax);
  st = fresh(); st.players[0].archetype = "dog";
  run(st, 120, { ...idle, mx: 1, turbo: true });
  check("Rocky (DOG) never drains turbo", st.players[0].turbo === TUNING.turboMax);
}
// Inbound reset after a made basket.
{
  const setups: PlayerSetup[] = [0, 1, 2, 3].map((i) => ({ name: "P" + i, team: (i < 2 ? 0 : 1) as 0 | 1, human: true, look: i, archetype: "power" as const }));
  const st = createGame(setups, { quarterSeconds: 120, quarters: 4, cpuLevel: "pro", seed: 9 });
  st.phase = "play"; st.clockRunning = true; st.tip = null;
  st.ball.state = "held"; st.ball.holder = 0;
  const p0 = st.players[0]; p0.x = 84; p0.z = 25;
  st.players[2].x = 20; st.players[3].x = 70; // team 1: one cherry-picking downcourt
  const idle = { mx: 0, mz: 0, turbo: false, pass: false, shoot: false };
  const check = (name: string, ok: boolean) => { console.log(`${ok ? "ok  " : "FAIL"} ${name}`); if (!ok) fails++; };
  step(st, [{ ...idle, turbo: true, shoot: true }, idle, idle, idle]);
  let n = 0;
  while (st.phase !== "inbound" && n++ < 600) step(st, [idle, idle, idle, idle]);
  for (let i = 0; i < 12; i++) step(st, [idle, idle, idle, idle]); // the ball zips over
  const inb = st.players[st.inbounder];
  check("made basket leads to an inbound", st.phase === "inbound");
  check("inbounder is on the team that was scored on, under that basket", inb.team === 1 && inb.x > 92 && st.ball.holder === inb.id);
  const mate = st.players.find((q) => q.team === 1 && q.id !== inb.id)!;
  check("teammate waits at the free throw line", Math.abs(mate.x - 75) < 1 && Math.abs(mate.z - 25) < 1);
  const defs = st.players.filter((q) => q.team === 0);
  const defX = COURT.length - (COURT.hoopInset + COURT.threeR) + TUNING.defenderArcOut; // just inside the top of the arc on the inbounding side
  check("defenders split top and bottom at the top of the arc", defs.every((d) => Math.abs(d.x - defX) < 1) && Math.abs(defs[0].z - defs[1].z) > 15);
  const clock = st.clock;
  for (let i = 0; i < 6; i++) step(st, [idle, idle, idle, idle]);
  check("clock and play wait for the inbound pass", st.phase === "inbound" && st.clock === clock);
  for (let i = 0; i < 40; i++) step(st, [idle, idle, idle, idle]);
  check("inbound goes in by itself after half a second", st.phase === "play" && st.ball.state === "flight");
}
// Jump ball: nobody jumps early, the first press after the peak wins, and the tip goes back to the teammate.
{
  const setups: PlayerSetup[] = [0, 1, 2, 3].map((i) => ({ name: "P" + i, team: (i < 2 ? 0 : 1) as 0 | 1, human: true, look: i, archetype: "power" as const }));
  const idle = { mx: 0, mz: 0, turbo: false, pass: false, shoot: false };
  const check = (name: string, ok: boolean) => { console.log(`${ok ? "ok  " : "FAIL"} ${name}`); if (!ok) fails++; };
  const st = createGame(setups, { quarterSeconds: 120, quarters: 4, cpuLevel: "pro", seed: 3 });
  const counts: number[] = [];
  let ticks = 0, pressed = false;
  while (st.phase === "tipoff" && ticks++ < 1200) {
    const up = st.tip?.stage === "up";
    const early = up && st.ball.vy > 0; // mash jump on team 0 before the peak: must do nothing
    const peaked = up && st.ball.vy <= 0 && st.ball.vy > -3; // team 1 presses just after it
    const inp = st.players.map((p) => (p.id === 0 && early) || (p.id === 2 && peaked) ? { ...idle, shoot: true } : idle);
    step(st, inp);
    for (const e of st.events) if (e.type === "tipCount") counts.push(e.n);
    st.events.length = 0;
    if (early) pressed = true;
  }
  check("countdown is 3, 2, 1, GO", counts.join() === "3,2,1,0");
  check("pressing before the peak does nothing, the first press after wins", pressed && st.ball.lastTeam === 1 && st.phase === "play");
  for (let i = 0; i < 90; i++) step(st, [idle, idle, idle, idle]);
  check("winner's teammate ends up with the ball", st.ball.state === "held" && st.ball.holder === 3);
}
if (fails) { console.log(`FAILED: ${fails}`); process.exit(1); }
console.log("OK");
