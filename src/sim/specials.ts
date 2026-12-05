// Level 4 special dunks. Shatter flies on its own (sim.ts); the others are scripted cinematics that freeze the rest of the game. Each is a pure function of time,
// so the sim (positions, scoring), the renderer (poses, effects) and the dunk review page all play the same thing.
// Units are feet and seconds, same as the sim. "Actor" is the player doing the special, "opp" is their victim.

import { COURT } from "./tuning";

export type SpecialMove = "shatter" | "mario" | "backboard";
/** The moves played by this module (Shatter is the original in-flight special in sim.ts). */
export type ScriptedMove = Exclude<SpecialMove, "shatter">;

export interface SeqGeom {
  ax: number; az: number; // actor start
  ox: number; oz: number; // opponent start
  hx: number; // x of the rim being attacked
  dir: 1 | -1; // which way the actor attacks (+1 = toward high x)
}

/** One character on screen. anim names are the sprite animations; t is seconds for run/turbo/idle and a 0..1 phase for the rest. */
export interface SeqBody { x: number; y: number; z: number; fx: number; fz: number; anim: string; t: number; ball: boolean }
export interface SeqOpp extends SeqBody { squash: number }
export interface SeqFrame {
  actor: SeqBody;
  opp: SeqOpp;
  ball: { x: number; y: number; z: number } | null; // null = the ball is in someone's hand
  slow: number; // game time scale (1 = normal)
  dark: number; // 0..1 how far the arena lights are down (spotlights on the actor and opp)
  solo: boolean; // spotlight only the actor (no victim in this one)
  cam: { x: number; y: number; z: number }; // what the camera should keep in view
}
export interface SeqEvent { t: number; name: string }
export interface SeqPlan { T: number; events: SeqEvent[]; frame: (t: number) => SeqFrame }

export const SPECIAL_NAMES: Record<SpecialMove, string> = {
  shatter: "Shatter Special", mario: "The Mario", backboard: "The Backboard",
};

const HEAD_Y = 6.9; // standing on an opponent's head
const END_Y = COURT.rimY - 4.8; // player's feet at the slam (same as a normal dunk)
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (u: number) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
const unit = (dx: number, dz: number): [number, number, number] => { const d = Math.hypot(dx, dz) || 1; return [dx / d, dz / d, d]; };
const body = (x: number, y: number, z: number, fx: number, fz: number, anim: string, t: number, ball = false): SeqBody => ({ x, y, z, fx, fz, anim, t, ball });

/** Run at the rim and finish with a two-hand jam. tt = seconds since this segment started. */
function runDunk(g: SeqGeom, sx: number, sz: number, tt: number) {
  const ex = g.hx - g.dir * 1.3, ez = COURT.hoopZ;
  const [ux, uz, D] = unit(ex - sx, ez - sz);
  const lead = Math.min(D, 7), run = (D - lead) / 26, FL = 0.85;
  const slam = run + FL;
  let b: SeqBody;
  if (tt < run) b = body(sx + ux * 26 * tt, 0, sz + uz * 26 * tt, ux, uz, "turbo", tt, true);
  else if (tt < slam) {
    const u = (tt - run) / FL, e = ease(u);
    const x0 = sx + ux * 26 * run, z0 = sz + uz * 26 * run;
    b = body(lerp(x0, ex, e), lerp(0, END_Y, Math.sin((u * Math.PI) / 2)) + Math.sin(u * Math.PI) * 3.4, lerp(z0, ez, e), ux, uz, "dunk:twohand", u, true);
  } else b = body(ex, END_Y, ez, ux, uz, "hang", clamp((tt - slam) / 0.35, 0, 1));
  return { b, slam, run, FL, slow: tt > run + FL * 0.45 && tt < slam + 0.25 ? 0.55 : 1 };
}

const darkAt = (t: number, T: number) => clamp(t / 0.4, 0, 1) * clamp((T - t) / 0.4, 0, 1);

// ---------------------------------------------------------------------------------------------------------
// THE MARIO: stomp the nearest opponent's head (they squash flat), spring off it into a 360 dunk twice as high.
function mario(g: SeqGeom): SeqPlan {
  const [ux, uz, d1] = unit(g.ox - g.ax, g.oz - g.az);
  const Ta = 0.45 + Math.min(d1, 14) / 14 * 0.25, hold = 0.35, tL = Ta + hold;
  const ex = g.hx - g.dir * 1.3, ez = COURT.hoopZ;
  const F = 0.9 + Math.min(Math.hypot(ex - g.ox, ez - g.oz) / 40, 1) * 0.6, tS = tL + F, T = tS + 0.4;
  const squashAt = (t: number) => {
    if (t < Ta) return 1;
    if (t < Ta + 0.1) return lerp(1, 0.55, (t - Ta) / 0.1);
    if (t < tL) return lerp(0.55, 0.45, ease((t - Ta - 0.1) / (hold - 0.1)));
    if (t < tL + 0.35) { const k = (t - tL) / 0.35; return 1 + (0.45 - 1) * Math.cos(k * Math.PI * 1.5) * (1 - k); }
    return 1;
  };
  return {
    T, events: [{ t: Ta, name: "stomp" }, { t: tL, name: "launch" }, { t: tS, name: "slam" }],
    frame(t) {
      const sq = squashAt(t);
      let a: SeqBody;
      if (t < Ta) { const u = t / Ta, e = ease(u); a = body(lerp(g.ax, g.ox, e), HEAD_Y * e + Math.sin(u * Math.PI) * 3.2, lerp(g.az, g.oz, e), ux, uz, "sp:stomp", u, true); }
      else if (t < tL) a = body(g.ox, HEAD_Y * sq, g.oz, ux, uz, "sp:crouch", (t - Ta) / hold, true);
      else if (t < tS) {
        const u = (t - tL) / F, e = ease(u), y0 = HEAD_Y * 0.45;
        a = body(lerp(g.ox, ex, e), lerp(y0, END_Y, u) + 10 * Math.sin(u * Math.PI), lerp(g.oz, ez, e), g.dir, 0, "dunk:spin", u, true);
      } else a = body(ex, END_Y, ez, g.dir, 0, "hang", clamp((t - tS) / 0.35, 0, 1));
      const flying = t >= tL;
      return {
        actor: a,
        opp: { ...body(g.ox, 0, g.oz, -ux, -uz, "land", 1), squash: sq },
        ball: null, solo: false,
        slow: t > tL + F * 0.5 && t < tS + 0.2 ? 0.55 : 1,
        dark: darkAt(t, T),
        cam: flying ? { x: a.x, y: a.y, z: a.z } : { x: (g.ax + g.ox) / 2, y: 4, z: (g.az + g.oz) / 2 },
      };
    },
  };
}

