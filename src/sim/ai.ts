// CPU players. A CPU only produces an Input, exactly like a keyboard or a controller,
// so it plays by the same rules and ratings as everyone else.
// Every few tenths of a second it scores its options and commits to one (utility AI).

import { COURT, CPU_LEVELS, TUNING as T, attackHoopX, defendHoopX, type CpuLevel } from "./tuning";
import type { GameState, Input, Player } from "./types";
import { DT, specialReady, clamp, giveBall, dist2, dunkChance, dunkRange, dunkTier, greenWindow, holder, hoopDist, isThree, shotPoints, opponents, shotBreakdown, teammate } from "./sim";

export interface Brain {
  seed: number;
  think: number;
  tx: number; tz: number;
  turbo: boolean;
  shootHold: number; // seconds left to keep shoot held
  stopT: number; // setting feet before a jumper
  pendingHold: number;
  tapPass: boolean;
  tapShoot: boolean;
  spotT: number;
  spotSide: number;
  devOwe: boolean; // dev dummy: it has shot and is owed the ball back
  devT: number; // dev dummy: seconds it has held the ball since the last attempt
  tipT: number;
  specT: number; // seconds the CPU has been sitting on a ready special (it fires after a short beat) // jump ball: seconds until this CPU presses jump (-1 = ball not at its peak yet)
}

export function createBrain(seed: number): Brain {
  return { seed: seed * 7919 + 13, think: 0, tx: 47, tz: 25, turbo: false, shootHold: 0, stopT: 0, pendingHold: 0, tapPass: false, tapShoot: false, spotT: 0, spotSide: 1, devT: 0, devOwe: false, tipT: -1, specT: -1 };
}

function rnd(b: Brain): number {
  b.seed = (b.seed * 1103515245 + 12345) & 0x7fffffff;
  return b.seed / 0x7fffffff;
}

export function cpuInput(st: GameState, p: Player, b: Brain, level: CpuLevel): Input {
  const L = CPU_LEVELS[level];
  const out: Input = { mx: 0, mz: 0, turbo: false, pass: false, shoot: false };

  if (st.tip) { // jump ball: stand still, and the jumper presses jump a reaction time after the ball peaks
    if (st.tip.stage === "up" && st.ball.vy <= 0 && st.players.find((q) => q.team === p.team) === p && st.tip.winner < 0) {
      if (b.tipT < 0) b.tipT = { rookie: 0.28, pro: 0.18, legend: 0.08 }[level] + rnd(b) * 0.2;
      b.tipT -= DT;
      if (b.tipT <= 0) out.shoot = true;
    }
    return out;
  }
  b.tipT = -1;

  // a full special meter in the attacking half: fire it a beat later (0.1-0.4 s), like a person spotting the READY
  const holding = st.ball.state === "held" && st.ball.holder === p.id;
  if (holding && !p.airborne && st.phase === "play" && st.settings.specials !== false && specialReady(p)) {
    if (b.specT < 0) b.specT = 0.1 + rnd(b) * 0.3;
    b.specT -= DT;
    b.tapShoot = false; b.tapPass = false; b.shootHold = 0; // nothing else goes first
    if (b.specT <= 0) out.special = !p.prev.special;
  } else b.specT = -1;

  if (b.stopT > 0) {
    // set feet briefly before the jumper
    b.stopT -= DT;
    if (b.stopT <= 0 || st.ball.holder !== p.id || st.ball.state !== "held") { b.stopT = 0; if (st.ball.holder === p.id) b.shootHold = b.pendingHold; }
    else return out;
  }
  if (b.shootHold > 0) { b.shootHold -= DT; out.shoot = true; }
  if (b.tapShoot) { out.shoot = !p.prev.shoot; if (out.shoot) b.tapShoot = false; }
  if (b.tapPass) { out.pass = !p.prev.pass; if (out.pass) b.tapPass = false; }

  b.think -= DT;
  b.spotT -= DT;
  // react fast to the ball being up for grabs or a shooter rising, slower to everything else
  if (b.think <= 0 || urgent(st, p)) {
    b.think = L.think * (0.7 + 0.6 * rnd(b));
    decide(st, p, b, L);
  }

  const dx = b.tx - p.x, dz = b.tz - p.z;
  const d = Math.hypot(dx, dz);
  if (d > 0.7) {
    const s = d < 3 ? d / 3 : 1;
    out.mx = (dx / d) * s; out.mz = (dz / d) * s;
  }
  out.turbo = b.turbo || out.turbo;
  return out;
}

