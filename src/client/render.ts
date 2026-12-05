// Draws the game at 480x270 and lets CSS scale it up with crisp pixels.
// Players are baked skeleton sprites (sprites/dunk-sprites.js); the camera scrolls with the ball, Hangtime style.

import { ARCHETYPES } from "../sim/archetypes";
import { COURT, TUNING as TUNE } from "../sim/tuning";
import type { GameState, Player } from "../sim/types";
import { greenWindow, specialReady } from "../sim/sim";
import { SPECIAL_NAMES } from "../sim/specials";
import uncLogoUrl from "./assets/unc-logo.png";
import { bodyFor } from "./roster/bodies.js";
import { PLAYERS, playerById, type CustomPlayer } from "./roster/index";
import {
  ACTION_KEYS, ACTION_SECONDS, BALL_RADIUS, HANG_SWING_SECONDS, HEAD_PRESETS, cineLights, cineLightsMulti, specialFlight, cineZoom, drawShatter, shatterCine, JUMP_SECONDS, PlayerSprites, SHOT_KEYS, SKIN_PRESETS, facingFromVelocity, shotPhaseFromPress,
  type Anim, type DunkType, type Look, type HeadLook,
} from "./sprites/dunk-sprites.js";

export const W = 480, H = 270;
const ZOOM = 0.85; // camera pulled back 15% from the original 14.4 px/ft (Chad, 2026-10-05)
const S = 14.4 * ZOOM; // pixels per foot at the near sideline: about 40% of the court across the screen
let PLAYER_SCALE = 0.75; // players (body + head) and the ball in their hands, scaled down so the court feels bigger (Chad, 2026-10-05)
let SPR_SCALE = ZOOM * PLAYER_SCALE;
const ANCHOR_Y = 160; // screen y of the floor point the camera is looking at
const Z_K = 0.33;
// camera limits: the far sideline never drops below the crowd, the near one never rises above the player cards
const CAM_X: [number, number] = [12, 82];
const CAM_Z: [number, number] = [9, 33];
export const FONT = '"Press Start 2P", "Courier New", monospace';

// main/shorts/trim = the Classic tank-top kit; dark = UI panels behind white text; ink = text drawn on main
export const TEAMS = [
  { name: "HOJO", main: "#7bafd4", shorts: "#7bafd4", trim: "#ffffff", dark: "#2c5f8a", ink: "#ffffff" },
  { name: "EHAUS", main: "#ffffff", shorts: "#ffffff", trim: "#7bafd4", dark: "#1f2f52", ink: "#7bafd4" },
];
export type TeamKit = { main: string; shorts: string; trim: string };
const JERSEY_NUMBERS = ["1", "3", "5", "11", "13", "21", "23", "33"];
const SKIN = ["#f1c9a5", "#dca77c", "#b97a50", "#8d5a3b", "#5f3b25"];
export const DEVICE_COLORS = ["#ff5470", "#3ec1ff", "#ffe14d", "#5dff9a"];

let camX = 47, camZ = 22, anchorY = 156, lastBallX = 47;
let shake = 0;
interface Particle { x: number; y: number; vx: number; vy: number; life: number; color: string }
const particles: Particle[] = [];
let crowd: HTMLCanvasElement | null = null;

// Shatter Special: the backboard explodes at the slam and stays an empty frame until the next inbound
interface Shatter { side: 0 | 1; t: number; corners: [number, number][]; floorY: number; seed: number }
let shatter: Shatter | null = null;
const boardBroken: [boolean, boolean] = [false, false];
let onShatter: ((team: 0 | 1, player: number) => void) | null = null;
export function setShatterHandler(fn: (team: 0 | 1, player: number) => void) { onShatter = fn; }
function boardCorners(side: 0 | 1): [number, number][] {
  const boardX = side === 0 ? 4 : 90;
  return ([[13.5, 22], [13.5, 28], [9.5, 28], [9.5, 22]] as const).map(([y, z]) => { const q = proj(boardX, y, z); return [q.x, q.y] as [number, number]; });
}

// Shatter Special cinematic: slow motion, zoom toward the dunker and the rim, lights down, two spotlights
const CINE_OFF = { timeScale: 1, zoom: 1, dark: 0, active: false, seq: false };
let cine: { timeScale: number; zoom: number; dark: number; active: boolean; seq: boolean } = CINE_OFF, cineId = -1;
/** Called once per frame before the sim runs; returns how fast game time should pass (1 = normal, down to 0.4). */
/** Eased slow-down for a special: 1 -> 1/specialSlow -> 1 over its progress u (0..1), with 30% ramps each end. */
const specSlow = (u: number) => { const k = Math.sin(Math.PI / 2 * Math.min(1, Math.max(0, Math.min(u, 1 - u)) / 0.3)); return 1 - (1 - 1 / TUNE.specialSlow) * k * k; };
export function cineTimeScale(st: GameState): number {
  if (st.seq) { // a scripted special: lights down on both players, a little zoom, slow motion on the finish
    const f = st.seq.plan.frame(st.seq.t);
    cine = { timeScale: specSlow(st.seq.t / st.seq.plan.T), zoom: 1, dark: 0.72 * f.dark, active: f.dark > 0, seq: true };
    return cine.timeScale;
  }
  let r: ReturnType<typeof shatterCine> | null = null;
  for (const p of st.players) if (p.dunk?.special) { cineId = p.id; r = shatterCine(specialFlight(p.dunk.t, p.dunk.T).cineU, null); }
  if (!r && shatter && cineId >= 0) r = shatterCine(1, shatter.t);
  const sp = st.players.find((p) => p.dunk?.special);
  cine = r && r.active ? { ...r, timeScale: sp?.dunk ? specSlow(sp.dunk.t / sp.dunk.T) : 1, zoom: 1, seq: false } : CINE_OFF;
  return cine.timeScale;
}

/** Breaks the backboard the player just dunked on. The scripted level 4 specials call this on their slam. */
export function triggerShatter(team: 0 | 1, playerId: number) {
  const side: 0 | 1 = team === 0 ? 1 : 0;
  shatter = { side, t: 0, corners: boardCorners(side), floorY: proj(side === 0 ? 4 : 90, 0, 25).y, seed: (Math.random() * 1e6) | 0 };
  boardBroken[side] = true;
  onShatter?.(team, playerId);
}

// Rim sparkle on a made basket: lives at the rim in court space, so it is depth-sorted with the players
interface Spark { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; color: string }
const sparks: Spark[] = [];
const SPARK_BLUE = ["#7bafd4", "#7bafd4", "#7bafd4", "#a2aaad"], SPARK_FIRE = ["#ffd23f", "#ff6a1a", "#ff6a1a", "#e2452b"];
const netBurn: [number, number] = [9, 9]; // seconds since a fiery make burned the net on each side (9 = intact)
export function rimSparkle(team: 0 | 1, fire = false) {
  const x = team === 0 ? COURT.length - COURT.hoopInset : COURT.hoopInset;
  const colors = fire ? SPARK_FIRE : SPARK_BLUE;
  if (fire) netBurn[team === 0 ? 1 : 0] = 0;
  for (let i = 0; i < 40; i++) {
    const a = Math.random() * Math.PI * 2, v = 6 + Math.random() * 14, life = 0.35 + Math.random() * 0.45;
    sparks.push({ x, y: COURT.rimY, z: COURT.hoopZ, vx: Math.cos(a) * v, vy: (Math.random() - 0.3) * v, vz: Math.sin(a) * v * 0.6, life, max: life, color: colors[i % colors.length] });
  }
}
function drawSparks(g: CanvasRenderingContext2D, dt: number) {
  for (let i = sparks.length - 1; i >= 0; i--) {
    const q = sparks[i];
    q.life -= dt;
    if (q.life <= 0) { sparks.splice(i, 1); continue; }
    q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
    q.vx *= 0.95; q.vy = q.vy * 0.95 - 14 * dt; q.vz *= 0.95;
    const s = proj(q.x, q.y, q.z), f = q.life / q.max, r = f > 0.5 ? 2 : 1;
    g.globalAlpha = Math.min(1, f * 2);
    g.fillStyle = q.color; g.fillRect(Math.round(s.x) - r, Math.round(s.y) - r, r * 2, r * 2);
    if (f > 0.7) { g.fillStyle = q.color; g.fillRect(Math.round(s.x) - 1, Math.round(s.y) - 4, 2, 8); g.fillRect(Math.round(s.x) - 4, Math.round(s.y) - 1, 8, 2); }
  }
  g.globalAlpha = 1;
}

