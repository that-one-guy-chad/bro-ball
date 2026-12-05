// The game rules. Pure and deterministic: no DOM, no timers, no Math.random.
// The same file can run in the browser now and on a room server later.

import { seqPlan, type SeqGeom, type SpecialMove } from "./specials";
import { ARCHETYPES, simRatings } from "./archetypes";
import { BS_TUNING, COURT, TUNING as T, attackHoopX } from "./tuning";
import type { Ball, GameEvent, GameState, Input, Player, PlayerSetup, Settings, ShotBreakdown } from "./types";
import { NO_INPUT } from "./types";

export const DT = 1 / T.tickRate;

// ---------- small helpers ----------

export function rand(st: GameState): number {
  // mulberry32
  let t = (st.rng = (st.rng + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const range = (st: GameState, a: number, b: number) => a + (b - a) * rand(st);
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const dist2 = (ax: number, az: number, bx: number, bz: number) => Math.hypot(ax - bx, az - bz);

export function hoopDist(p: { x: number; z: number; team: number }): number {
  return dist2(p.x, p.z, attackHoopX(p.team), COURT.hoopZ);
}

export function isThree(team: number, x: number, z: number): boolean {
  const hx = attackHoopX(team);
  const dx = Math.abs(x - hx);
  const dz = Math.abs(z - COURT.hoopZ);
  if (dz > COURT.cornerThreeZ && Math.abs(x - (team === 0 ? COURT.length : 0)) <= COURT.cornerThreeX) return true;
  return Math.hypot(dx, dz) > COURT.threeR;
}

/** Past the 32 ft arc around the hoop (the 4-point line). */
export function isFour(team: number, x: number, z: number): boolean {
  return dist2(x, z, attackHoopX(team), COURT.hoopZ) > COURT.fourR;
}

/** What a basket from this spot is worth, given the 4 POINTERS setting. */
export function shotPoints(st: GameState, team: number, x: number, z: number): 2 | 3 | 4 {
  if (st.settings.fours !== false && isFour(team, x, z)) return 4;
  return isThree(team, x, z) ? 3 : 2;
}

/** Green zone of the shot meter: always ends at the top (1.0) and grows with 3PT rating and closeness. */
export function greenWindow(p: Player): { lo: number; hi: number } {
  const d = hoopDist(p);
  let w = T.greenBase + p.r.thr * T.greenPerThr + T.greenCloseBonus * clamp((24 - d) / 18, 0, 1);
  if (p.onFire) w += T.greenFireBonus;
  return { lo: 1 - w, hi: 1 };
}

export function meterTiming(p: Player, fill: number): { mult: number; green: boolean } {
  const { lo, hi } = greenWindow(p);
  if (fill >= lo && fill <= hi) return { mult: T.greenMult, green: true };
  const off = fill < lo ? lo - fill : fill - hi;
  return { mult: Math.max(T.minTiming, 1 - T.missSlope * off), green: false };
}

export function dunkRange(p: Player, turbo: boolean): number {
  const r = (T.dunkBaseRange + (p.r.dnk - 2) * T.dunkRangePerPoint) * T.dunkRangeMult;
  return turbo ? r * T.dunkTurboMult : r;
}

/** 1 layup (rating 1-2), 2 medium (rating 3, or 12 ft or closer), 3 big (rating 4-5 with turbo, farther than 12 ft). Tier 4, the special, is picked by startDunk. */
export function dunkTier(p: Player, turbo: boolean, dist: number): 1 | 2 | 3 {
  if (p.r.dnk <= 4) return 1;
  if (p.r.dnk <= 6) return 2;
  return turbo && dist > T.dunkMediumRange ? 3 : 2;
}

/** Chance a non-special dunk or layup goes down: open-floor base for its tier, cut by the closest defender, eased by DNK + POW. */
export function dunkChance(st: GameState, p: Player, tier: 1 | 2 | 3, x = p.x, z = p.z): number {
  const base = T.dunkBase[tier];
  let contest = 1, inAir = false;
  for (const o of opponents(st, p)) {
    if (o.knockdown > 0) continue;
    const od = dist2(x, z, o.x, o.z);
    if (od >= T.dunkContestRadius) continue;
    const u = od / T.dunkContestRadius;
    if (o.airborne) inAir = true;
    contest = Math.min(contest, o.airborne ? lerp(T.dunkContestAir, 1, u) : lerp(T.dunkContestGround, 1, u));
  }
  const relief = clamp((p.r.dnk + p.r.pow - 8) * T.dunkContestRelief, 0, T.dunkReliefMax);
  const chance = base * (contest + (1 - contest) * relief) * bsFactor(st, p.team);
  // a defender standing there can't really stop a dunk: only one in the air can bring it below the floor
  // even a defender in the air can't push it below a floor: 60% for the worst dunkers, more as DNK goes up
  return Math.max(chance, (inAir ? T.dunkAirFloor + (p.r.dnk - 2) * T.dunkAirFloorPerDnk : T.dunkNoAirFloor) * bsFactor(st, p.team));
}

export function teammate(st: GameState, p: Player): Player | undefined {
  return st.players.find((o) => o.team === p.team && o.id !== p.id);
}
export function opponents(st: GameState, p: Player): Player[] {
  return st.players.filter((o) => o.team !== p.team);
}
export function holder(st: GameState): Player | undefined {
  return st.ball.state === "held" ? st.players[st.ball.holder] : undefined;
}

function emit(st: GameState, e: GameEvent) {
  st.events.push(e);
}

// ---------- setup ----------

export function createGame(setups: PlayerSetup[], settings: Settings): GameState {
  const players: Player[] = setups.map((s, id) => ({
    id, team: s.team, name: s.name, archetype: s.archetype, r: simRatings({ ...ARCHETYPES[s.archetype].ratings, ...s.ratings }),
    human: s.human, look: s.look, custom: s.custom,
    x: 47, y: 0, z: 25, vx: 0, vy: 0, vz: 0, facing: s.team === 0 ? 1 : -1, aim: s.team === 0 ? 0 : Math.PI,
    turbo: T.turboMax, airborne: false, hasShotInAir: false, jumpT: 0, jumpX: 0, jumpZ: 0, meter: 0, lastShot: null, lastBreak: null,
    knockdown: 0, stun: 0, stealCd: 0, noStealT: 0, shoveRooted: false, shoveCd: 0, swipeT: 0, swipeKind: "steal", pickupCd: 0, dunk: null,
    hangT: 0, specMeter: 0, rimMisses: 0, streak: 0, onFire: false, fireShots: 0, assistFrom: -1, assistT: 0,
    requestPass: false, requestShot: false, holdT: 0,
    prev: { ...NO_INPUT }, input: { ...NO_INPUT }, animT: 0, action: "idle",
    stats: { pts: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, dunks: 0, dka: 0, reb: 0, stl: 0, blk: 0, ast: 0 },
  }));
  const ball: Ball = {
    state: "loose", holder: -1, x: 47, y: 9, z: 25, vx: 0, vy: 0, vz: 0, flight: null,
    lastTeam: 0, lastShooter: -1, reboundable: false, netT: 0,
  };
  const st: GameState = {
    tick: 0, time: 0, quarter: 1, clock: settings.quarterSeconds, shotClock: T.shotClock,
    score: [0, 0], phase: "tipoff", phaseT: 0, possession: 0, inboundProtect: 0, setupReadyT: 0, frozenTeam: -1, nextTipTeam: 0,
    clockRunning: false, tip: null, inbounder: -1, spots: players.map(() => ({ x: 47, z: 25 })), players, ball, events: [], seq: null, rng: settings.seed | 0, settings,
  };
  startQuarter(st);
  return st;
}

function startQuarter(st: GameState) {
  for (const p of st.players) {
    const side = p.team === 0 ? -1 : 1;
    const mates = st.players.filter((o) => o.team === p.team);
    const idx = mates.indexOf(p);
    p.x = 47 + side * (idx === 0 ? 3 : 12);
    p.z = idx === 0 ? 25 : idx === 1 ? 14 : 36;
    p.y = 0; p.vx = p.vy = p.vz = 0; p.airborne = false; p.dunk = null; p.hangT = 0; p.hasShotInAir = false;
    p.knockdown = 0; p.stun = 0; p.facing = p.team === 0 ? 1 : -1; p.aim = p.team === 0 ? 0 : Math.PI;
  }
  const b = st.ball;
  b.state = "loose"; b.holder = -1; b.flight = null; b.reboundable = false;
  b.x = 47; b.z = 25; b.y = 9; b.vx = 0; b.vz = 0; b.vy = 13;
  st.phase = "tipoff"; st.phaseT = 0; st.clockRunning = false; st.shotClock = T.shotClock;
  st.tip = null;
  if (st.quarter === 1 && st.players.length === 4 && !st.settings.dev) setupJumpBall(st);
  else if (st.quarter > 1 && !st.settings.dev && st.players.some((p) => p.team === 0) && st.players.some((p) => p.team === 1)) {
    // later quarters: the trailing team inbounds (a tie follows the alternating tip order)
    st.possession = st.score[0] === st.score[1] ? st.nextTipTeam : st.score[0] < st.score[1] ? 0 : 1;
    st.ball.lastTeam = st.possession;
    startInboundSetup(st);
  }
  emit(st, { type: "quarterStart", quarter: st.quarter });
}

/** Jumpers face off at center; their teammates wait behind them. The ball is held until GO. */
function setupJumpBall(st: GameState) {
  for (const team of [0, 1] as const) {
    const side = team === 0 ? -1 : 1;
    const [jumper, mate] = st.players.filter((p) => p.team === team);
    jumper.x = 47 + side * T.tipJumpers; jumper.z = 25;
    mate.x = jumper.x + side * T.tipMateDepth; mate.z = 28;
  }
  const b = st.ball;
  b.x = 47; b.y = T.tipBallY; b.z = 25; b.vx = b.vy = b.vz = 0;
  st.tip = { stage: "count", called: 0, winner: -1, jumpAt: [], prevShoot: st.players.map(() => false), peakT: 0 };
}

export const tipJumper = (st: GameState, team: number) => st.players.find((p) => p.team === team)!;

function tipJump(p: Player) {
  p.airborne = true; p.vy = T.tipJumpVy; p.jumpT = 0; p.hasShotInAir = false;
}

/** Runs the opening jump ball each tick (before players move). */
function stepTip(st: GameState, inputs: Input[]) {
  const tip = st.tip!, b = st.ball;
  const jumpers = [tipJumper(st, 0), tipJumper(st, 1)];
  if (tip.stage === "count") {
    const n = 3 - tip.called; // next number to call
    if (n >= 0 && st.phaseT >= T.tipStart + tip.called * T.tipBeat) {
      emit(st, { type: "tipCount", n });
      tip.called++;
      if (n === 0) {
        tip.stage = "up";
        b.vy = Math.sqrt(2 * T.gravity * (T.tipPeakY - T.tipBallY));
      }
    }
    return;
  }
  // the ball is up: nobody may jump until it has peaked and starts to drop
  const peaked = b.vy <= 0;
  if (peaked) tip.peakT += DT;
  const order = st.tick % 2 ? jumpers : [jumpers[1], jumpers[0]]; // a same-tick tie alternates
  if (tip.winner < 0 && peaked) {
    for (const j of order) {
      if ((inputs[j.id] ?? NO_INPUT).shoot && !tip.prevShoot[j.id]) { tip.winner = j.id; break; }
    }
    if (tip.winner < 0 && tip.peakT >= T.tipTimeout) tip.winner = jumpers[st.nextTipTeam].id;
    if (tip.winner >= 0) { tipJump(st.players[tip.winner]); tip.jumpAt[tip.winner] = st.time; }
  }
  for (const j of jumpers) tip.prevShoot[j.id] = (inputs[j.id] ?? NO_INPUT).shoot;
  if (tip.winner >= 0) {
    const w = st.players[tip.winner], l = jumpers.find((j) => j.id !== w.id)!;
    if (!l.airborne && l.y === 0 && st.time - tip.jumpAt[w.id] >= T.tipLoserLag) tipJump(l);
    // the winner's hand reaches the ball: tap it back to the teammate
    if (w.airborne && w.y + 9 >= b.y && b.y > 2) {
      const mate = teammate(st, w)!;
      st.phase = "play"; st.phaseT = 0; st.clockRunning = true; st.shotClock = T.shotClock;
      st.possession = w.team; b.lastTeam = w.team; st.tip = null;
      throwPass(st, w, mate);
      b.flight!.checked.push(...opponents(st, w).map((o) => o.id)); // a tip can't be picked off
      st.inboundProtect = T.inboundProtect;
      emit(st, { type: "tip", player: w.id });
    }
  }
}

// ---------- BS level (rubber band) ----------

/** Multiplier on a team's play rolls from the score gap and the BS level: above 1 when trailing, below 1 when leading, 1 when tied or off. */
export function bsFactor(st: GameState, team: 0 | 1): number {
  const lvl = st.settings.bs ?? "none";
  if (lvl === "none") return 1;
  const c = BS_TUNING[lvl];
  const gap = st.score[team] - st.score[1 - team]; // positive = this team leads
  const t = clamp((Math.abs(gap) - c.deadzone) / (c.fullAt - c.deadzone), 0, 1);
  return gap < 0 ? 1 + t * c.boost : 1 - t * c.dampen;
}

// ---------- shot math (the AI uses this too) ----------

/** The whole shot formula, factor by factor. shotChance() is just its final number. */
export function shotBreakdown(st: GameState, p: Player, x = p.x, z = p.z, timing = 1, green = false, cx = x, cz = z): ShotBreakdown {
  const hx = attackHoopX(p.team);
  const d = dist2(x, z, hx, COURT.hoopZ);
  const r = p.r;
  let zone: ShotBreakdown["zone"], base: number, rating: number;
  if (d < T.layupDist) { zone = "layup"; base = T.layupBase; rating = 0.85 + 0.03 * r.dnk; }
  else if (isThree(p.team, x, z)) { zone = st.settings.fours !== false && isFour(p.team, x, z) ? "four" : "three"; base = T.threeBase; rating = 0.35 + 0.115 * Math.min(r.thr, T.threeRatingMax); }
  else { zone = "mid"; base = lerp(T.midBaseNear, T.midBaseFar, clamp((d - 6) / 17, 0, 1)); rating = 0.7 + 0.05 * r.thr; }
  const deep = d > T.deepPenaltyDist ? Math.max(0.12, 1 - (d - T.deepPenaltyDist) * 0.07) : 1;

  let contest = 1;
  for (const o of opponents(st, p)) {
    if (o.knockdown > 0) continue;
    const od = dist2(cx, cz, o.x, o.z);
    if (od < T.contestRadius) {
      const u = od / T.contestRadius;
      const f = o.airborne ? lerp(T.contestAir, 0.85, u) : lerp(T.contestGround, 1, u);
      contest = Math.min(contest, f);
    }
  }
  const fire = p.onFire ? T.fireBonus : 0;
  const bs = bsFactor(st, p.team);
  const chance = bs === 1 ? clamp(base * rating * deep * contest * timing + fire, T.minChance, T.maxChance) : clamp((base * rating * deep * contest * timing + fire) * bs, T.minChance, T.bsMaxChance);
  if (zone === "four") { // a dramatic drop from the three: the same shot's 3-point chance, squeezed into 15-25%
    const c4 = lerp(T.fourMin, T.fourMax, clamp((chance - fire - T.fourLo) / (T.fourHi - T.fourLo), 0, 1)) * (p.onFire ? T.fourFireMult : 1); // on fire: +50%
    const fade = clamp(1 - (d - T.fourFadeStart) / T.fourFadeLen, 0, 1); // half-court heaves and beyond are long shots
    return { zone, dist: d, base, rating, deep, contest, timing, green, fire, chance: Math.max(T.minChance, c4 * fade) };
  }
  return { zone, dist: d, base, rating, deep, contest, timing, green, fire, chance };
}

export function shotChance(st: GameState, p: Player, x = p.x, z = p.z, timing = 1): number {
  return shotBreakdown(st, p, x, z, timing).chance;
}

// ---------- main step ----------

export function step(st: GameState, inputs: Input[]) {
  st.tick++;
  st.time += DT;
  if (st.seq) { stepSeq(st); return; } // a special dunk freezes everything else, the clocks included
  st.phaseT += DT;
  // the defense stands still until an inbound pass is actually caught
  if (st.frozenTeam >= 0) {
    const b = st.ball;
    if ((b.state === "held" && b.holder !== st.inbounder) || (st.phase !== "inbound" && st.phase !== "play")) st.frozenTeam = -1;
  }
  if (st.tip) stepTip(st, inputs);
  const acting = st.phase === "play" || st.phase === "tipoff" || st.phase === "inbound";

  for (const p of st.players) {
    p.prev = p.input;
    if (st.phase === "setup") {
      p.input = walkTo(p, st.spots[p.id]);
      // once in place, defenders and the inbounder look at the ball
      if (p.input.mx === 0 && p.input.mz === 0 && (p.team !== st.possession || p.id === st.inbounder) && Math.abs(st.ball.x - p.x) > 0.3) { p.facing = st.ball.x > p.x ? 1 : -1; p.aim = p.facing > 0 ? 0 : Math.PI; }
    }
    else if (p.team === st.frozenTeam) p.input = NO_INPUT;
    else if (st.phase === "inbound" && p.id === st.inbounder) p.input = { ...NO_INPUT, pass: (inputs[p.id] ?? NO_INPUT).pass };
    else if (st.tip) p.input = NO_INPUT; // the jump ball is run by stepTip
    else p.input = acting || st.phase === "scored" ? inputs[p.id] ?? NO_INPUT : NO_INPUT;
  }

  for (const p of st.players) updatePlayer(st, p, acting);
  updateBall(st);
  updateClock(st);
}

/** Automatic movement used while players are being reset for an inbound. */
function walkTo(p: Player, spot: { x: number; z: number }): Input {
  const dx = spot.x - p.x, dz = spot.z - p.z;
  const d = Math.hypot(dx, dz);
  if (d < 0.6) return { ...NO_INPUT };
  const s = Math.min(1, d / 3);
  return { mx: (dx / d) * s, mz: (dz / d) * s, turbo: d > 6, pass: false, shoot: false };
}

/** After a basket: the team that was scored on inbounds from under the basket it defends. */
function startInboundSetup(st: GameState) {
  const team = st.possession;
  const end = attackHoopX(1 - team) > 47 ? 1 : 0; // the basket that was just scored on
  const baseX = end ? COURT.length : 0, dir = end ? -1 : 1;
  const mates = st.players.filter((p) => p.team === team);
  const defs = st.players.filter((p) => p.team !== team);
  // a person inbounds when the team has one (they press pass to put it in); otherwise whoever is closer
  const humans = mates.filter((m) => m.human);
  const pool = humans.length ? humans : mates;
  const inb = [...pool].sort((a, b) => Math.abs(a.x - baseX) - Math.abs(b.x - baseX))[0];
  st.inbounder = inb.id;
  st.spots[inb.id] = { x: baseX + dir * T.inbounderDepth, z: COURT.hoopZ + T.inbounderSide };
  for (const m of mates) if (m.id !== inb.id) st.spots[m.id] = { x: baseX + dir * 19, z: COURT.hoopZ }; // free throw line
  // defenders: at the top of the 3-point arc on the inbounding side, split top and bottom
  const arcTop = baseX + dir * (COURT.hoopInset + COURT.threeR);
  const defX = arcTop - dir * T.defenderArcOut; // right around the 3-point line, in a vertical line
  const sorted = [...defs].sort((a, b) => a.z - b.z);
  sorted.forEach((d, i) => { st.spots[d.id] = { x: defX, z: COURT.hoopZ + (sorted.length === 1 ? 0 : i === 0 ? -T.defenderSplitZ : T.defenderSplitZ) }; });
  for (const p of st.players) { p.dunk = null; p.hangT = 0; p.hasShotInAir = false; }
  st.phase = "setup"; st.phaseT = 0;
}

function finishInboundSetup(st: GameState) {
  for (const p of st.players) {
    const s = st.spots[p.id];
    if (!p.airborne && p.knockdown <= 0 && dist2(p.x, p.z, s.x, s.z) > 1.5) { p.x = s.x; p.z = s.z; } // only a stuck straggler snaps
    p.vx = p.vz = 0;
  }
  const inb = st.players[st.inbounder];
  inb.facing = inb.x > 47 ? -1 : 1; inb.aim = inb.facing > 0 ? 0 : Math.PI;
  for (const p of st.players) if (p.team !== inb.team) { p.facing = inb.x > p.x ? 1 : -1; p.aim = p.facing > 0 ? 0 : Math.PI; }
  // the ball zips to the inbounder instead of waiting to bounce out of the net
  const b = st.ball;
  b.state = "flight"; b.holder = -1; b.reboundable = false;
  b.flight = {
    kind: "pass", from: { x: b.x, y: b.y, z: b.z }, to: { x: inb.x + inb.facing * 1.1, y: 3.4, z: inb.z + 0.4 },
    t: 0, dur: T.inboundZoom, arc: 0, by: inb.id, target: inb.id, made: false, points: 0,
    blockable: false, checked: st.players.map((p) => p.id), beforeBuzzer: true,
  };
  st.phase = "inbound"; st.phaseT = 0;
  st.frozenTeam = 1 - inb.team;
  st.shotClock = T.shotClock;
  st.inboundProtect = 999;
}

function pressed(p: Player, k: "pass" | "shoot" | "turbo") {
  return p.input[k] && !p.prev[k];
}

function updatePlayer(st: GameState, p: Player, acting: boolean) {
  p.animT += DT;
  if (p.lastShot && (p.lastShot.t -= DT) <= 0) p.lastShot = null;
  for (const k of ["stun", "stealCd", "noStealT", "shoveCd", "swipeT", "pickupCd", "assistT"] as const) {
    if (p[k] > 0) p[k] = Math.max(0, p[k] - DT);
  }
  const holding = st.ball.state === "held" && st.ball.holder === p.id;
  p.holdT = holding ? p.holdT + DT : 0;

  if (p.knockdown > 0) {
    if (!p.airborne) p.knockdown -= DT; // the timer starts on landing
    else if (p.stun > 0) p.stun += DT; // a dunk-block stun also waits for the landing
    p.vx *= 0.9; p.vz *= 0.9;
    integrate(p);
    p.action = "down";
    return;
  }

  if (p.dunk) { updateDunk(st, p); return; }
  if (p.hangT > 0) { p.hangT = Math.max(0, p.hangT - DT); p.vx = p.vz = p.vy = 0; p.action = "dunk"; return; }

  const inp = p.input;
  const canAct = acting && p.stun <= 0;

  // movement
  if (!p.airborne) {
    let mx = inp.mx, mz = inp.mz;
    const m = Math.hypot(mx, mz);
    if (m > 1) { mx /= m; mz /= m; }
    let speed = T.baseSpeed + p.r.spd * T.speedPerPoint;
    const moving = m > 0.15;
    if (moving) p.aim = Math.atan2(mz, mx); // follows the stick immediately, not the ramping velocity
    if (p.archetype === "dog") p.turbo = T.turboMax; // Rocky never runs out of turbo
    if (inp.turbo && moving && p.turbo > 0 && p.stun <= 0) {
      speed *= T.turboMult;
      if (!p.onFire && st.phase !== "setup" && p.archetype !== "dog") {
        const drain = T.turboDrain - p.r.spd * T.turboDrainPerPoint;
        p.turbo = Math.max(0, p.turbo - drain * DT);
      }
    } else if (!inp.turbo) {
      p.turbo = Math.min(T.turboMax, p.turbo + T.turboRegen * DT);
    }
    if (p.stun > 0) speed *= 0.4;
    if (p.swipeT > 0 && p.swipeKind === "shove" && !p.shoveRooted) { mx = mz = 0; speed = 0; p.vx = p.vz = 0; } // a shove roots the shover
    const tx = mx * speed, tz = mz * speed;
    const a = T.accel * DT;
    p.vx += clamp(tx - p.vx, -a, a);
    p.vz += clamp(tz - p.vz, -a, a);
    if (Math.abs(p.vx) > 0.6) p.facing = p.vx > 0 ? 1 : -1;
    p.action = moving ? "run" : "idle";
  }

  if (canAct) {
    // special dunk: needs a full meter and the ball in the attacking half; can't be blocked, always goes down
    if (inp.special && !p.prev.special && holding && !p.airborne && st.phase === "play" && st.settings.specials !== false && specialReady(p)) startSpecial(st, p);
    if (pressed(p, "shoot") && !p.dunk && !(st.phase === "inbound" && p.id === st.inbounder)) onShootPressed(st, p, holding);
    if (pressed(p, "pass")) onPassPressed(st, p, holding);
  }

  // airborne jump shot release
  if (p.airborne && p.hasShotInAir && st.ball.holder === p.id && st.ball.state === "held") {
    p.meter = p.jumpT / T.meterTime;
    if (!inp.shoot || p.meter >= T.meterAutoRelease) releaseShot(st, p);
  }

  integrate(p);
  if (p.airborne) p.action = p.hasShotInAir ? "shoot" : "jump";
  if (p.swipeT > 0 && !p.airborne) p.action = p.swipeKind === "shove" ? "shove" : "swipe";
}

function integrate(p: Player) {
  if (p.dunk) return; // the dunk path moves the player itself
  if (p.airborne) {
    p.vy -= T.gravity * DT;
    p.y += p.vy * DT;
    p.jumpT += DT;
    if (p.y <= 0) {
      p.y = 0; p.vy = 0; p.airborne = false;
      p.vx *= 0.4; p.vz *= 0.4;
    }
  }
  p.x = clamp(p.x + p.vx * DT, 0.6, COURT.length - 0.6);
  p.z = clamp(p.z + p.vz * DT, 0.6, COURT.width - 0.6);
}

function onShootPressed(st: GameState, p: Player, holding: boolean) {
  if (p.airborne) return;
  if (holding) {
    if (!p.human && p.holdT < DT * 1.5) return; // a CPU's rebound/block jump press that lands on the catch tick is not a shot
    const d = hoopDist(p);
    if (d <= dunkRange(p, p.input.turbo) && d > 1) startDunk(st, p);
    else {
      p.airborne = true; p.vy = T.shotJumpVy; p.jumpT = 0; p.jumpX = p.x; p.jumpZ = p.z; p.hasShotInAir = true; p.meter = 0;
      p.vx *= 0.3; p.vz *= 0.3;
    }
    return;
  }
  const mate = teammate(st, p);
  if (mate && st.ball.state === "held" && st.ball.holder === mate.id) {
    if (p.human) mate.requestShot = true; // only a person's press is a request; a CPU's is just its own block/rebound jump
    return;
  }
  p.airborne = true; p.jumpT = 0;
  p.vy = T.blockJumpVy + p.r.blk * T.blockJumpPerPoint + (p.input.turbo ? T.jumpTurboVy : 0);
  p.vx *= 0.6; p.vz *= 0.6;
}

function onPassPressed(st: GameState, p: Player, holding: boolean) {
  const b = st.ball;
  if (holding) {
    const mate = teammate(st, p) ?? (st.settings.dev ? st.players.find((o) => o.id !== p.id) : undefined); // practice: pass to the dummy CPU
    if (mate) throwPass(st, p, mate);
    return;
  }
  const mate = teammate(st, p);
  if (mate && b.state === "held" && b.holder === mate.id) {
    if (p.human) mate.requestPass = true;
    return;
  }
  if (p.airborne) return;
  if (p.input.turbo && p.shoveCd <= 0) {
    let best: Player | undefined, bd = shoveRangeOf(p);
    for (const o of opponents(st, p)) {
      if (o.knockdown > 0 || !inShoveArc(p, o)) continue;
      const d = dist2(p.x, p.z, o.x, o.z);
      if (d < bd) { bd = d; best = o; }
    }
    if (best && !(st.phase === "inbound" && best.id === st.inbounder)) { shove(st, p, best, bd); return; }
    { // turbo + steal always throws the shove, even with nobody in range
      p.shoveCd = T.shoveCooldown; p.swipeT = 0.5; p.swipeKind = "shove"; p.vx = p.vz = 0; p.shoveRooted = true;
      return;
    }
  }
  if (p.stealCd > 0) return;
  p.stealCd = T.stealCooldown;
  p.swipeT = 0.25; p.swipeKind = "steal";
  const h = holder(st);
  if (!h || h.team === p.team || h.airborne || st.inboundProtect > 0 || h.noStealT > 0) return;
  if (dist2(p.x, p.z, h.x, h.z) > T.stealRange) return;
  const chance = clamp(T.stealBase + p.r.stl * T.stealPerPoint - h.r.pas * 0.012, 0.05, 0.6) * bsFactor(st, p.team);
  if (rand(st) < chance) {
    giveBall(st, p);
    p.stats.stl++; gainSpec(st, p, T.specGain.steal);
    emit(st, { type: "steal", player: p.id, victim: h.id });
  }
}

/** Humans reach farther than CPU players. */
export function shoveRangeOf(p: Player): number {
  return T.shoveRange * (p.human ? T.shoveHumanMult : 1);
}

/** A shove reaches the 180 degrees the shover faces, centered on their aim angle. */
export function inShoveArc(p: Player, v: Player): boolean {
  return (v.x - p.x) * Math.cos(p.aim) + (v.z - p.z) * Math.sin(p.aim) >= 0;
}

/** POW lands shoves and resists them; being right on top of the victim helps, and so does being dead ahead of the shover. */
export function shoveChance(p: Player, v: Player, d0: number): number {
  const dx = (v.x - p.x) * Math.cos(p.aim) + (v.z - p.z) * Math.sin(p.aim), d = Math.hypot(v.x - p.x, v.z - p.z) || 1;
  const ahead = clamp(dx / d, 0, 1); // 1 straight ahead, 0 at the edge of the arc
  return clamp(0.55 + 0.05 * (p.r.pow - v.r.pow) + T.shoveCloseBonus * (1 - d0 / shoveRangeOf(p)) + T.shoveFrontBonus * ahead, 0.2, 0.95);
}

function shove(st: GameState, p: Player, v: Player, d0: number) {
  p.shoveCd = T.shoveCooldown;
  p.swipeT = 0.5; p.swipeKind = "shove"; p.vx = p.vz = 0; p.shoveRooted = true; // plants their feet, but only if the shove misses
  const chance = shoveChance(p, v, d0);
  if (rand(st) >= chance) { p.stun = 0.3; return; }
  p.shoveRooted = false;
  const dx = v.x - p.x, dz = v.z - p.z;
  const d = Math.hypot(dx, dz) || 1;
  v.knockdown = T.knockdownTime * clamp(1 - 0.04 * (v.r.pow - 5), 0.7, 1.2); // strong players pop back up faster
  v.vx = (dx / d) * 12; v.vz = (dz / d) * 12;
  v.dunk = null; v.hasShotInAir = false;
  gainSpec(st, p, T.specGain.shove);
  emit(st, { type: "shove", player: p.id, victim: v.id });
  const b = st.ball;
  if (b.state === "held" && b.holder === v.id) {
    giveBall(st, p); // a successful shove strips the ball: the shover takes it
  }
}

export function giveBall(st: GameState, p: Player) {
  const b = st.ball;
  const changed = b.lastTeam !== p.team || st.possession !== p.team;
  b.state = "held"; b.holder = p.id; b.flight = null; b.lastTeam = p.team;
  if (changed || b.reboundable) st.shotClock = T.shotClock;
  b.reboundable = false;
  st.possession = p.team;
  p.holdT = 0;
  p.requestPass = p.requestShot = false;
  if (st.phase === "tipoff") { st.phase = "play"; st.phaseT = 0; st.clockRunning = true; }
}

function looseBall(st: GameState, vx: number, vy: number, vz: number) {
  const b = st.ball;
  b.state = "loose"; b.holder = -1; b.flight = null;
  b.vx = vx; b.vy = vy; b.vz = vz;
}

function throwPass(st: GameState, p: Player, to: Player) {
  const b = st.ball;
  const d0 = dist2(p.x, p.z, to.x, to.z);
  const dur = Math.max(0.12, d0 / (T.passSpeed * (0.8 + p.r.pas * 0.03)));
  const tx = clamp(to.x + to.vx * dur * 0.8, 1, COURT.length - 1);
  const tz = clamp(to.z + to.vz * dur * 0.8, 1, COURT.width - 1);
  b.state = "flight";
  b.holder = -1;
  b.flight = {
    kind: "pass", from: { x: b.x, y: b.y, z: b.z }, to: { x: tx, y: to.airborne ? to.y + 6 : 4.2, z: tz },
    t: 0, dur, arc: 0.8 + d0 * 0.04, by: p.id, target: to.id, made: false, points: 0,
    blockable: false, checked: [], beforeBuzzer: true,
  };
  p.hasShotInAir = false;
  p.pickupCd = 0.3;
  if (st.phase === "inbound") { st.phase = "play"; st.phaseT = 0; st.inboundProtect = 0; st.clockRunning = true; }
  emit(st, { type: "pass", player: p.id });
}

/** Shooter's height at release as a share of the top of the jump. */
function jumpFrac(p: Player): number {
  const top = (T.shotJumpVy * T.shotJumpVy) / (2 * T.gravity);
  return top > 0 ? p.y / top : 1;
}

function releaseShot(st: GameState, p: Player) {
  const b = st.ball;
  const hx = attackHoopX(p.team);
  const d = hoopDist(p);
  const pts = shotPoints(st, p.team, p.jumpX, p.jumpZ), three = pts >= 3;
  const fill = p.jumpT / T.meterTime;
  const { mult, green } = meterTiming(p, fill);
  p.lastShot = { fill, lo: greenWindow(p).lo, green, t: 0.8 };
  const br = shotBreakdown(st, p, p.jumpX, p.jumpZ, mult, green, p.x, p.z);
  p.lastBreak = br;
  const chance = br.chance;
  const made = rand(st) < chance;
  let tx = hx, tz = COURT.hoopZ;
  if (!made) {
    const a = rand(st) * Math.PI * 2;
    const off = range(st, 0.9, 1.7);
    tx += Math.cos(a) * off; tz += Math.sin(a) * off;
  }
  p.hasShotInAir = false;
  p.pickupCd = 0.2;
  p.stats.fga++; if (pts >= 3) p.stats.tpa++;
  b.state = "flight"; b.holder = -1; b.lastShooter = p.id; b.lastTeam = p.team;
  b.flight = {
    kind: "shot", from: { x: b.x, y: b.y, z: b.z }, to: { x: tx, y: COURT.rimY + 0.2, z: tz },
    t: 0, dur: 0.7 + d * 0.022, arc: 3 + d * 0.17, by: p.id, target: -1, made, points: pts,
    blockable: true, checked: [], beforeBuzzer: st.clock > 0,
    // a late release (past the top of the jump) or one from the bottom 30% of the arc is easier to swat
    sloppy: Math.max(fill > 1 ? Math.min(1, (fill - 1) / (T.meterAutoRelease - 1)) : 0, jumpFrac(p) < T.sloppyArc ? 1 : 0),
  };
  emit(st, { type: "shot", player: p.id, three, green, fill });
}

const SPECIAL_KINDS: SpecialMove[] = ["shatter", "mario", "backboard"];

/** Fills the special meter; the meter stays full until the special is used. */
function gainSpec(st: GameState, p: Player, amt: number) {
  if (st.settings.specials === false) return;
  if (p.specMeter >= 1) return;
  p.specMeter = Math.min(1, p.specMeter + amt);
  if (p.specMeter >= 1) emit(st, { type: "specReady", player: p.id });
}

/** True when the special can be fired: full meter and past the half court line toward the basket being attacked. */
export function specialReady(p: Player): boolean {
  return p.specMeter >= 1 && (p.team === 0 ? p.x > COURT.length / 2 : p.x < COURT.length / 2);
}

/** The player's own special dunk. Shatter flies on its own; the others are scripted with a victim and freeze the court. */
function startSpecial(st: GameState, p: Player) {
  p.specMeter = 0;
  const kind = SPECIAL_KINDS[Math.floor(rand(st) * SPECIAL_KINDS.length)]; // a random special each time
  if (kind === "shatter") { startDunk(st, p, true); return; }
  const opp = opponents(st, p).sort((a, b) => dist2(a.x, a.z, p.x, p.z) - dist2(b.x, b.z, p.x, p.z))[0];
  if (!opp) { startDunk(st, p, true); return; }
  const dir = p.team === 0 ? 1 : -1;
  const geom: SeqGeom = { ax: p.x, az: p.z, ox: opp.x, oz: opp.z, hx: attackHoopX(p.team), dir };
  const plan = seqPlan(kind, geom);
  st.seq = { pts: shotPoints(st, p.team, p.x, p.z), kind, actor: p.id, opp: opp.id, t: 0, geom, plan, beat: 0 };
  for (const q of st.players) { q.vx = q.vz = q.vy = 0; q.dunk = null; q.hasShotInAir = false; q.hangT = 0; }
  p.stats.fga++; p.stats.dka++;
  const b = st.ball; b.state = "held"; b.holder = p.id; b.flight = null;
  emit(st, { type: "special", player: p.id, opp: opp.id, kind });
}

function stepSeq(st: GameState) {
  const sq = st.seq!;
  sq.t = Math.min(sq.plan.T, sq.t + DT);
  const f = sq.plan.frame(sq.t);
  const a = st.players[sq.actor], o = st.players[sq.opp];
  const put = (p: Player, b: { x: number; y: number; z: number; fx: number; fz: number }) => {
    p.x = b.x; p.y = b.y; p.z = b.z; p.vx = p.vz = p.vy = 0; p.airborne = b.y > 0.2;
    if (Math.abs(b.fx) > 0.2) { p.facing = b.fx > 0 ? 1 : -1; p.aim = p.facing > 0 ? 0 : Math.PI; }
  };
  put(a, f.actor); put(o, f.opp);
  a.action = "dunk"; o.action = "idle";
  if (f.ball) { st.ball.state = "loose"; st.ball.holder = -1; st.ball.x = f.ball.x; st.ball.y = f.ball.y; st.ball.z = f.ball.z; st.ball.vx = st.ball.vy = st.ball.vz = 0; }
  else { st.ball.state = "held"; st.ball.holder = f.opp.ball ? o.id : a.id; }
  while (sq.beat < sq.plan.events.length && sq.t >= sq.plan.events[sq.beat].t) {
    const ev = sq.plan.events[sq.beat++];
    emit(st, { type: "specialBeat", kind: sq.kind, name: ev.name, player: a.id, opp: o.id });
  }
  if (sq.t >= sq.plan.T) endSeq(st);
}

function endSeq(st: GameState) {
  const sq = st.seq!;
  const a = st.players[sq.actor], o = st.players[sq.opp], b = st.ball;
  st.seq = null;
  a.airborne = true; a.vy = 0; a.dunk = null; // hangs a moment, then gravity brings the player down
  o.y = 0; o.airborne = false;
  a.stats.dunks++;
  score(st, a, Math.max(sq.pts, T.specialPoints), "dunk", st.clock > 0, true);
  b.state = "net"; b.holder = -1; b.netT = 0; b.flight = null;
  b.x = attackHoopX(a.team); b.z = COURT.hoopZ; b.y = COURT.rimY; b.vx = 0; b.vz = 0; b.vy = -8;
}

function startDunk(st: GameState, p: Player, special = false) {
  const hx = attackHoopX(p.team);
  const dir = p.team === 0 ? 1 : -1;
  const d = hoopDist(p);
  const tier = special ? 4 : dunkTier(p, p.input.turbo, d);
  const ti = special ? 3 : tier;
  p.dunk = {
    sx: p.x, sz: p.z, sy: p.y, ex: hx - dir * 1.3, ez: COURT.hoopZ + (p.z - COURT.hoopZ) * 0.08,
    // a special from deep flies longer (up to about 2x), so a full-court launch still reads as a flight
    t: 0, T: T.dunkTime * T.dunkTierTime[ti] * (0.75 + Math.min(special ? 2.6 : 1.2, d / 12) * 0.5) * (special ? 1 : T.dunkSlow), contested: false, special, tier, pts: special ? shotPoints(st, p.team, p.x, p.z) : 2,
  };
  p.airborne = true; p.vx = 0; p.vz = 0; p.vy = 0;
  p.facing = dir as 1 | -1; p.aim = dir > 0 ? 0 : Math.PI;
  p.action = "dunk";
  p.stats.fga++; p.stats.dka++;
  emit(st, { type: "dunkStart", player: p.id });
}

function updateDunk(st: GameState, p: Player) {
  const dk = p.dunk!;
  dk.t += DT;
  const u = Math.min(1, dk.t / dk.T);
  const e = u * u * (3 - 2 * u);
  p.x = lerp(dk.sx, dk.ex, e);
  p.z = lerp(dk.sz, dk.ez, e);
  const ti = dk.special ? 3 : dk.tier;
  const lift = dk.special ? 3.5 + Math.min(1.5, Math.max(0, Math.hypot(dk.ex - dk.sx, dk.ez - dk.sz) - 12) * 0.05) : T.dunkTierLift[ti] * T.dunkLiftMult; // a bit higher on long specials, still on screen
  p.y = lerp(dk.sy, COURT.rimY - T.dunkTierEndY[ti], Math.sin((u * Math.PI) / 2)) + Math.sin(u * Math.PI) * lift;
  p.action = "dunk";

  if (!dk.contested && !dk.special && u > 0.4) {
    for (const o of opponents(st, p)) {
      if (!o.airborne || o.knockdown > 0) continue;
      if (dist2(o.x, o.z, p.x, p.z) < T.dunkBlockRadius && o.y + 7.5 > p.y + 6) {
        dk.contested = true;
        const chance = clamp(T.dunkBlockBase + 0.055 * o.r.blk - 0.03 * p.r.dnk - 0.03 * p.r.pow, 0.08, 0.7) * bsFactor(st, o.team);
        if (rand(st) < chance) {
          // the blocker takes the ball; the dunker is flattened like a shove and is slow to get back up
          p.dunk = null; p.vy = 0; p.airborne = true; p.hasShotInAir = false;
          o.stats.blk++; gainSpec(st, o, T.specGain.block);
          emit(st, { type: "block", player: o.id, victim: p.id, on: "dunk" });
          const dx = p.x - o.x, dz = p.z - o.z, dd = Math.hypot(dx, dz) || 1;
          p.knockdown = T.knockdownTime * clamp(1 - 0.04 * (p.r.pow - 5), 0.7, 1.2) + T.dunkBlockFall - T.knockdownTime;
          p.stun = p.knockdown + T.dunkBlockStun;
          p.vx = (dx / dd) * 8; p.vz = (dz / dd) * 8;
          p.streak = 0;
          giveBall(st, o); o.noStealT = T.blockKeep;
          return;
        }
        break;
      }
    }
  }

  if (u >= 1) {
    p.dunk = null;
    p.airborne = true; // hang at the rim, then gravity brings the player down
    p.vy = 2;
    if (dk.special) { p.hangT = T.specialHang; p.vy = 0; }
    const b = st.ball;
    // each straight miss at the rim adds another +50% of the normal chance to the next finish until one goes down
    const chance = dk.special ? 1 : Math.min(st.settings.bs && st.settings.bs !== "none" ? T.bsMaxChance : T.maxChance, dunkChance(st, p, dk.tier as 1 | 2 | 3) * T.dunkMissBoost[Math.min(p.rimMisses, T.dunkMissBoost.length - 1)]);
    if (rand(st) < chance) {
      if (!dk.special) p.rimMisses = 0;
      p.stats.dunks++; // layups count as dunks in the stat line
      score(st, p, dk.pts ?? 2, dk.tier > 1 ? "dunk" : "layup", st.clock > 0, dk.special);
      b.state = "net"; b.holder = -1; b.netT = 0;
      b.x = attackHoopX(p.team); b.z = COURT.hoopZ; b.y = COURT.rimY; b.vx = 0; b.vz = 0; b.vy = -8;
    } else {
      b.x = attackHoopX(p.team); b.y = COURT.rimY + 0.3; b.z = COURT.hoopZ;
      if (!dk.special) p.rimMisses++;
      rimOut(st, p, true);
    }
  }
}

function rimOut(st: GameState, shooter: Player, dunk = false) {
  const away = shooter.team === 0 ? -1 : 1;
  // a missed dunk pops high off the rim and lands out past the 3-point line
  if (dunk) looseBall(st, away * range(st, T.dunkMissVx[0], T.dunkMissVx[1]), range(st, T.dunkMissVy[0], T.dunkMissVy[1]), range(st, -5, 5));
  else looseBall(st, away * range(st, 3, 12), range(st, 6, 12), range(st, -7, 7));
  st.ball.reboundable = true;
  // the dunker can't grab his own missed dunk right away, so it's always a true loose ball
  if (dunk) shooter.pickupCd = Math.max(shooter.pickupCd, 1.2);
  shooter.streak = 0;
  emit(st, { type: "rim" });
  emit(st, { type: "miss", player: shooter.id });
}

function score(st: GameState, p: Player, pts: number, kind: "dunk" | "three" | "four" | "two" | "layup", beforeBuzzer: boolean, special = false) {
  if (st.phase === "buzzer" && !beforeBuzzer) return;
  st.score[p.team] += pts;
  p.stats.pts += pts;
  p.stats.fgm++;
  if (!p.dunk?.special && !st.seq) { if (kind === "dunk") gainSpec(st, p, T.specGain.dunk); else if (kind === "three" || kind === "four") gainSpec(st, p, T.specGain.three); }
  if (kind === "three" || kind === "four") p.stats.tpm++;
  if (p.assistT > 0 && p.assistFrom >= 0 && p.assistFrom !== p.id) st.players[p.assistFrom].stats.ast++;
  p.assistT = 0;

  const need = T.fireMakes;
  let heatingUp = false, igniting = false;
  p.streak++;
  if (p.onFire) {
    p.fireShots++;
    if (p.fireShots >= T.fireShotsLimit) { p.onFire = false; p.streak = 0; emit(st, { type: "fireOut", player: p.id }); }
  } else if (p.streak >= need) {
    p.onFire = true; p.fireShots = 0; p.turbo = T.turboMax;
    igniting = true;
  } else if (p.streak === need - 1) {
    heatingUp = true;
  }
  for (const o of opponents(st, p)) {
    if (o.onFire) emit(st, { type: "fireOut", player: o.id });
    o.onFire = false; o.streak = 0;
  }
  emit(st, { type: "score", team: p.team, pts, kind, player: p.id, buzzer: st.phase === "buzzer", special });
  // after the score event so the name shout isn't overwritten by the play-type banner
  if (igniting) emit(st, { type: "onFire", player: p.id });
  if (heatingUp) emit(st, { type: "heatingUp", player: p.id });
  if (st.phase !== "buzzer") { st.phase = "scored"; st.phaseT = 0; }
  st.possession = (1 - p.team) as 0 | 1;
}

// ---------- ball ----------

function updateBall(st: GameState) {
  const b = st.ball;
  if (st.inboundProtect > 0) st.inboundProtect -= DT;

  if (b.state === "held") {
    const h = st.players[b.holder];
    const bob = h.airborne || h.dunk ? 0 : Math.abs(Math.sin(h.animT * 9)) * 2.4;
    // the bob bottoms out each time animT * 9 passes an odd multiple of PI / 2
    if (!h.airborne && !h.dunk && Math.floor((h.animT * 9) / Math.PI + 0.5) !== Math.floor(((h.animT - DT) * 9) / Math.PI + 0.5)) {
      emit(st, { type: "dribble", speed: Math.hypot(h.vx, h.vz) });
    }
    const up = h.dunk ? 7.8 : h.airborne && h.hasShotInAir ? 7.2 : 3.4 - bob;
    b.x = h.x + h.facing * (h.dunk ? 0.8 : 1.1);
    b.y = h.y + up;
    b.z = h.z + 0.4;
    return;
  }

  if (b.state === "flight" && b.flight) { updateFlight(st, b); return; }

  if (b.state === "net") {
    b.netT += DT;
    b.vy -= T.gravity * DT;
    b.y += b.vy * DT;
    if (b.y < 0.4) { b.y = 0.4; b.vy = Math.abs(b.vy) * 0.4; if (b.vy > 2) emit(st, { type: "bounce", v: b.vy }); }
    return;
  }

  if (st.tip?.stage === "count") { b.vy = 0; return; } // the ref holds the ball until GO

  // loose
  b.vy -= T.gravity * DT;
  b.x += b.vx * DT; b.y += b.vy * DT; b.z += b.vz * DT;
  if (b.y <= 0.4) {
    b.y = 0.4;
    if (b.vy < -3) { emit(st, { type: "bounce", v: -b.vy }); b.vy = -b.vy * 0.6; b.vx *= 0.8; b.vz *= 0.8; }
    else { b.vy = 0; b.vx *= 1 - 2.5 * DT; b.vz *= 1 - 2.5 * DT; }
  }
  if (b.x < 0.5 || b.x > COURT.length - 0.5) { b.vx = -b.vx * 0.5; b.x = clamp(b.x, 0.5, COURT.length - 0.5); }
  if (b.z < 0.5 || b.z > COURT.width - 0.5) { b.vz = -b.vz * 0.5; b.z = clamp(b.z, 0.5, COURT.width - 0.5); }

  if (st.phase === "play" || (st.phase === "tipoff" && !st.tip)) {
    let best: Player | undefined, bd = T.pickupRadius;
    for (const p of st.players) {
      if (p.knockdown > 0 || p.pickupCd > 0 || p.dunk) continue;
      // REB: on a miss, strong rebounders reach a little further and a little higher, so they win the scramble
      const rb = b.reboundable ? p.r.reb - 6 : 0;
      const reachTop = p.y + (p.airborne ? 9 : 8) + rb * T.rebEdge;
      if (b.y > reachTop || b.y < p.y - 0.5) continue;
      const d = dist2(p.x, p.z, b.x, b.z) - rb * T.rebEdge;
      if (d < bd) { bd = d; best = p; }
    }
    if (best) {
      if (b.reboundable) best.stats.reb++;
      giveBall(st, best);
    }
  }
}

function updateFlight(st: GameState, b: Ball) {
  const f = b.flight!;
  f.t += DT;
  const u = Math.min(1, f.t / f.dur);
  const px = b.x, py = b.y, pz = b.z;
  b.x = lerp(f.from.x, f.to.x, u);
  b.z = lerp(f.from.z, f.to.z, u);
  b.y = lerp(f.from.y, f.to.y, u) + 4 * f.arc * u * (1 - u);
  b.vx = (b.x - px) / DT; b.vy = (b.y - py) / DT; b.vz = (b.z - pz) / DT;
  const by = st.players[f.by];

  if (f.kind === "shot") {
    if (f.blockable && u < T.blockWindow * (1 + T.sloppyWindowBonus * (f.sloppy ?? 0))) {
      for (const o of opponents(st, by)) {
        if (!o.airborne || o.knockdown > 0) continue;
        const reach = (T.blockReach + o.r.blk * T.blockReachPerPoint) * (1 + T.sloppyReachBonus * (f.sloppy ?? 0));
        const d = Math.hypot(o.x - b.x, o.y + 7.4 - b.y, o.z - b.z);
        if (d < reach) {
          o.stats.blk++; gainSpec(st, o, T.specGain.block);
          emit(st, { type: "block", player: o.id, victim: by.id, on: "shot" });
          const away = by.team === 0 ? -1 : 1;
          void away;
          giveBall(st, o); o.noStealT = T.blockKeep;
          by.streak = 0;
          return;
        }
      }
    }
    if (f.points === 3 && u >= T.lateBlockFrom && u < T.lateBlockTo) {
      const rolled = (f.lateRolled ??= []);
      for (const o of opponents(st, by)) {
        if (!o.airborne || o.knockdown > 0 || rolled.includes(o.id)) continue;
        const reach = T.lateBlockReach + o.r.blk * T.blockReachPerPoint;
        if (Math.hypot(o.x - b.x, o.y + 7.4 - b.y, o.z - b.z) >= reach) continue;
        rolled.push(o.id);
        if (rand(st) >= (T.lateBlockChance + o.r.blk * T.lateBlockPerPoint) * bsFactor(st, o.team)) continue;
        o.stats.blk++; gainSpec(st, o, T.specGain.block);
        emit(st, { type: "block", player: o.id, victim: by.id, on: "shot", late: true });
        const away = by.team === 0 ? -1 : 1;
        void away;
        giveBall(st, o); o.noStealT = T.blockKeep;
        by.streak = 0;
        return;
      }
    }
    if (u >= 1) {
      if (f.made) {
        const kind = f.points === 4 ? "four" : f.points === 3 ? "three" : hoopDist(by) < T.layupDist ? "layup" : "two";
        score(st, by, f.points, kind, f.beforeBuzzer);
        b.state = "net"; b.flight = null; b.netT = 0;
        b.vx = b.vz = 0; b.vy = -6;
      } else {
        rimOut(st, by);
      }
    }
    return;
  }

  // pass
  for (const o of opponents(st, by)) {
    if (f.checked.includes(o.id) || o.knockdown > 0) continue;
    if (dist2(o.x, o.z, b.x, b.z) < 1.8 && b.y < o.y + 8.5) {
      f.checked.push(o.id);
      if (rand(st) < 0.22 + o.r.stl * 0.04 - by.r.pas * 0.012) {
        o.stats.stl++; gainSpec(st, o, T.specGain.steal);
        emit(st, { type: "steal", player: o.id, victim: by.id });
        giveBall(st, o);
        return;
      }
    }
  }
  if (u >= 1) {
    const to = st.players[f.target];
    if (to.knockdown <= 0 && dist2(to.x, to.z, b.x, b.z) < 4) {
      giveBall(st, to);
      to.assistFrom = by.id; to.assistT = 3;
      // alley-oop: receiver in the air near the rim, or holding shoot within range
      const d = hoopDist(to);
      if ((to.airborne && d < 10) || (to.input.shoot && d <= dunkRange(to, true) + 2)) startDunk(st, to);
    } else {
      looseBall(st, b.vx * 0.5, 2, b.vz * 0.5);
    }
  }
}

// ---------- clock and phases ----------

function updateClock(st: GameState) {
  const b = st.ball;
  switch (st.phase) {
    case "tipoff":
      if (!st.tip && st.phaseT > 6) { // nobody grabbed the tip
        const p = st.players.find((q) => q.team === st.nextTipTeam)!;
        giveBall(st, p);
      }
      return;
    case "setup": {
      // everyone walks to their spot; the ball is only inbounded a beat after the last one arrives, so it can't be picked off
      const placed = st.players.every((p) => p.knockdown > 0 || p.airborne || dist2(p.x, p.z, st.spots[p.id].x, st.spots[p.id].z) < 1);
      st.setupReadyT = placed ? st.setupReadyT + DT : 0;
      if (st.phaseT >= T.inboundSetupMax || (st.setupReadyT >= T.inboundSetupWait && st.phaseT >= T.inboundSetupMin)) finishInboundSetup(st);
      return;
    }
    case "inbound": {
      const inb = st.players[st.inbounder];
      const mate = teammate(st, inb);
      if (inb.holdT >= T.inboundAutoPass && st.ball.holder === inb.id && mate) throwPass(st, inb, mate);
      return;
    }
    case "scored":
      // with both teams on the floor every basket resets to an inbound; dev mode just hands the ball back
      if (!st.settings.dev && st.players.some((p) => p.team === st.possession) && st.players.some((p) => p.team !== st.possession)) {
        startInboundSetup(st);
        return;
      }
      if (st.phaseT >= T.scorePause) {
        const team = st.possession;
        const hx = attackHoopX(1 - team);
        const mates = st.players.filter((p) => p.team === team && p.knockdown <= 0);
        const own = st.players.filter((p) => p.team === team);
        const pool = mates.length ? mates : own.length ? own : st.players; // dev mode has no other team
        let best = pool[0];
        for (const p of pool) if (Math.abs(p.x - hx) < Math.abs(best.x - hx)) best = p;
        st.phase = "play"; st.phaseT = 0;
        giveBall(st, best);
        st.shotClock = T.shotClock;
        st.inboundProtect = T.inboundProtect;
      }
      break;
    case "buzzer":
      if (!(b.state === "flight" && b.flight?.kind === "shot") || st.phaseT > 3) {
        if (st.phaseT > 1.2) { st.phase = "break"; st.phaseT = 0; }
      }
      return;
    case "break":
      if (st.phaseT >= T.quarterBreak) {
        const regDone = st.quarter >= st.settings.quarters;
        if (regDone && st.score[0] !== st.score[1]) {
          st.phase = "over";
          emit(st, { type: "gameOver", winner: st.score[0] > st.score[1] ? 0 : 1 });
          return;
        }
        st.quarter++;
        st.clock = st.quarter > st.settings.quarters ? T.overtimeSeconds : st.settings.quarterSeconds;
        st.nextTipTeam = (1 - st.nextTipTeam) as 0 | 1;
        startQuarter(st);
      }
      return;
    case "over":
      return;
  }

  if (!st.clockRunning || st.settings.dev) return;
  st.clock = Math.max(0, st.clock - DT);
  const shotInAir = b.state === "flight" && b.flight?.kind === "shot";
  if (st.phase === "play" && !shotInAir && !b.reboundable) st.shotClock -= DT;

  if (st.phase === "play" && st.shotClock <= 0 && b.state === "held") {
    const h = st.players[b.holder];
    emit(st, { type: "shotClock", team: h.team });
    const other = st.players.find((p) => p.team !== h.team && p.knockdown <= 0) ?? st.players.find((p) => p.team !== h.team) ?? h;
    giveBall(st, other);
    st.inboundProtect = T.inboundProtect;
  }

  if (st.clock <= 0) {
    emit(st, { type: "buzzer", quarter: st.quarter });
    st.phase = "buzzer"; st.phaseT = 0;
    if (!shotInAir && b.state === "held") {
      const h = st.players[b.holder];
      if (h.hasShotInAir) h.hasShotInAir = false;
    }
    for (const p of st.players) { p.dunk = null; p.hangT = 0; }
  }
}