function urgent(st: GameState, p: Player): boolean {
  // a teammate asking for the ball or a shot gets an answer on this tick, not at the next think
  if (p.requestPass || p.requestShot) return true;
  const h = holder(st);
  if (!h || h.team === p.team || dist2(h.x, h.z, p.x, p.z) > 6) return false;
  // only the moment a shooter leaves the floor, so the block roll happens once per shot
  if (h.airborne && h.hasShotInAir && h.jumpT < DT * 1.5) return true;
  if (h.dunk && h.dunk.t < DT * 1.5) return true;
  return false;
}

type Level = (typeof CPU_LEVELS)[CpuLevel];

function decide(st: GameState, p: Player, b: Brain, L: Level) {
  b.turbo = false;
  const ball = st.ball;
  if (p.knockdown > 0 || p.dunk) return;

  if (st.phase === "setup") return; // the game walks everyone into place
  if (st.phase === "inbound") return inbound(st, p, b);

  if (st.phase === "scored" || st.phase === "buzzer" || st.phase === "break") {
    const mine = st.possession === p.team;
    const hx = mine ? attackHoopX(p.team) : defendHoopX(p.team);
    b.tx = lerpTo(47, hx, mine ? 0.3 : 0.6);
    b.tz = 25 + (p.id % 2 ? 9 : -9);
    return;
  }

  if (ball.state === "held") {
    const h = st.players[ball.holder];
    if (h.id === p.id) return withBall(st, p, b, L);
    if (h.team === p.team) return offBall(st, p, b, h);
    return defend(st, p, b, L, h);
  }

  if (ball.state === "flight" && ball.flight) {
    const f = ball.flight;
    const shooter = st.players[f.by];
    if (f.kind === "shot") return crashBoards(st, p, b, shooter);
    if (shooter.team === p.team) {
      if (f.target !== p.id) offBall(st, p, b, st.players[f.target]);
      else { b.tx = f.to.x; b.tz = f.to.z; }
    } else {
      const lane = dist2(p.x, p.z, ball.x + ball.vx * 0.15, ball.z + ball.vz * 0.15);
      if (lane < 6) { b.tx = ball.x + ball.vx * 0.15; b.tz = ball.z + ball.vz * 0.15; b.turbo = true; }
      else guardSpot(st, p, b);
    }
    return;
  }

  // loose ball or tip: the nearest player on each team chases, the other one holds a spot
  chaseLoose(st, p, b, L);
}

// How the CPU's habits come from ratings (1-10, 5 is neutral). No archetype is consulted.
//  3PT: willingness to shoot from range, and how much it hunts the arc
//  DNK/POW: attacking, shoving and crashing the paint; BLK: contesting shots; PAS: looking for the open man; STL: gambling for the ball
//  REB: crashing the boards; SPD: how far it dares to roam from its man
const threeWill = (p: Player) => 0.55 + 0.09 * p.r.thr; // 3PT 2 -> 0.73, 5 -> 1.0, 10 -> 1.45 on a three's expected value
const perimeter = (p: Player) => clamp(0.5 + (p.r.thr - p.r.dnk) / 18, 0, 1); // 0 = lives at the rim, 1 = lives on the arc

function inbound(st: GameState, p: Player, b: Brain) {
  const inb = st.players[st.inbounder];
  if (p.id === inb.id) {
    // look for a moment, then throw it in
    if (p.holdT > 0.15 + rnd(b) * 0.3) b.tapPass = true;
    return;
  }
  const spot = st.spots[p.id];
  if (p.team === inb.team) {
    // shuffle around the free throw line to get open
    if (b.spotT <= 0) { b.spotT = 0.6 + rnd(b) * 0.6; b.spotSide = rnd(b) < 0.5 ? -1 : 1; }
    b.tx = spot.x; b.tz = spot.z + b.spotSide * 4;
  } else {
    b.tx = spot.x; b.tz = spot.z; // wait at the spot until the ball is in
  }
}

function lerpTo(a: number, b: number, t: number) { return a + (b - a) * t; }

/** A full meter: the CPU only wants to get into the attacking half and fire the special. */
function specialPending(st: GameState, p: Player): boolean {
  return st.settings.specials !== false && p.specMeter >= 1 && st.shotClock > 3; // drives into the half court if it isn't there yet
}