export function addShake(n: number) { shake = Math.max(shake, n); }
export function burst(sx: number, sy: number, n: number, colors: string[]) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = 30 + Math.random() * 90;
    particles.push({ x: sx, y: sy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: 0.5 + Math.random() * 0.5, color: colors[i % colors.length] });
  }
}

export function proj(x: number, y: number, z: number) {
  const k = 0.8 + 0.2 * (z / COURT.width);
  return { x: W / 2 + (x - camX) * S * k, y: anchorY + (z - camZ) * S * Z_K - y * S * k, k };
}
export function hoopScreen(team: 0 | 1) {
  return proj(team === 0 ? COURT.length - COURT.hoopInset : COURT.hoopInset, COURT.rimY, COURT.hoopZ);
}

function makeCrowd(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 1400; c.height = 100;
  const g = c.getContext("2d")!;
  g.fillStyle = "#1a1530"; g.fillRect(0, 0, c.width, c.height);
  const shirts = ["#7bafd4", "#a9cbe4", "#ffffff", "#8a8fa0"]; // light blue, paler blue, white, grey;
  for (let row = 0; row < 12; row++) {
    for (let x = (row % 2) * 4; x < c.width; x += 8) {
      if (Math.random() < 0.12) continue;
      const y = 4 + row * 8;
      g.fillStyle = SKIN[Math.floor(Math.random() * SKIN.length)];
      g.fillRect(x + 1, y, 4, 4);
      g.fillStyle = shirts[Math.floor(Math.random() * shirts.length)];
      g.fillRect(x, y + 4, 6, 4);
    }
  }
  return c;
}

/** Fans' sign texts. Edit freely: short, all caps reads best. */
const SIGN_TEXTS: string[] = ["BRIO", "CHASEY", "NASHVILLE COWBOY", "I'LL HAVE THE SALMON"];
const SIGN_COLORS: [string, string][] = [["#ffffff", "#7bafd4"], ["#7bafd4", "#ffffff"], ["#7bafd4", "#ffffff"], ["#ffffff", "#7bafd4"]];
interface Sign { text: string; x: number; y: number; bg: string; fg: string; phase: number; rate: number }
let signs: Sign[] = makeSigns();

/** Fans' signs, laid out in crowd-bitmap pixels. Picked fresh every game. */
function makeSigns(): Sign[] {
  const out: Sign[] = [];
  const texts = SIGN_TEXTS;
  if (!texts.length) return out;
  const pool: string[] = [];
  for (let i = 0; i < 9; i++) {
    if (!pool.length) pool.push(...[...texts].sort(() => Math.random() - 0.5));
    const [bg, fg] = SIGN_COLORS[Math.floor(Math.random() * SIGN_COLORS.length)];
    out.push({
      text: pool.pop()!, x: 140 + i * 128 + Math.round((Math.random() - 0.5) * 50), y: 18 + Math.round(Math.random() * 46),
      bg, fg, phase: Math.random() * Math.PI * 2, rate: 3 + Math.random() * 2.5,
    });
  }
  return out;
}

function drawSigns(g: CanvasRenderingContext2D, off: number, top: number, t: number, cheer: number) {
  const amp = 1.5 + Math.min(1.5, cheer) * 2;
  for (const s of signs) {
    const w = s.text.length * 4 + 6, h = 10;
    const cx = Math.round(s.x - off), y = Math.round(top + s.y * 1.04 + Math.sin(t * s.rate + s.phase) * amp);
    if (cx + w / 2 < 0 || cx - w / 2 > W) continue;
    const x = cx - Math.floor(w / 2);
    g.fillStyle = "#3a2a1a"; g.fillRect(cx, y + h, 1, 6);
    g.fillStyle = "#0b0918"; g.fillRect(x - 1, y - 1, w + 2, h + 2);
    g.fillStyle = s.bg; g.fillRect(x, y, w, h);
    text(g, s.text, cx, y + 7, s.fg, 4, "center", false);
    g.fillStyle = SKIN[1]; g.fillRect(x + 1, y + h, 2, 2); g.fillRect(x + w - 3, y + h, 2, 2);
  }
}

// ---------- court ----------

function floorPoly(g: CanvasRenderingContext2D, pts: [number, number][]) {
  g.beginPath();
  pts.forEach(([x, z], i) => { const p = proj(x, 0, z); if (i) g.lineTo(p.x, p.y); else g.moveTo(p.x, p.y); });
}
function arcPts(cx: number, cz: number, r: number, a0: number, a1: number, n = 28): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n; out.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); }
  return out;
}

let showFour = true;
function drawCourt(g: CanvasRenderingContext2D, t: number, cheer: number) {
  g.fillStyle = "#0c0a18"; g.fillRect(0, 0, W, H);
  if (!crowd) crowd = makeCrowd();
  // the stands sit just behind the far apron and scroll with the camera
  const apron = Math.round(proj(0, 0, -3).y);
  const off = ((camX * S * 0.55) % 700) + 100;
  const bob = cheer > 0 ? Math.round(Math.abs(Math.sin(t * 20)) * 2) : 0;
  g.drawImage(crowd, off, 0, W, 100, 0, apron - 108 - bob, W, 104);
  drawSigns(g, off, apron - 108 - bob, t, cheer);
  g.fillStyle = "#120e22"; g.fillRect(0, apron - 8, W, 10);
  // ad boards
  g.fillStyle = "#7bafd4"; g.fillRect(0, apron - 6, W, 2);

  floorPoly(g, [[-40, -3], [134, -3], [134, 60], [-40, 60]]);
  g.fillStyle = "#8a5a33"; g.fill();
  floorPoly(g, [[0, 0], [94, 0], [94, 50], [0, 50]]);
  g.fillStyle = "#c98a4b"; g.fill();
  g.strokeStyle = "rgba(120,70,30,0.25)"; g.lineWidth = 1;
  for (let z = 2.5; z < 50; z += 2.5) {
    const a = proj(0, 0, z), b = proj(94, 0, z);
    g.beginPath(); g.moveTo(a.x, Math.round(a.y) + 0.5); g.lineTo(b.x, Math.round(b.y) + 0.5); g.stroke();
  }
  // paint, tinted by the team that defends that hoop
  floorPoly(g, [[0, 17], [19, 17], [19, 33], [0, 33]]); g.fillStyle = "rgba(123,175,212,0.6)"; g.fill();
  floorPoly(g, [[94, 17], [75, 17], [75, 33], [94, 33]]); g.fillStyle = "rgba(255,255,255,0.45)"; g.fill();
  floorPoly(g, arcPts(47, 25, 6, 0, Math.PI * 2)); g.fillStyle = "rgba(255,210,63,0.35)"; g.fill();

  g.strokeStyle = "#f5ecd9"; g.lineWidth = 1;
  const line = (pts: [number, number][], close = false) => { floorPoly(g, pts); if (close) g.closePath(); g.stroke(); };
  line([[0, 0], [94, 0], [94, 50], [0, 50]], true);
  // half-court line stops at the jump circle so it doesn't slice the center mark
  line([[47, 0], [47, 19.15]]);
  line([[47, 30.85], [47, 50]]);
  line(arcPts(47, 25, 6, 0, Math.PI * 2));
  for (const side of [0, 1]) {
    const bx = side ? 94 : 0, dir = side ? -1 : 1, hx = bx + dir * COURT.hoopInset;
    line([[bx, 17], [bx + dir * 19, 17], [bx + dir * 19, 33], [bx, 33]]);
    line(arcPts(bx + dir * 19, 25, 6, -Math.PI / 2, Math.PI / 2).map(([x, z]) => [bx + dir * 19 + (x - (bx + dir * 19)) * dir, z] as [number, number]));
    const a = Math.asin(COURT.cornerThreeZ / COURT.threeR);
    const arc = arcPts(hx, 25, COURT.threeR, -a, a, 40).map(([x, z]) => [hx + (x - hx) * dir, z] as [number, number]);
    line([[bx, 3], [arc[0][0], 3], ...arc, [arc[arc.length - 1][0], 47], [bx, 47]]);
    if (showFour) { // the 4-point arc runs straight out to the sidelines
      const a4 = Math.asin(COURT.hoopZ / COURT.fourR);
      g.strokeStyle = "#ffffff"; g.setLineDash([3, 4]);
      line(arcPts(hx, 25, COURT.fourR, -a4, a4, 48).map(([x, z]) => [hx + (x - hx) * dir, z] as [number, number]));
      g.setLineDash([]); g.strokeStyle = "#f5ecd9";
    }
  }
  drawCenterMark(g);
}