// ---------------------------------------------------------------------------------------------------------
// THE BACKBOARD: from wherever it is pressed, throw the ball off the glass and leave the floor in the same moment. The ball is back in his hands
// within the first 25% of the jump; the other 75% is the 540 and the slam with his back to the rim. The longer the shot, the longer the hang time.
function backboard(g: SeqGeom): SeqPlan {
  const ex = g.hx - g.dir * 1.3, ez = COURT.hoopZ, bx = g.hx + g.dir * 1.25, BY = 11.5, HAND = 6.3;
  const dh = Math.hypot(bx - g.ax, ez - g.az);
  const J = clamp(1.0 + dh / 32, 1.1, 2.2); // seconds in the air
  const tRel = 0.19, tS = tRel + J, T = tS + 0.4; // the throw winds up, lets go, and he jumps at that instant
  const FRAC = 0.25;
  // where he is at jump phase u: he travels from where he stood to the rim; y = a hop that settles to the slam height
  const at = (u: number) => ({ x: lerp(g.ax, ex, ease(u)), z: lerp(g.az, ez, ease(u)), y: END_Y * Math.sin((u * Math.PI) / 2) + 3.8 * Math.sin(u * Math.PI) });
  const pc = at(FRAC);
  const sx0 = g.ax + g.dir * 0.5, sy0 = 4.4;
  const d1 = Math.hypot(bx - sx0, ez - g.az, BY - sy0), d2 = Math.hypot(bx - pc.x, ez - pc.z, BY - (pc.y + HAND));
  const tCatch = tRel + FRAC * J, tBoard = tRel + (tCatch - tRel) * (d1 / (d1 + d2));
  const oppY = { ...body(g.ox, 0, g.oz, -g.dir, 0, "land", 1), squash: 1 };
  return {
    T, events: [{ t: tRel, name: "throw" }, { t: tBoard, name: "board" }, { t: tCatch, name: "catch" }, { t: tS, name: "slam" }],
    frame(t) {
      let a: SeqBody;
      if (t < tRel) a = body(g.ax, 0, g.az, g.dir, 0, "sp:throw", clamp(t / 0.33, 0, 1), true);
      else if (t < tCatch) { const u = (t - tRel) / J, q = at(u); a = body(q.x, q.y, q.z, g.dir, 0, "sp:reach", u / FRAC); }
      else if (t < tS) { const u = (t - tRel) / J, q = at(u); a = body(q.x, q.y, q.z, g.dir, 0, "dunk:back540", (u - FRAC) / (1 - FRAC), true); }
      else a = body(ex, END_Y, ez, g.dir, 0, "hang", clamp((t - tS) / 0.35, 0, 1));

      let ball: SeqFrame["ball"] = null;
      if (t >= tRel && t < tBoard) { const k = (t - tRel) / (tBoard - tRel); ball = { x: lerp(sx0, bx, k), y: lerp(sy0, BY, k) + Math.sin(k * Math.PI) * 1.5, z: lerp(g.az, ez, k) }; }
      else if (t >= tBoard && t < tCatch) { const k = (t - tBoard) / (tCatch - tBoard); ball = { x: lerp(bx, pc.x, k), y: lerp(BY, pc.y + HAND, k) + Math.sin(k * Math.PI) * 1.2, z: lerp(ez, pc.z, k) }; }
      const early = t < tCatch; // early on, keep the glass and the shooter both in view
      return {
        actor: a, opp: oppY, ball, solo: true,
        slow: t > tCatch + (tS - tCatch) * 0.5 && t < tS + 0.2 ? 0.55 : 1, dark: darkAt(t, T),
        cam: early ? { x: (a.x + bx) / 2, y: Math.max(a.y, 6), z: a.z } : { x: a.x, y: a.y, z: a.z },
      };
    },
  };
}

export function seqPlan(kind: ScriptedMove, g: SeqGeom): SeqPlan {
  return kind === "mario" ? mario(g) : backboard(g);
}