function withBall(st: GameState, p: Player, b: Brain, L: Level) {
  if (p.airborne) return;
  const hx = attackHoopX(p.team), dir = p.team === 0 ? 1 : -1;
  const d = hoopDist(p);
  if (specialPending(st, p)) { b.tx = hx - dir * 10; b.tz = COURT.hoopZ; return; } // keep the ball and wait for the special
  const mate = teammate(st, p);
  const opps = opponents(st, p);
  // a teammate with a full meter gets the ball (when the lane is open) so they can cash it in
  if (mate && st.settings.specials !== false && mate.specMeter >= 1 && p.specMeter < 1 && p.holdT > 0.2 && !opps.some((o) => segDist(p.x, p.z, mate.x, mate.z, o.x, o.z) < 2.4)) { b.tapPass = true; return; }
  const nearest = Math.min(...opps.map((o) => (o.knockdown > 0 ? 99 : dist2(o.x, o.z, p.x, p.z))));
  const three = isThree(p.team, p.x, p.z);
  const pts = shotPoints(st, p.team, p.x, p.z);
  // a four's make chance is flat 15% at any distance past the arc, so cap how deep the CPU will call one (the shot clock still forces it)
  const tooDeep = d > COURT.fourR + 6;
  const rawEv = tooDeep ? 0 : shotBreakdown(st, p, p.x, p.z, 1).chance * pts; // judged as a set shot: the CPU stops before shooting
  const ev = rawEv * (three ? threeWill(p) : 1); // a shooter sees a three as a better deal than its odds say
  const smart = rnd(b) < L.bestChoice;

  const shoot = () => {
    if (d <= dunkRange(p, true)) { b.turbo = true; b.tapShoot = true; }
    else {
      b.tapShoot = false;
      // aim for the middle of the green zone; aimError spreads the release around it
      const { lo } = greenWindow(p);
      const target = (lo + 1) / 2 + (rnd(b) - 0.5) * L.aimError * 4;
      const hold = T.meterTime * target;
      const speed = Math.hypot(p.vx, p.vz);
      // a quick gather (down to about 5 ft/s) when there is room; under pressure it fires on the move
      if (speed > 6 && nearest > 6 && rnd(b) < L.setFeet) { b.stopT = Math.min(0.15, (speed - 5) / T.accel + 0.02); b.pendingHold = hold; }
      else b.shootHold = hold;
    }
  };

  if (p.requestShot) { p.requestShot = false; shoot(); return; }
  if (p.requestPass && mate) { p.requestPass = false; b.tapPass = true; return; }
  if (st.shotClock < 2.2) { shoot(); return; }

  // lane to the rim: is anyone standing between me and the hoop?
  const laneBlocked = opps.some((o) => o.knockdown <= 0 && dir * (o.x - p.x) > 0 && dir * (hx - o.x) > -2 && Math.abs(o.z - (p.z + (25 - p.z) * Math.min(1, dir * (o.x - p.x) / Math.max(1, Math.abs(hx - p.x))))) < 3.2);

  if (d <= dunkRange(p, true) && (!laneBlocked || (rnd(b) < 0.15 + (p.r.dnk - 5) * 0.1 + (p.r.pow - 5) * 0.03))) {
    // a dunk is on, but a teammate open on the arc with a better look gets the ball some of the time
    if (mate && p.holdT > 0.3 && rnd(b) < T.cpuKickOut && isThree(mate.team, mate.x, mate.z)) {
      const dunkEv = dunkChance(st, p, dunkTier(p, true, d)) * 2;
      const mEv = shotBreakdown(st, mate, mate.x, mate.z, 1).chance * 3 * threeWill(mate);
      const laneOpen = !opps.some((o) => segDist(p.x, p.z, mate.x, mate.z, o.x, o.z) < 2.4);
      if (laneOpen && mEv > dunkEv * T.cpuKickOutBar) { b.tapPass = true; return; }
    }
    shoot(); return;
  }

  // pass if a teammate has a clearly better look. Both sides are judged on real expected points (no shooter's-love
  // bonus on threes), so a shooter doesn't keep the ball from a teammate who is about to dunk.
  if (mate && p.holdT > T.cpuPassLook && smart) {
    const mNear = hoopDist(mate) < dunkRange(mate, true);
    const mEv = mNear
      ? dunkChance(st, mate, dunkTier(mate, true, hoopDist(mate))) * 2
      : shotBreakdown(st, mate, mate.x, mate.z, 1).chance * shotPoints(st, mate.team, mate.x, mate.z);
    const laneOpen = !opps.some((o) => segDist(p.x, p.z, mate.x, mate.z, o.x, o.z) < 2.4);
    const pressure = nearest < 3.2 ? 0.35 : 0;
    if (laneOpen && mEv + pressure > rawEv * T.cpuPassBar + 0.1 + (5 - p.r.pas) * 0.025) { b.tapPass = true; return; }
  }

  // the bar to pull the trigger: shooters lower it, rim-only players raise it
  const shootBar = 0.95 - (p.r.thr - 5) * 0.02 - (p.r.dnk - 5) * 0.01 + (d > dunkRange(p, true) ? (6 - p.r.thr) * 0.01 : 0);
  if (smart && ev > shootBar && nearest > 3.5) { shoot(); return; }
  if (p.holdT > 3.5 && ev > 0.75) { shoot(); return; }

  // otherwise move: players with 3PT above DNK hunt an open spot on the arc, everyone else attacks the rim
  if (d > 21 && rnd(b) < clamp((p.r.thr - 4) * 0.12, 0, 0.75) * (0.5 + perimeter(p))) {
    const ang = (p.z < 25 ? -1 : 1) * (0.5 + rnd(b) * 0.6);
    b.tx = hx - dir * Math.cos(ang) * 24.8; b.tz = 25 + Math.sin(ang) * 24.8;
  } else {
    b.tx = hx - dir * 2; b.tz = 25;
    const def = opps.filter((o) => o.knockdown <= 0).sort((a, c) => dist2(a.x, a.z, p.x, p.z) - dist2(c.x, c.z, p.x, p.z))[0];
    if (def && dist2(def.x, def.z, p.x, p.z) < 7 && dir * (def.x - p.x) > -1) {
      const side = p.z >= def.z ? 1 : -1; // go around the defender
      b.tx = p.x + dir * 6; b.tz = clamp(p.z + side * 7, 3, 47);
    }
    b.turbo = (!laneBlocked || nearest > 5) && (p.turbo > 25 || p.onFire);
  }
}