// The real NC file, cropped to the ink and projected onto the floor one row at a time.
const MARK_HALF_X = 4.65; // feet across; the mark stays inside the 6 ft center circle
let centerMark: HTMLCanvasElement | null = null;

function loadCenterMark() {
  const img = new Image();
  img.onload = () => {
    const scratch = document.createElement("canvas");
    scratch.width = img.width; scratch.height = img.height;
    const sg = scratch.getContext("2d")!;
    sg.drawImage(img, 0, 0);
    const data = sg.getImageData(0, 0, img.width, img.height).data;
    let minX = img.width, minY = img.height, maxX = 0, maxY = 0;
    for (let y = 0; y < img.height; y++) {
      for (let x = 0; x < img.width; x++) {
        if (data[(y * img.width + x) * 4 + 3] > 16) {
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }
    const w = maxX - minX + 1, h = maxY - minY + 1;
    const cropped = document.createElement("canvas");
    cropped.width = w; cropped.height = h;
    cropped.getContext("2d")!.drawImage(img, minX, minY, w, h, 0, 0, w, h);
    centerMark = cropped;
  };
  img.src = uncLogoUrl;
}
loadCenterMark();

function drawCenterMark(g: CanvasRenderingContext2D) {
  const img = centerMark;
  if (!img) return;
  const halfX = MARK_HALF_X;
  const halfZ = halfX * (img.height / img.width);
  const x0 = 47 - halfX, x1 = 47 + halfX;
  const z0 = 25 - halfZ, z1 = 25 + halfZ;
  const sy0 = Math.floor(proj(47, 0, z0).y);
  const sy1 = Math.ceil(proj(47, 0, z1).y);
  const smooth = g.imageSmoothingEnabled;
  g.imageSmoothingEnabled = true;
  for (let sy = sy0; sy < sy1; sy++) {
    const zA = camZ + (sy - anchorY) / (S * Z_K);
    const zB = camZ + ((sy + 1) - anchorY) / (S * Z_K);
    let zLo = Math.min(zA, zB), zHi = Math.max(zA, zB);
    if (zHi <= z0 || zLo >= z1) continue;
    zLo = Math.max(z0, zLo); zHi = Math.min(z1, zHi);
    const v0 = (zLo - z0) / (z1 - z0);
    const v1 = (zHi - z0) / (z1 - z0);
    const k = 0.8 + 0.2 * (((zLo + zHi) / 2) / COURT.width);
    const sx0 = W / 2 + (x0 - camX) * S * k;
    const sx1 = W / 2 + (x1 - camX) * S * k;
    g.drawImage(img, 0, v0 * img.height, img.width, Math.max(0.5, (v1 - v0) * img.height), sx0, sy, sx1 - sx0, 1);
  }
  g.imageSmoothingEnabled = smooth;
  g.strokeStyle = "#f5ecd9"; g.lineWidth = 1;
  floorPoly(g, arcPts(47, 25, 6, 0, Math.PI * 2));
  g.stroke();
}

/** A dunk bends the rim down, then it shudders back. */
function rimDip(t: number) {
  return t > 0.5 ? 0 : -0.45 * Math.exp(-t * 7) * Math.cos(t * 30);
}

function drawHoop(g: CanvasRenderingContext2D, side: 0 | 1, netT: number, shakeRim: number) {
  const dir = side === 0 ? 1 : -1;
  const bx = side === 0 ? 0 : 94;
  const poleX = bx - dir * 3.5, boardX = bx + dir * 4, rimX = bx + dir * COURT.hoopInset;
  const base = proj(poleX, 0, 25), top = proj(poleX, 12.5, 25);
  // stanchion
  g.fillStyle = "#2b2f3a"; g.fillRect(Math.round(base.x) - 11, Math.round(base.y) - 9, 22, 12);
  g.fillStyle = "#7bafd4"; g.fillRect(Math.round(base.x) - 11, Math.round(base.y) - 9, 22, 3);
  g.fillStyle = "#596173"; g.fillRect(Math.round(top.x) - 3, Math.round(top.y), 6, Math.round(base.y - top.y) - 8);
  const arm = proj(boardX, 11.5, 25);
  g.strokeStyle = "#596173"; g.lineWidth = 5;
  g.beginPath(); g.moveTo(top.x, top.y + 2); g.lineTo(arm.x, arm.y); g.stroke();
  // backboard, seen nearly edge-on
  const b1 = proj(boardX, 13.5, 22), b2 = proj(boardX, 13.5, 28), b3 = proj(boardX, 9.5, 28), b4 = proj(boardX, 9.5, 22);
  g.beginPath(); g.moveTo(b1.x, b1.y); g.lineTo(b2.x, b2.y); g.lineTo(b3.x, b3.y); g.lineTo(b4.x, b4.y); g.closePath();
  if (!boardBroken[side]) { g.fillStyle = "rgba(220,235,255,0.45)"; g.fill(); }
  g.strokeStyle = boardBroken[side] ? "#9aa3b5" : "#ffffff"; g.lineWidth = boardBroken[side] ? 2 : 3; g.stroke();
  g.lineWidth = 1;
  // net: on a make it snaps down as the ball goes through, then springs back and wobbles
  const stretch = netT < 0.07 ? netT / 0.07 : Math.exp(-(netT - 0.07) * 5) * Math.cos((netT - 0.07) * 24);
  const swing = Math.exp(-netT * 4) * Math.sin(netT * 18) * 0.35 * -dir; // net whips back toward the court
  const ring = (r: number, y: number, sx: number) => {
    const out: { x: number; y: number }[] = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      out.push(proj(rimX + Math.cos(a) * r + sx, y, 25 + Math.sin(a) * r));
    }
    return out;
  };
  const rimY = COURT.rimY + shakeRim;
  const rim = ring(0.94, rimY, 0);
  const mid = ring(0.74 - 0.14 * stretch, rimY - 1.0 - 0.7 * stretch, swing * 0.5);
  const low = ring(0.5 - 0.17 * stretch, rimY - 1.9 - 1.4 * stretch, swing);
  g.strokeStyle = "rgba(255,255,255,0.9)";
  const burn = netBurn[side];
  if (burn < 3) { // a fiery make burns the net away, then it grows back
    const grow = burn < 1.8 ? 0 : (burn - 1.8) / 1.2;
    if (burn < 0.5) { for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? "#ffd23f" : "#ff6a1a"; const q = rim[(i * 2) % 12]; g.fillRect(Math.round(q.x + Math.sin(burn * 40 + i) * 4) - 2, Math.round(q.y - burn * 50 - i * 2), 4, 4); } }
    g.globalAlpha = grow;
  }
  const mesh = (a: typeof rim, b: typeof rim) => {
    for (let i = 0; i < 12; i++) {
      const j = (i + 1) % 12;
      g.beginPath(); g.moveTo(a[i].x, a[i].y); g.lineTo(b[j].x, b[j].y); g.stroke();
      g.beginPath(); g.moveTo(a[j].x, a[j].y); g.lineTo(b[i].x, b[i].y); g.stroke();
    }
  };
  if (g.globalAlpha > 0) {
    mesh(rim, mid);
    mesh(mid, low);
    g.beginPath(); low.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.closePath(); g.stroke();
  }
  g.globalAlpha = 1;
  g.strokeStyle = "#ff6a1a"; g.lineWidth = 2;
  g.beginPath(); rim.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.closePath(); g.stroke();
  g.lineWidth = 1;
}

// ---------- players ----------

interface Actor {
  spr: PlayerSprites;
  face: number; // screen angle the sprite faces, kept while standing still
  dunkType: DunkType;
  special: boolean; // a Shatter Special is in progress
  wasDunk: boolean; postDunk: number; // hang on the rim after a dunk
  wasShot: boolean; relT: number; // follow-through after a jumper leaves the hand (-1 = none)
  wasAir: boolean; landT: number; // short crouch on touchdown (-1 = none)
  act: { kind: "pass" | "shove" | "steal"; t: number } | null; // pass, shove or steal playing out
  prevSwipe: number; lastPass: object | null;
  inDunk: boolean;
  ox: number; oy: number; top: number; // last drawn feet point and head top, for meters, labels and markers
}
let actors: Actor[] = [];

/** Head size on the court (Chad's pick, round 7). */
export const HEAD_SCALE = 2.5;
/** Big head at HEAD_SCALE. The HD face only draws a short crop with stubble, so other styles keep the classic head scaled up. */
function bigHead(h: HeadLook): HeadLook {
  return { ...h, scale: HEAD_SCALE, hd: (h.style ?? "short") === "short" };
}

/** Rocky (archetype DOG): upright cartoon dog from sprite round 8, wearing his team's kit. */
function dogLook(c: CustomPlayer, kit: TeamKit): Look {
  return {
    skin: "#7d5f45", jersey: kit.main, shorts: kit.shorts, trim: kit.trim, shoe: "#f4f4f8",
    kit: { number: JERSEY_NUMBERS[Math.max(0, PLAYERS.findIndex((p) => p.id === c.id)) % JERSEY_NUMBERS.length] }, // tank-top cut like everyone else
    build: bodyFor(c.height, c.build, c.bodyTweak),
    head: { style: "dog", hair: "#3a281d", scale: HEAD_SCALE, hd: true,
      dog: { dark: "#3a281d", tan: "#b98a5e", cream: "#e3d2b8", white: "#f1ece2", nose: "#1b1517" } },
    outfit: { paws: true, tail: true, fur: true, colors: { paw: "#e3d2b8", hem: kit.trim } },
  };
}

/** Same mapping as players/players.js lookFor(), drawn head only. */
export function lookForCustom(c: CustomPlayer, kit: TeamKit, big = true): Look {
  if (c.archetype === "dog") return dogLook(c, kit);
  const h = c.head;
  const number = JERSEY_NUMBERS[Math.max(0, PLAYERS.findIndex((p) => p.id === c.id)) % JERSEY_NUMBERS.length];
  if (h.face) {
    // round 9 drawn face: drawn at final pixel size by the sprite module, so no hd and no bigHead()
    return {
      skin: c.colors.skin, jersey: kit.main, shorts: kit.shorts, trim: kit.trim, shoe: kit.main, kit: { number },
      armbandL: c.gear?.armL || null, armbandR: c.gear?.armR || null,
      build: bodyFor(c.height, c.build, c.bodyTweak),
      head: { style: "short", hair: c.colors.hair, beardColor: c.colors.beard, scale: big ? HEAD_SCALE : 1, face: h.face, band: c.gear?.band || null, hat: c.gear?.hat || null },
    };
  }
  const look: Look = {
    skin: c.colors.skin, jersey: kit.main, shorts: kit.shorts, trim: kit.trim, shoe: kit.main, kit: { number },
    armbandL: c.gear?.armL || null, armbandR: c.gear?.armR || null,
    build: bodyFor(c.height, c.build, c.bodyTweak),
    head: { style: h.style ?? "short", hair: c.colors.hair, beard: !!h.beard, mustache: !!h.mustache, beardColor: c.colors.beard, glasses: h.glasses ?? null, band: c.gear?.band || h.band || null },
  };
  if (big) look.head = bigHead(look.head!);
  return look;
}

function lookFor(p: Player): Look {
  const team = TEAMS[p.team];
  const c = playerById(p.custom);
  if (c) return lookForCustom(c, team);
  const build = p.archetype === "power" ? "big" : p.archetype === "general" ? "guard" : "wing";
  return {
    skin: SKIN_PRESETS[p.look % SKIN_PRESETS.length], jersey: team.main, shorts: team.shorts, trim: team.trim,
    kit: { number: JERSEY_NUMBERS[p.look % JERSEY_NUMBERS.length] },
    shoe: team.main, build, head: bigHead(HEAD_PRESETS[(p.look * 3 + 1) % HEAD_PRESETS.length]),
  };
}

/** Builds every player's sprite set and bakes the common poses. Runs on the loading screen so play never hitches. */
export async function prepareSprites(st: GameState, onProgress?: (u: number) => void) {
  actors = st.players.map((p) => ({
    spr: new PlayerSprites(lookFor(p), { scale: SPR_SCALE }), face: p.facing > 0 ? 0 : Math.PI, dunkType: "windmill" as DunkType, special: false,
    wasDunk: false, postDunk: 0, wasShot: false, relT: -1, wasAir: false, landT: -1, act: null, prevSwipe: 0, lastPass: null, inDunk: false, ox: 0, oy: 0, top: 0,
  }));
  const n = actors.length;
  // the loading screen bakes what every possession uses; nothing else is running, so take most of each frame
  const first: Anim[] = ["idle", "run", "turbo", "shoot"];
  for (let i = 0; i < n; i++) await actors[i].spr.prebake(first, 14, (u) => onProgress?.((i + u) / n));
  // the rest fills in during play, a little each frame (anything needed sooner bakes on first use, about 1 ms)
  // dunks and the no-ball variants bake on first use (about 0.4 ms each); prebaking all of them was ~20,000 canvases and 220 MB
  const rest: Anim[] = ["block", "jump", "pass", "steal", "shove", "hang", "land", "soar", "hangswing"];
  shatter = null; boardBroken[0] = boardBroken[1] = false; cine = CINE_OFF; cineId = -1;
  signs = makeSigns();
  void (async () => { for (const a of actors) await a.spr.prebake(rest, 1.5, undefined, false); })();
}