function offBall(st: GameState, p: Player, b: Brain, h: Player) {
  const hx = attackHoopX(p.team), dir = p.team === 0 ? 1 : -1;
  if (b.spotT <= 0) { b.spotT = 2.5 + rnd(b) * 2; b.spotSide = h.z < 25 ? 1 : -1; if (rnd(b) < 0.3) b.spotSide *= -1; }
  const side = b.spotSide;
  let sx: number, sz: number;
  // where to stand with no ball: the stronger 3PT is over DNK, the closer to the arc; otherwise near the rim
  const per = perimeter(p);
  if (per > 0.7) { const a = side * (0.45 + 0.4 * (b.spotT % 1)); sx = hx - dir * Math.cos(a) * 25; sz = 25 + Math.sin(a) * 25; }
  else { const r = 6 + 19 * per / 0.7; sx = hx - dir * r; sz = 25 + side * (7 + 7 * per); }
  // keep space from the ball handler
  if (dist2(sx, sz, h.x, h.z) < 9) sz = clamp(sz + (sz > h.z ? 8 : -8), 3, 47);
  b.tx = sx; b.tz = sz;
  b.turbo = dist2(p.x, p.z, sx, sz) > 12 && p.turbo > 50;
}

function myMan(st: GameState, p: Player): Player {
  const mates = st.players.filter((o) => o.team === p.team);
  const opps = opponents(st, p);
  return opps[Math.min(mates.indexOf(p), opps.length - 1)];
}

function guardSpot(st: GameState, p: Player, b: Brain) {
  const man = myMan(st, p);
  const hx = defendHoopX(p.team);
  b.tx = lerpTo(man.x, hx, 0.3);
  b.tz = lerpTo(man.z, 25, 0.3);
}

function defend(st: GameState, p: Player, b: Brain, L: Level, h: Player) {
  const hx = defendHoopX(p.team);
  const man = myMan(st, p);
  const dh = dist2(p.x, p.z, h.x, h.z);
  const handlerNearRim = dist2(h.x, h.z, hx, 25) < 12;
  const helping = man.id !== h.id && handlerNearRim && dh < dist2(man.x, man.z, h.x, h.z);

  if (man.id === h.id || helping) {
    const toHoop = Math.hypot(hx - h.x, 25 - h.z) || 1;
    b.tx = h.x + ((hx - h.x) / toHoop) * 3; b.tz = h.z + ((25 - h.z) / toHoop) * 3;
    b.turbo = dh > 7 && p.turbo > 20;
    if ((h.airborne && h.hasShotInAir) || h.dunk) {
      if (dh < 5.5 && !p.airborne && rnd(b) < L.blockReact * clamp(0.5 + p.r.blk * 0.1, 0.5, 1.2)) b.tapShoot = true;
      return;
    }
    if (dh < T.stealRange && st.inboundProtect <= 0) {
      const shoveBias = 0.02 + Math.max(0, p.r.pow - 3) * 0.015;
      if (p.shoveCd <= 0 && rnd(b) < shoveBias) { b.turbo = true; b.tapPass = true; return; }
      if (p.stealCd <= 0 && rnd(b) < L.stealRate * (0.5 + p.r.stl * 0.07)) { b.turbo = false; b.tapPass = true; }
    }
    return;
  }
  guardSpot(st, p, b);
}