/** Turns sim state into a sprite pose. Every pose follows the sim on the same frame: nothing waits on an animation. */
function poseFor(st: GameState, p: Player, a: Actor, dt: number): { anim: Anim; t: number; ball: boolean; lunge?: number } {
  const holding = st.ball.state === "held" && st.ball.holder === p.id;
  const speed = Math.hypot(p.vx, p.vz);
  const moving = speed > 1.5;
  const toHoop = () => {
    const hx = p.team === 0 ? COURT.length - COURT.hoopInset : COURT.hoopInset;
    return facingFromVelocity(hx - p.x, (COURT.hoopZ - p.z) * 0.6);
  };
  if (!p.airborne && moving) a.face = facingFromVelocity(p.vx, p.vz);

  // a scripted special (Mario, Backboard) tells both players exactly what to do
  const sq = st.seq;
  if (sq && (p.id === sq.actor || p.id === sq.opp)) {
    const f = sq.plan.frame(sq.t), me = p.id === sq.actor ? f.actor : f.opp;
    a.face = facingFromVelocity(me.fx, me.fz * 0.6);
    a.act = null; a.relT = -1; a.landT = -1; a.wasShot = false;
    if (p.id === sq.actor) { a.wasDunk = true; a.postDunk = 0; a.inDunk = false; }
    return { anim: me.anim as Anim, t: me.t, ball: me.ball };
  }
  if (p.dunk) {
    const dk = p.dunk;
    if (!a.wasDunk) {
      // every dunk in a level is equally likely; a player never repeats the dunk they just did, so there is always variety
      const pool: DunkType[] = dk.tier === 1 ? ["layup"] : dk.tier === 2 ? ["reverse", "twohand", "windmill", "cradle"] : ["spin", "tomahawk", "kneeup", "betweenlegs", "glide", "flip"];
      const fresh = pool.length > 1 ? pool.filter((d) => d !== a.dunkType) : pool;
      a.dunkType = dk.special ? "special" : fresh[Math.floor(Math.random() * fresh.length)];
      a.special = dk.special;
      a.wasDunk = true;
      a.face = facingFromVelocity(dk.ex - dk.sx, (dk.ez - dk.sz) * 0.6);
    }
    a.postDunk = 0; a.inDunk = true;
    if (dk.special) { const f = specialFlight(dk.t, dk.T); return { anim: f.anim, t: f.t, ball: holding }; }
    return { anim: `dunk:${a.dunkType}`, t: dk.t / dk.T, ball: holding };
  }
  if (a.inDunk) {
    a.inDunk = false;
    if (a.special && st.ball.state === "net") {
      const side: 0 | 1 = p.team === 0 ? 1 : 0;
      shatter = { side, t: 0, corners: boardCorners(side), floorY: proj(side === 0 ? 4 : 90, 0, 25).y, seed: (Math.random() * 1e6) | 0 };
      boardBroken[side] = true;
      onShatter?.(p.team, p.id);
    }
  }
  if (a.wasDunk) {
    if (p.hangT > 0) return { anim: "hangswing", t: 1 - p.hangT / HANG_SWING_SECONDS, ball: false }; // Shatter only
    if (p.airborne) { a.postDunk += dt; return { anim: "hang", t: a.special ? 1 : Math.min(1, a.postDunk / 0.35), ball: false }; }
    a.wasDunk = false; a.special = false; a.wasAir = true;
  }

  // touchdown: a short crouch, cancelled the moment the stick moves
  if (a.wasAir && !p.airborne) a.landT = 0;
  a.wasAir = p.airborne;
  if (p.knockdown > 0) return { anim: "land", t: 0.3, ball: false };

  // jump shot: the gather pose shows on the press frame, holds at the set point while the meter fills
  if (p.hasShotInAir) {
    a.wasShot = true; a.relT = -1; a.landT = -1; a.face = toHoop();
    return { anim: "shoot", t: Math.min(SHOT_KEYS.set, shotPhaseFromPress(p.jumpT)), ball: holding };
  }
  if (a.wasShot) { a.wasShot = false; a.relT = 0; }
  if (a.relT >= 0) {
    a.relT += dt;
    if (!p.airborne && moving) a.relT = -1;
    else {
      const u = SHOT_KEYS.release - 0.04 + a.relT * 1.1;
      const ph = p.airborne ? Math.min(SHOT_KEYS.land - 0.02, u) : Math.max(SHOT_KEYS.land, u);
      if (ph < SHOT_KEYS.done) { a.landT = -1; return { anim: "shoot", t: ph, ball: false }; }
      a.relT = -1;
    }
  }
  // pass, shove and steal start on the frame the sim acts on the press. The sim throws the pass at once,
  // so the pose starts at the moment the ball leaves the hands; steals start just before the swipe connects.
  const f = st.ball.flight;
  if (f && f.kind === "pass" && f.by === p.id && f !== a.lastPass) {
    a.lastPass = f; a.act = { kind: "pass", t: ACTION_KEYS.pass.release * ACTION_SECONDS.pass };
    a.face = facingFromVelocity(f.to.x - f.from.x, f.to.z - f.from.z);
  }
  if (p.swipeT > a.prevSwipe) {
    const kind = p.swipeKind;
    a.act = { kind, t: kind === "steal" ? 0.15 * ACTION_SECONDS.steal : 0 };
    const opp = st.players.filter((o) => o.team !== p.team).sort((m, n) => Math.hypot(m.x - p.x, m.z - p.z) - Math.hypot(n.x - p.x, n.z - p.z))[0];
    if (kind === "shove") a.face = facingFromVelocity(p.facing, 0); // a shove goes where the player is facing
    else if (opp && Math.hypot(opp.x - p.x, opp.z - p.z) < 8) a.face = facingFromVelocity(opp.x - p.x, opp.z - p.z);
  }
  a.prevSwipe = p.swipeT;
  if (a.act) {
    a.act.t += dt;
    const u = a.act.t / ACTION_SECONDS[a.act.kind];
    if (u >= 1) a.act = null;
    else {
      // the shove lunges the body about 1 ft forward, peaking at contact, then settles back
      const c = ACTION_KEYS.shove.contact;
      const lunge = a.act.kind === "shove" ? (u < c ? u / c : Math.max(0, 1 - (u - c) / 0.5)) : 0;
      return { anim: a.act.kind, t: u, ball: holding, lunge };
    }
  }

  // in the air without a shot: a block when the other team has the ball, otherwise a rebound jump
  if (p.airborne) {
    const b = st.ball;
    const theirs = (b.state === "held" && st.players[b.holder].team !== p.team) || (b.state === "flight" && st.players[b.flight!.by].team !== p.team);
    return { anim: theirs ? "block" : "jump", t: Math.min(1, p.jumpT / JUMP_SECONDS), ball: holding };
  }
  if (a.landT >= 0) {
    a.landT += dt;
    if (moving || a.landT > 0.25) a.landT = -1;
    else return { anim: "land", t: a.landT / 0.3, ball: holding };
  }
  if (moving) return { anim: p.input.turbo && p.turbo > 0 ? "turbo" : "run", t: p.animT, ball: holding };
  if (holding) return { anim: "idle", t: p.animT, ball: true };
  return { anim: "land", t: 1, ball: false }; // standing ready, hands free
}

function drawPlayer(g: CanvasRenderingContext2D, st: GameState, p: Player, t: number, dt: number, label: string | null, labelColor: string) {
  const a = actors[p.id];
  const s = proj(p.x, p.y, p.z), f = proj(p.x, 0, p.z);
  const ox = Math.round(s.x), oy = Math.round(s.y);
  // shadow
  const sw = Math.max(7, 17 - p.y * 0.9);
  g.fillStyle = "rgba(40,20,5,0.35)";
  g.beginPath(); g.ellipse(Math.round(f.x), Math.round(f.y), sw, 4, 0, 0, Math.PI * 2); g.fill();
  if (!a) return;

  const pose = poseFor(st, p, a, dt);
  const sqf = st.seq && p.id === st.seq.opp ? st.seq.plan.frame(st.seq.t).opp : null;
  let top: number;
  if (sqf && sqf.squash !== 1) {
    // stomped flat (and bouncing back): the sprite is squeezed down about its feet and bulges a little wider
    const fr = a.spr.frame(pose.anim, a.face, pose.t, { ball: pose.ball });
    const sy = sqf.squash, sx = 1 + (1 - sy) * 0.35, w = Math.round(fr.canvas.width * sx), h = Math.round(fr.canvas.height * sy);
    g.drawImage(fr.canvas, Math.round(ox - fr.ax * sx), Math.round(oy - fr.ay * sy), w, h);
    top = oy - fr.ay * sy;
  } else if (p.knockdown > 0) {
    // flat on the floor
    const fr = a.spr.frame(pose.anim, a.face, pose.t, { ball: false });
    g.save(); g.translate(ox, oy); g.rotate(p.facing > 0 ? -Math.PI / 2 : Math.PI / 2);
    g.drawImage(fr.canvas, -fr.ax, -fr.ay); g.restore();
    top = oy - 24;
  } else {
    if (p.onFire || (p.dunk && a.special)) {
      for (let i = 0; i < 10; i++) {
        const fx = Math.sin(t * 13 + i * 2.1) * 14, fy = ((t * 90 + i * 9) % 70);
        g.fillStyle = i % 2 ? "#ffd23f" : "#ff6a1a";
        g.fillRect(ox + Math.round(fx) - 2, oy - Math.round(fy) - 4, 5, 5);
      }
    }
    let dx = 0, dy = 0;
    if (pose.lunge) { dx = Math.cos(a.face) * pose.lunge * S; dy = Math.sin(a.face) * pose.lunge * S * Z_K; }
    const fr = a.spr.draw(g, pose.anim, a.face, pose.t, ox + dx, oy + dy, { ball: pose.ball });
    top = oy - fr.ay;
  }
  a.ox = ox; a.oy = oy; a.top = top;

  if (label) {
    g.font = `8px ${FONT}`; g.textAlign = "center";
    const ly = Math.max(26, top - 6);
    g.fillStyle = "#000"; g.fillText(label, ox + 1, ly + 1);
    g.fillStyle = labelColor; g.fillText(label, ox, ly);
    g.fillRect(ox - 2, ly + 2, 4, 2); g.fillRect(ox - 1, ly + 4, 2, 1);
  }
}


/** Small name tag under every player's feet. Humans use their seat color, CPUs their team ink. */
function drawFootNames(g: CanvasRenderingContext2D, st: GameState, labels: Label[]) {
  g.font = `7px ${FONT}`; g.textAlign = "center"; g.textBaseline = "alphabetic";
  for (const p of st.players) {
    const a = actors[p.id];
    if (!a) continue;
    const f = proj(p.x, 0, p.z); // floor point, stays on the floor during jumps
    const x = Math.round(f.x), y = Math.round(f.y) + 14;
    if (x < -20 || x > W + 20 || y > H - 2) continue;
    const lab = labels[p.id];
    const full = (playerById(p.custom)?.name ?? p.name).toUpperCase();
    const name = full.length > 10 ? full.slice(0, 10) : full;
    g.lineJoin = "round"; g.lineWidth = 3; g.strokeStyle = "rgba(0,0,0,0.85)";
    g.strokeText(name, x, y);
    g.fillStyle = lab ? lab.color : TEAMS[p.team].main; g.fillText(name, x, y);
    // full special meter and the ball in hand: READY flashes under the name
    if (st.settings.specials !== false && specialReady(p) && st.ball.state === "held" && st.ball.holder === p.id && y + 9 < H - 2) {
      const on = (performance.now() / 120) % 2 < 1;
      g.strokeText("READY", x, y + 9);
      g.fillStyle = on ? "#ffffff" : "#ffd23f"; g.fillText("READY", x, y + 9);
    }
  }
}

/** A human who is off screen gets an arrow on the nearest edge so nobody loses their player. */
function drawOffscreen(g: CanvasRenderingContext2D, p: Player, label: { text: string; color: string }) {
  const a = actors[p.id];
  if (!a) return;
  const mid = (a.oy + a.top) / 2;
  const left = a.ox < 0, right = a.ox > W, up = a.oy < 30, down = a.top > H - 22;
  if (!left && !right && !up && !down) return;
  const x = Math.min(W - 10, Math.max(10, a.ox)), y = Math.min(H - 32, Math.max(26, mid));
  g.fillStyle = label.color;
  g.beginPath();
  if (left) { g.moveTo(2, y); g.lineTo(9, y - 5); g.lineTo(9, y + 5); }
  else if (right) { g.moveTo(W - 2, y); g.lineTo(W - 9, y - 5); g.lineTo(W - 9, y + 5); }
  else if (up) { g.moveTo(x, 18); g.lineTo(x - 5, 25); g.lineTo(x + 5, 25); }
  else { g.moveTo(x, H - 24); g.lineTo(x - 5, H - 31); g.lineTo(x + 5, H - 31); }
  g.fill();
  const tx = left ? 12 : right ? W - 12 : x, ty = up ? 34 : down ? H - 34 : y + 3;
  text(g, label.text, tx, ty, label.color, 8, left ? "left" : right ? "right" : "center");
}

/** Half-circle meter beside the head. Fills bottom to top while shoot is held; the top band is green. */
function drawShotMeter(g: CanvasRenderingContext2D, p: Player, ox: number, headY: number, t: number, always = false) {
  const live = p.hasShotInAir;
  const done = p.lastShot;
  if (!live && !done && !always) return;
  // dev mode: with no shot to show, keep the arc open on the live green window so it can be watched as you move
  const idle = !live && !done;
  const fill = live ? p.meter : done ? done.fill : 0;
  const lo = live || idle ? greenWindow(p).lo : done!.lo;
  const side = -p.facing; // sit behind the head so the ball stays clear
  const r = 17;
  // keep the arc and its label on screen: below the scoreboard and inside the side edges
  const cx = Math.min(W - r - 18, Math.max(r + 18, ox + side * 30));
  const cy = Math.max(15 + r + 14, Math.min(H - 22 - r - 12, headY + 12));
  const ang = (u: number) => Math.PI / 2 + (side < 0 ? 1 : -1) * Math.PI * u; // u=0 bottom, u=1 top, bulging outward
  const seg = (a: number, b: number, color: string, w: number) => {
    if (b <= a) return;
    g.strokeStyle = color; g.lineWidth = w;
    g.beginPath();
    g.arc(cx, cy, r, ang(a), ang(b), side > 0);
    g.stroke();
  };
  seg(0, 1, "#000000", 9);
  seg(0, lo, "#3a3550", 6);
  seg(lo, 1, "#2fbf5c", 6);
  const late = fill > 1;
  const f = Math.min(1, fill);
  const inGreen = f >= lo;
  seg(0, Math.min(f, lo), late ? "#e2452b" : "#ffd23f", 6);
  if (inGreen) seg(lo, f, late ? "#e2452b" : "#5dff8a", 6);
  // marker at the current fill
  const a = ang(f);
  g.fillStyle = "#ffffff";
  g.fillRect(Math.round(cx + Math.cos(a) * r) - 2, Math.round(cy + Math.sin(a) * r) - 2, 5, 5);
  g.lineWidth = 1;
  if (always) { // practice only: size of the green zone as a share of the meter
    const pct = `${Math.round(100 * (1 - lo))}%`;
    g.font = `8px ${FONT}`; g.textAlign = "center";
    g.fillStyle = "#000"; g.fillText(pct, cx + 1, cy + r + 13);
    g.fillStyle = "#5dff8a"; g.fillText(pct, cx, cy + r + 12);
  }
  if (done && !live) {
    const word = done.green ? "GREEN!" : done.fill < done.lo ? "EARLY" : "LATE";
    const color = done.green ? ((t * 10) % 2 < 1 ? "#5dff8a" : "#ffffff") : "#ff9a3c";
    g.font = `8px ${FONT}`; g.textAlign = "center";
    g.fillStyle = "#000"; g.fillText(word, cx + 1, cy - r - 3);
    g.fillStyle = color; g.fillText(word, cx, cy - r - 4);
  }
}

let BALL_R = BALL_RADIUS * SPR_SCALE; // same size as the ball in players' hands
let ballArt: HTMLCanvasElement | null = null;

export function getPlayerScale() { return PLAYER_SCALE; }
/** Dev-mode live resize: players, their ball, and the loose ball all follow. */
export function setPlayerScale(v: number) {
  PLAYER_SCALE = v; SPR_SCALE = ZOOM * v; BALL_R = BALL_RADIUS * SPR_SCALE; ballArt = null;
  for (const a of actors) a.spr.setScale(SPR_SCALE);
}