function crashBoards(st: GameState, p: Player, b: Brain, shooter: Player) {
  const hx = attackHoopX(shooter.team);
  const away = shooter.team === 0 ? -1 : 1;
  const crash = p.r.reb >= 8 || p.team !== shooter.team;
  if (crash) { b.tx = hx + away * 5; b.tz = 25 + (p.id % 2 ? 4 : -4); b.turbo = p.turbo > 30; }
  else { b.tx = hx + away * 22; b.tz = 25; }
}

function chaseLoose(st: GameState, p: Player, b: Brain, L: Level) {
  const ball = st.ball;
  const lead = Math.min(0.5, Math.max(0, ball.y - 4) / 20);
  const px = ball.x + ball.vx * lead, pz = ball.z + ball.vz * lead;
  const mates = st.players.filter((o) => o.team === p.team && o.knockdown <= 0);
  const myD = dist2(p.x, p.z, px, pz);
  const closest = mates.every((o) => dist2(o.x, o.z, px, pz) >= myD - 0.01);
  if (closest || myD < 10) {
    b.tx = px; b.tz = pz; b.turbo = true;
    const hd = dist2(p.x, p.z, ball.x, ball.z);
    if (!p.airborne && hd < 3.2 && ball.y > 7.5 && ball.y < 14 && ball.vy < 4 && rnd(b) < 0.4 + L.blockReact * 0.5) b.tapShoot = true;
  } else {
    guardSpot(st, p, b);
  }
}

function segDist(ax: number, az: number, bx: number, bz: number, px: number, pz: number): number {
  const vx = bx - ax, vz = bz - az;
  const t = clamp(((px - ax) * vx + (pz - az) * vz) / (vx * vx + vz * vz || 1), 0, 1);
  return Math.hypot(px - (ax + vx * t), pz - (az + vz * t));
}

export { COURT };

/** Dev-mode practice dummy: stands still, keeps shooting threes or dunks, and/or defends the human. */
export interface DevCfg { stationary: boolean; shoot: "off" | "three" | "dunk"; defend: boolean }

export function devCpuInput(st: GameState, p: Player, b: Brain, cfg: DevCfg): Input {
  const out: Input = { mx: 0, mz: 0, turbo: false, pass: false, shoot: false };
  if (cfg.shoot === "off") {
    if (!cfg.defend) return out;
    const d = cpuInput(st, p, b, st.settings.cpuLevel);
    if (cfg.stationary) { d.mx = 0; d.mz = 0; d.turbo = false; }
    return d;
  }
  if (b.shootHold > 0) { b.shootHold -= DT; out.shoot = true; return out; } // keep the jumper held until the green release
  const ball = st.ball;
  const busy = p.airborne || !!p.dunk || p.hangT > 0 || p.knockdown > 0 || (ball.state === "flight" && ball.flight?.kind === "shot");
  if (busy) { b.devT = 0; return out; }
  if (ball.state === "held") {
    if (ball.holder !== p.id) { // after a make the sim hands the ball to the other side; take it back
      if (b.devOwe && st.phase === "play") { giveBall(st, p); b.devOwe = false; b.devT = 0; }
      return out;
    }
    if (st.phase !== "play") return out;
    b.devT += DT;
    if (b.devT < 2) return out; // 2 s between attempts
    b.devT = 0; b.devOwe = true;
    out.shoot = true;
    if (cfg.shoot === "dunk") out.turbo = true;
    else b.shootHold = T.meterTime * (greenWindow(p).lo + 1) / 2;
    return out;
  }
  if (ball.state !== "flight" && (st.phase === "play" || st.phase === "tipoff")) { giveBall(st, p); b.devT = 0; b.devOwe = false; } // after a make or a miss the ball comes back
  return out;
}