/** Pixel ball baked once: shaded orange disc, dark outline, one seam each way. */
function makeBall(): HTMLCanvasElement {
  const r = BALL_R, n = Math.ceil(r * 2) + 1, c = document.createElement("canvas");
  c.width = c.height = n;
  const g = c.getContext("2d")!;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = x + 0.5 - n / 2, dy = y + 0.5 - n / 2, d = Math.hypot(dx, dy);
    if (d > r) continue;
    let col = d > r - 1.2 ? "#3a1a08" : dx + dy < -r * 0.6 ? "#ffb067" : dx + dy > r * 0.7 ? "#c95e14" : "#f07a1e";
    if (d <= r - 1.2 && (Math.abs(dx + 1) < 0.6 || Math.abs(dy) < 0.6)) col = "#7a3410";
    g.fillStyle = col; g.fillRect(x, y, 1, 1);
  }
  return c;
}

function drawBallFire(g: CanvasRenderingContext2D, st: GameState, t: number) {
  const b = st.ball;
  const by = b.state === "held" ? b.holder : b.state === "flight" && b.flight?.kind === "shot" ? b.flight.by : -1;
  if (by < 0 || !st.players[by]?.onFire) return;
  const s = proj(b.x, b.y, b.z);
  for (let i = 0; i < 9; i++) {
    const fx = Math.sin(t * 17 + i * 2.3) * BALL_R * 0.9, fy = ((t * 70 + i * 7) % 22);
    g.fillStyle = i % 3 === 0 ? "#ffd23f" : "#ff6a1a";
    g.fillRect(Math.round(s.x + fx) - 2, Math.round(s.y - BALL_R * 0.4 - fy) - 2, 4, 4);
  }
}

function drawBall(g: CanvasRenderingContext2D, st: GameState) {
  const b = st.ball;
  const f = proj(b.x, 0, b.z), s = proj(b.x, b.y, b.z);
  g.fillStyle = "rgba(40,20,5,0.35)";
  g.beginPath(); g.ellipse(Math.round(f.x), Math.round(f.y), Math.max(4, BALL_R + 1 - b.y * 0.2), 2.5, 0, 0, Math.PI * 2); g.fill();
  if (!ballArt) ballArt = makeBall();
  g.drawImage(ballArt, Math.round(s.x - ballArt.width / 2), Math.round(s.y - ballArt.height / 2));
}

// ---------- HUD ----------

export function text(g: CanvasRenderingContext2D, s: string, x: number, y: number, color: string, size = 8, align: CanvasTextAlign = "left", shadow = true) {
  g.font = `${size}px ${FONT}`; g.textAlign = align; g.textBaseline = "alphabetic";
  if (shadow) { g.fillStyle = "#000"; g.fillText(s, x + 1, y + 1); }
  g.fillStyle = color; g.fillText(s, x, y);
}

function clockStr(sec: number) {
  if (sec < 10) return sec.toFixed(1);
  const s = Math.ceil(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function drawHud(g: CanvasRenderingContext2D, st: GameState, labels: Label[], t: number) {
  // compact scorebug, top centre: HOJO score | quarter + clock | score EHAUS, each score beside the clock
  const by = 4, bh = 24, sw = 140, cw = 52, bx = Math.round((W - sw * 2 - cw) / 2);
  for (const i of [0, 1]) {
    const tm = TEAMS[i], shadow = tm.ink === "#ffffff", x = i ? bx + sw + cw : bx;
    g.fillStyle = tm.main; g.fillRect(x, by, sw, bh);
    text(g, tm.name, i ? x + sw - 6 : x + 6, by + 18, tm.ink, 16, i ? "right" : "left", shadow);
    text(g, String(st.score[i]), i ? x + 6 : x + sw - 6, by + 18, tm.ink, 16, i ? "left" : "right", shadow);
  }
  const cx = bx + sw + cw / 2;
  g.fillStyle = "#0b0918"; g.fillRect(bx + sw, by, cw, bh);
  // navy outline like the logo's
  g.strokeStyle = "#13294b"; g.lineWidth = 2; g.strokeRect(bx - 1, by - 1, sw * 2 + cw + 2, bh + 2);
  const q = st.quarter > st.settings.quarters ? "OT" + (st.quarter - st.settings.quarters > 1 ? st.quarter - st.settings.quarters : "") : "Q" + st.quarter;
  if (st.settings.dev) { text(g, "DEV", cx, by + 15, "#4ef0c8", 8, "center"); }
  else {
    const urgent = st.clockRunning && st.clock > 0 && st.clock <= 5;
    text(g, q, cx, by + 10, "#ffffff", 8, "center");
    text(g, clockStr(st.clock), cx, by + 21, urgent && (t * 4) % 2 < 1 ? "#e2452b" : "#7BAFD4", 8, "center");
  }
  // shot clock only shows when it is about to run out: big and flashing in the middle of the screen
  const sc = Math.max(0, Math.ceil(st.shotClock));
  if (!st.settings.dev && st.clockRunning && sc > 0 && sc <= 5) {
    text(g, String(sc), W / 2, H / 2 - 30, (t * 4) % 2 < 1 ? "#e2452b" : "#ffffff", 32, "center");
  }

  // special dunk name under the score bar, flashing Carolina blue / white for the whole dunk
  const sp = st.seq ? SPECIAL_NAMES[st.seq.kind] : st.players.some((p) => p.dunk?.special) ? SPECIAL_NAMES.shatter : null;
  if (sp) text(g, sp.toUpperCase(), W / 2, 72, (t * 8) % 2 < 1 ? "#7BAFD4" : "#ffffff", 12, "center");

  // player cards
  const top = H - 22;
  g.fillStyle = "#0b0918"; g.fillRect(0, top, W, 22);
  st.players.forEach((p, i) => {
    const x = i * 120;
    g.fillStyle = TEAMS[p.team].dark; g.fillRect(x + 1, top + 1, 118, 20);
    text(g, p.custom ? (playerById(p.custom)?.name ?? "").toUpperCase().slice(0, 13) : p.name.toUpperCase().slice(0, 13), x + 5, top + 10, p.onFire ? ((t * 6) % 2 < 1 ? "#ffd23f" : "#ff6a1a") : "#fff", 8);
    text(g, String(p.stats.pts), x + 114, top + 10, TEAMS[p.team].trim, 8, "right");
    g.fillStyle = "#000"; g.fillRect(x + 5, top + 14, 108, 4);
    g.fillStyle = p.onFire ? "#ff6a1a" : p.turbo < 20 ? "#e2452b" : "#4ef0c8";
    g.fillRect(x + 5, top + 14, Math.round((108 * p.turbo) / 100), 4);
    // special meter: thin bar under turbo; flashes white/gold when full
    const full = p.specMeter >= 1, flash = (t * 8) % 2 < 1;
    if (st.settings.specials !== false) {
    g.fillStyle = "#000"; g.fillRect(x + 5, top + 18, 108, 2);
    g.fillStyle = full ? (flash ? "#ffffff" : "#ffd23f") : "#ff7ad9";
    g.fillRect(x + 5, top + 18, Math.round(108 * Math.min(1, p.specMeter)), 2);
    }
  });
}

export interface Shout { text: string; color: string; t: number; flash?: boolean }

// ---------- frame ----------

/** Draws one frame. The game layer is 480x270 art pixels; the caller has already scaled the canvas 2x. */
export type Label = { text: string; color: string } | null;
export function renderGame(g: CanvasRenderingContext2D, st: GameState, labels: Label[], shout: Shout | null, t: number, dt: number, netT: [number, number], cheer: number, rimT: [number, number] = [9, 9]) {
  const b = st.ball;
  // follow the ball (or whoever holds it), a little ahead of the play in x
  // lead by the ball's own speed, so fast flights (a full-court special) don't leave the camera behind
  const bvx = dt > 0 ? (b.x - lastBallX) / dt : 0;
  lastBallX = b.x;
  const lead = Math.max(-12, Math.min(12, b.state === "held" && !st.players[b.holder].dunk ? st.players[b.holder].vx * 0.35 : bvx * 0.25));
  let tx = Math.max(CAM_X[0], Math.min(CAM_X[1], b.x + lead));
  // vertical follow is softened, and near either hoop it never scrolls so far down that the rim leaves the screen
  const nearHoop = Math.min(Math.abs(b.x - COURT.hoopInset), Math.abs(b.x - (COURT.length - COURT.hoopInset))) < 20;
  // when the ball goes up (dunks, jumpers, rebounds) the floor slides down so the rim and the flyer stay in view
  let ay = ANCHOR_Y + Math.max(0, Math.min(8, b.y - 3)) * S * 0.75;
  let tz = Math.min(nearHoop ? 21 : CAM_Z[1], 22 + (b.z - 25) * 0.6);
  tz = Math.max(CAM_Z[0], tz, b.z - (238 - ay) / (S * Z_K)); // whoever has the ball keeps their feet on screen
  const sf = st.seq ? st.seq.plan.frame(st.seq.t) : null;
  if (sf && st.seq) { // a scripted special: follow the dunker (never the victim); the ball can be off the top of the screen
    const ap = st.players[st.seq.actor];
    tx = Math.max(CAM_X[0], Math.min(CAM_X[1], ap.x));
    ay = ANCHOR_Y + Math.max(0, Math.min(8, ap.y - 3)) * S * 0.75;
    tz = Math.max(CAM_Z[0], Math.min(nearHoop ? 21 : CAM_Z[1], 22 + (ap.z - 25) * 0.6));
  }
  camX += (tx - camX) * Math.min(1, dt * 4);
  camZ += (tz - camZ) * Math.min(1, dt * 3);
  anchorY += (ay - anchorY) * Math.min(1, dt * 5);

  g.save();
  if (shake > 0) { g.translate(Math.round((Math.random() - 0.5) * shake), Math.round((Math.random() - 0.5) * shake)); shake = Math.max(0, shake - dt * 30); }
  if (shatter) {
    shatter.t += dt;
    if (shatter.t < 0.4) g.translate(Math.round((Math.random() * 2 - 1) * 3), Math.round((Math.random() * 2 - 1) * 3));
    // the board is put back once the shards are gone and play has been reset (or after 4 s in dev mode)
    if (shatter.t > 2 && (st.phase === "inbound" || (st.settings.dev && shatter.t > 4))) { boardBroken[shatter.side] = false; shatter = null; }
  }
  showFour = st.settings.fours !== false;
  drawCourt(g, t, cheer);

  type Item = { z: number; draw: () => void };
  const items: Item[] = [];
  items.push({ z: 24.9, draw: () => drawHoop(g, 0, netT[1], rimDip(rimT[1])) });
  items.push({ z: 24.9, draw: () => drawHoop(g, 1, netT[0], rimDip(rimT[0])) });
  items.push({ z: COURT.hoopZ, draw: () => drawSparks(g, dt) });
  items.push({ z: b.z + 0.3, draw: () => drawBallFire(g, st, t) });
  netBurn[0] += dt; netBurn[1] += dt;
  for (const p of st.players) items.push({ z: p.z, draw: () => drawPlayer(g, st, p, t, dt, labels[p.id]?.text ?? null, labels[p.id]?.color ?? "#fff") });
  // a held ball is part of the holder's sprite
  if (b.state !== "held" || !actors[b.holder]) items.push({ z: b.z + (Math.abs(b.z - 25) < 2 ? 0.2 : 0), draw: () => drawBall(g, st) });
  items.sort((a, c) => a.z - c.z);
  for (const it of items) it.draw();
  drawFootNames(g, st, labels);
  if (shatter && shatter.t < 2) drawShatter(g, shatter.corners, shatter.t, { floorY: shatter.floorY, scale: ZOOM, seed: shatter.seed });

  for (let i = particles.length - 1; i >= 0; i--) {
    const q = particles[i];
    q.life -= dt; q.vy += 200 * dt; q.x += q.vx * dt; q.y += q.vy * dt;
    if (q.life <= 0) { particles.splice(i, 1); continue; }
    g.fillStyle = q.color; g.fillRect(Math.round(q.x), Math.round(q.y), 2, 2);
  }
  g.restore();

  if (cine.active && cine.seq && st.seq) {
    // two spotlights: the player and the victim
    const A = actors[st.seq.actor];
    if (A) {
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
      const tx = (x: number) => 2 * x, ty = (y: number) => 2 * y;
      const spot = (a: Actor, pl: Player) => { const fl = proj(pl.x, 0, pl.z); return { cx: tx(a.ox), cy: ty((a.oy + a.top) / 2), r: 52 * cine.zoom, fx: tx(fl.x), fy: ty(fl.y) }; };
      const lit = [spot(A, st.players[st.seq.actor])];
      cineLightsMulti(g, cine.dark, lit);
      g.restore();
    }
  } else if (cine.active && actors[cineId]) {
    // works on the finished 960x540 frame, so drop the 2x art transform while zooming and lighting
    const p = st.players[cineId], a = actors[cineId];
    const bx = a.ox, by = (a.oy + a.top) / 2, fl = proj(p.x, 0, p.z);
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
    const tx = (x: number) => 2 * x, ty = (y: number) => 2 * y;
    cineLights(g, cine.dark, tx(bx), ty(by), 60 * cine.zoom, tx(fl.x), ty(fl.y));
    g.restore();
  }

  drawHud(g, st, labels, t);

  if (shout?.flash && shout.t > 1.2) {
    g.fillStyle = `rgba(255,255,255,${(shout.t - 1.2) / 0.4 * 0.85})`;
    g.fillRect(0, 0, W, H);
  }
  if (shout && shout.t > 0) {
    // sits right under the scorebug on a plate; alternates white-on-blue and blue-on-white per shout
    if (shout !== lastShout) { lastShout = shout; shoutFlip = !shoutFlip; }
    const pop = 1 + Math.max(0, shout.t - 1.1) * 3, BLUE = "#7bafd4";
    g.font = `16px ${FONT}`;
    const bw = Math.ceil(g.measureText(shout.text).width) + 20, bh = 26, cy = 30 + bh / 2;
    g.save();
    g.translate(W / 2, cy);
    g.scale(pop, pop);
    g.fillStyle = shoutFlip ? BLUE : "#ffffff"; g.fillRect(-bw / 2, -bh / 2, bw, bh);
    g.strokeStyle = shoutFlip ? "#ffffff" : BLUE; g.lineWidth = 2; g.strokeRect(-bw / 2 + 1, -bh / 2 + 1, bw - 2, bh - 2);
    text(g, shout.text, 0, 6, shoutFlip ? "#ffffff" : BLUE, 16, "center", false);
    g.restore();
  }
}

let lastShout: Shout | null = null, shoutFlip = false;

/** Shot meters go on top of everything (scoreboard, dev panel) so they are never hidden. */
export function drawMeters(g: CanvasRenderingContext2D, st: GameState, labels: Label[], t: number) {
  for (const p of st.players) {
    const lab = labels[p.id];
    if (!lab) continue;
    const a = actors[p.id];
    if (a) { drawShotMeter(g, p, a.ox, a.top, t, st.settings.dev); drawOffscreen(g, p, lab); }
  }
}

/** Over a human inbounder: tell them which button puts the ball in play. */
export function drawInboundPrompt(g: CanvasRenderingContext2D, st: GameState, prompt: string | null, t: number) {
  if (st.phase !== "inbound" || !prompt) return;
  const p = st.players[st.inbounder];
  const a = actors[p.id];
  const s = proj(p.x, p.y, p.z);
  const x = Math.min(W - 70, Math.max(70, Math.round(s.x))), y = Math.min(H - 30, Math.max(30, (a ? a.top : Math.round(s.y) - 80) - 16));
  text(g, prompt, x, y, (t * 4) % 2 < 1.2 ? "#ffd23f" : "#ffffff", 8, "center");
}

/** Where a player was last drawn: feet and head top, in 480x270 art pixels. */
export function playerScreen(id: number) {
  const a = actors[id];
  return a ? { x: a.ox, y: a.oy, top: a.top } : null;
}

export function screenOf(x: number, y: number, z: number) { return proj(x, y, z); }
