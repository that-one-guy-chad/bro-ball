// Player picker (used by Edit Player and Practice) and the Edit Player screen: the player on the left,
// an Appearance tab and a Stats tab on the right. Every change is saved to the league straight away.

import { ARCHETYPES, FIVE_NOTE, RATING_BUDGET, RATING_INFO, RATING_LABELS, RATING_MAX, type Ratings } from "../sim/archetypes";
import { sfx } from "./audio";
import { keyEdge, type DeviceId } from "./input";
import { currentEdit, currentLeague, saveEdit } from "./league";
import { FONT, TEAMS, lookForCustom, text } from "./render";
import { PLAYERS, isEditable, playerById, type CustomPlayer, type PlayerEdit } from "./roster/index";
import { type Gear } from "./roster/types";
import { backdrop, clearSpriteCaches, drawCardFor, drawHead } from "./select";
import { PlayerSprites, type HeadFace } from "./sprites/dunk-sprites.js";
import { addHot, clearHot, drawPips, menuEdges, ratingColor } from "./ui";

const COLS = 4;

// ---------- picker ----------

export type PickPurpose = "edit" | "practice";
let purpose: PickPurpose = "edit";
let cur = 0;
let denied = 0;

export function openPicker(p: PickPurpose) { purpose = p; cur = Math.min(cur, PLAYERS.length - 1); denied = 0; }

function choose(i: number, dev: DeviceId): { id: string; dev: DeviceId } | null {
  const c = PLAYERS[i];
  if (purpose === "edit" && !isEditable(c)) { denied = 1.5; sfx.rim(); return null; }
  sfx.pass();
  return { id: c.id, dev };
}
let pendingPick: { id: string; dev: DeviceId } | null = null;

/** Returns the picked player, "back", or null while still choosing. */
export function updatePicker(dt: number): { id: string; dev: DeviceId } | "back" | null {
  denied = Math.max(0, denied - dt);
  const e = menuEdges();
  const n = PLAYERS.length, rows = Math.ceil(n / COLS);
  if (e.dx || e.dz) {
    const col = (cur % COLS + e.dx + COLS) % COLS, row = (Math.floor(cur / COLS) + e.dz + rows) % rows;
    cur = Math.min(n - 1, row * COLS + col);
    sfx.move();
  }
  const p = pendingPick; pendingPick = null;
  if (p) return p;
  if (e.ok) return choose(cur, e.ok);
  if (e.back) { sfx.menu(); return "back"; }
  return null;
}

export function drawPicker(g: CanvasRenderingContext2D, t: number) {
  clearHot();
  backdrop(g);
  const x0 = 40, y0 = 40, cw = 214, ch = 112, gap = 8;
  PLAYERS.forEach((c, i) => {
    const x = x0 + (i % COLS) * (cw + gap), y = y0 + Math.floor(i / COLS) * (ch + gap);
    const locked = purpose === "edit" && !isEditable(c);
    g.fillStyle = "#10131acc"; g.fillRect(x, y, cw, ch);
    g.strokeStyle = "#596173"; g.lineWidth = 2; g.strokeRect(x + 1, y + 1, cw - 2, ch - 2);
    const name = c.name.toUpperCase();
    text(g, name, x + cw / 2, y + 22, locked ? "#6b7480" : "#ffffff", Math.min(16, Math.floor((cw - 28) / name.length)), "center");
    drawHead(g, c, x + (cw - 80) / 2, y + 28, 80);
    if (locked) text(g, "CAN'T EDIT", x + cw / 2, y + ch - 6, "#e2452b", 8, "center");
    if (i === cur) {
      g.strokeStyle = (t * 4) % 2 < 1.4 ? "#4ef0c8" : "#4ef0c866"; g.lineWidth = 4; g.strokeRect(x + 2, y + 2, cw - 4, ch - 4);
    }
    addHot(x, y, cw, ch, () => { cur = i; const r = choose(i, "kb1"); if (r) pendingPick = r; });
  });
  drawCardFor(g, 0, PLAYERS[cur], false, t, "", "", true, { x: 367, y: 292 });
  if (denied > 0) text(g, "ROCKY IS NOT EDITABLE", 480, 400, "#e2452b", 16, "center");
  text(g, "Move to choose   ENTER, L or A: pick   ESC: back", 480, 520, "#a2aaad", 8, "center");
}

// ---------- editor ----------

type HairStyle = NonNullable<HeadFace["style"]>;
const HAIR_STYLES: HairStyle[] = ["crew", "buzz", "crop", "fringe", "quiff", "swept", "sidepart", "ref-sidepart", "part-left", "part-right", "deep-part", "receding", "spiky", "front-spikes", "messy", "curly", "messy-curls", "tight-curls", "curly-top"];
const HAIR_COLORS = ["#2b1a12", "#3e2313", "#7a3a1c", "#816046", "#c9a062", "#e8d08a", "#2b2b2b", "#8a8a8a", "#d8d8d8", "#b5381f"];
const EYE_COLORS = ["#4a78b8", "#6aa0d8", "#3f8f6a", "#7a8f3a", "#5a3a22", "#3a2416", "#8a8a8a", "#7a4aa8"];
const SKIN_COLORS = ["#fbd3b5", "#fdc394", "#f7a669", "#e0a070", "#c98350", "#a46437", "#7a4a2c", "#5a3420"];
// white, black, grey, and the uniform blue (TEAMS[0].main in render.ts)
const GEAR_COLORS = ["#f2f2f2", "#000000", "#a2aaad", "#7bafd4"];
const WITH_NONE = ["", ...GEAR_COLORS];
const HAT_COLORS = ["", ...GEAR_COLORS, "#b5381f", "#2a5db0", "#3f8f6a"];
const HEIGHT_NAMES = ["", "SHORT", "MEDIUM", "TALL"];
const BUILD_NAMES = ["", "THIN", "", "MUSCULAR", "CHUBBY"];
const BUILDS: number[] = [1, 3, 4];
const BEARDS: NonNullable<HeadFace["beard"]>[] = ["none", "stubble", "light", "mustache", "mustache-stubble", "mustache-light", "full"];
const label = (s: string) => s.replace(/-/g, " ").toUpperCase();

type Tab = "appearance" | "stats";
let tab: Tab = "appearance";
let row = 0;
let editId = "";

export function openEditor(id: string) { editId = id; tab = "appearance"; row = 0; spr = null; sprKey = ""; }

const player = () => playerById(editId)!;
function patch(p: Partial<PlayerEdit>) { saveEdit(editId, { ...currentEdit(editId), ...p }); clearSpriteCaches(); sfx.menu(); }
const wrap = (i: number, n: number) => (i + n) % n;
function cycle<T>(list: T[], now: T, d: number): T {
  const i = list.indexOf(now);
  return list[i < 0 ? (d > 0 ? 0 : list.length - 1) : wrap(i + d, list.length)];
}
const withCurrent = (list: string[], c: string) => (list.includes(c.toLowerCase()) ? list : [c, ...list]);

interface Row { label: string; kind: "text" | "swatch" | "pips"; text?: (p: CustomPlayer) => string; colors?: (p: CustomPlayer) => string[]; cur?: (p: CustomPlayer) => string; value?: (p: CustomPlayer) => number; change: (p: CustomPlayer, d: number) => void; open?: () => void; set?: (p: CustomPlayer, i: number) => void }

const ratingOf = (p: CustomPlayer, k: keyof Ratings) => ({ ...ARCHETYPES[p.archetype].ratings, ...p.ratings })[k];
const totalOf = (p: CustomPlayer) => RATING_LABELS.reduce((a, [k]) => a + ratingOf(p, k), 0);
let noPoints = 0; // seconds left to flash the "no points left" warning

const gearRow = (label: string, key: keyof Gear, list: string[], fallback: string): Row => ({
  label, kind: "swatch", cur: (p) => p.gear?.[key] ?? fallback, colors: () => list,
  change: (p, d) => patch({ gear: { ...currentEdit(editId).gear, [key]: cycle(list, p.gear?.[key] ?? fallback, d) } }),
  set: (_p, i) => patch({ gear: { ...currentEdit(editId).gear, [key]: list[i] } }),
});
const APPEARANCE: Row[] = [
  { label: "HEIGHT", kind: "text", text: (p) => HEIGHT_NAMES[p.height], change: (p, d) => patch({ height: 1 + wrap(p.height - 1 + d, 3) }) },
  { label: "BODY SIZE", kind: "text", text: (p) => BUILD_NAMES[p.build], change: (p, d) => patch({ build: cycle(BUILDS, p.build, d) }) },
  { label: "EYE COLOR", kind: "swatch", cur: (p) => p.head.face?.eye ?? "#4a78b8", colors: (p) => withCurrent(EYE_COLORS, p.head.face?.eye ?? "#4a78b8"), change: (p, d) => { const c = p.head.face?.eye ?? "#4a78b8"; patch({ eye: cycle(withCurrent(EYE_COLORS, c), c, d) }); }, set: (p, i) => patch({ eye: withCurrent(EYE_COLORS, p.head.face?.eye ?? "#4a78b8")[i] }) },
  { label: "FACIAL HAIR", kind: "text", text: (p) => label(p.head.face?.beard ?? "none").replace("MUSTACHE ", "MUST + ").replace("STUBBLE", "STUB"), change: (p, d) => patch({ beard: cycle(BEARDS, p.head.face?.beard ?? "none", d) }) },
  { label: "HAIR STYLE", kind: "text", text: (p) => label(p.head.face?.style ?? "crop"), change: (p, d) => patch({ hairStyle: cycle(HAIR_STYLES, p.head.face?.style ?? "crop", d) }) },
  { label: "HAIR COLOR", kind: "swatch", cur: (p) => p.colors.hair, colors: (p) => withCurrent(HAIR_COLORS, p.colors.hair), change: (p, d) => patch({ hair: cycle(withCurrent(HAIR_COLORS, p.colors.hair), p.colors.hair, d) }), set: (p, i) => patch({ hair: withCurrent(HAIR_COLORS, p.colors.hair)[i] }) },
  { label: "SKIN COLOR", kind: "swatch", cur: (p) => p.colors.skin, colors: (p) => withCurrent(SKIN_COLORS, p.colors.skin), change: (p, d) => patch({ skin: cycle(withCurrent(SKIN_COLORS, p.colors.skin), p.colors.skin, d) }), set: (p, i) => patch({ skin: withCurrent(SKIN_COLORS, p.colors.skin)[i] }) },
  gearRow("ARMBAND L", "armL", WITH_NONE, ""),
  gearRow("ARMBAND R", "armR", WITH_NONE, ""),
  gearRow("HEADBAND", "band", WITH_NONE, ""),
  gearRow("HAT", "hat", HAT_COLORS, ""),
];
const STATS: Row[] = RATING_LABELS.map(([k, lab]) => ({
  label: lab, kind: "pips" as const, value: (p) => ratingOf(p, k),
  change: (p, d) => {
    const v = Math.max(1, Math.min(RATING_MAX, ratingOf(p, k) + d));
    if (v > ratingOf(p, k) && totalOf(p) >= RATING_BUDGET) { noPoints = 1.5; sfx.rim(); return; }
    if (v !== ratingOf(p, k)) patch({ ratings: { ...currentEdit(editId).ratings, [k]: v } });
  },
}));
const rowsOf = () => (tab === "appearance" ? APPEARANCE : STATS);

/** Returns "back" when the player leaves the screen. */
export function updateEditor(): "back" | null {
  const e = menuEdges();
  const rows = rowsOf();
  if (keyEdge("KeyQ") || keyEdge("KeyE") || keyEdge("Tab") || e.alt) { tab = tab === "appearance" ? "stats" : "appearance"; row = 0; sfx.menu(); }
  if (keyEdge("KeyR")) { saveEdit(editId, null); clearSpriteCaches(); sfx.menu(); }
  // row -1 is the tab bar: Left/Right swaps APPEARANCE / SKILLS, Down drops into the rows
  if (e.dz) { row = row + e.dz < -1 ? rows.length - 1 : row + e.dz >= rows.length ? -1 : row + e.dz; sfx.move(); }
  if (e.dx) {
    if (row < 0) { tab = tab === "appearance" ? "stats" : "appearance"; sfx.menu(); }
    else rows[Math.min(row, rows.length - 1)].change(player(), e.dx);
  }
  if (e.ok && row >= 0) rows[Math.min(row, rows.length - 1)].open?.();
  if (e.back) { sfx.menu(); return "back"; }
  return null;
}

let spr: PlayerSprites | null = null;
let sprKey = "";
function previewSprite(p: CustomPlayer): PlayerSprites {
  const look = lookForCustom(p, TEAMS[0]);
  const key = JSON.stringify(look);
  if (!spr) { spr = new PlayerSprites(look, { scale: 2.7 }); sprKey = key; }
  else if (key !== sprKey) { spr.setLook(look); sprKey = key; }
  return spr;
}


/** Greedy word wrap for the pixel font. */
function wrap8(g: CanvasRenderingContext2D, s: string, maxW: number, size = 8): string[] {
  g.font = `${size}px ${FONT}`;
  const out: string[] = []; let line = "";
  for (const w of s.split(" ")) {
    const next = line ? line + " " + w : w;
    if (g.measureText(next).width > maxW && line) { out.push(line); line = w; } else line = next;
  }
  return line ? out.concat(line) : out;
}

/** Left box of the Skills tab: what the highlighted skill does. */
function drawSkillInfo(g: CanvasRenderingContext2D, p: CustomPlayer, t: number) {
  const [k, lab] = RATING_LABELS[Math.max(0, Math.min(row, RATING_LABELS.length - 1))];
  const v = ratingOf(p, k);
  text(g, lab, 220, 170, "#7bafd4", 32, "center");
  drawPips(g, 220 - 5 * 40 / 2 + 3, 206, 34, 20, 6, v, t);
  const lines = wrap8(g, RATING_INFO[k], 340, 11);
  lines.forEach((l, i) => text(g, l, 220, 285 + i * 26, "#ffffff", 11, "center"));
  if (v >= RATING_MAX) wrap8(g, FIVE_NOTE, 340, 11).forEach((l, i) => text(g, l, 220, 285 + (lines.length + 1 + i) * 26, ratingColor(5, t), 11, "center"));
}

export function drawEditor(g: CanvasRenderingContext2D, t: number) {
  clearHot();
  backdrop(g);
  const p = player();
  // left: the player
  g.fillStyle = "#10131acc"; g.fillRect(30, 30, 380, 480);
  g.strokeStyle = "#596173"; g.lineWidth = 2; g.strokeRect(31, 31, 378, 478);
  text(g, p.name.toUpperCase(), 220, 76, "#ffffff", 24, "center");
  if (tab === "stats") drawSkillInfo(g, p, t);
  else {
    const fx = 220, fy = 468;
    g.fillStyle = "rgba(0,0,0,0.45)"; g.beginPath(); g.ellipse(fx, fy, 70, 14, 0, 0, Math.PI * 2); g.fill();
    const fr = previewSprite(p).frame("land", Math.PI / 2, 1, { ball: false });
    g.imageSmoothingEnabled = false;
    g.drawImage(fr.canvas, Math.round(fx - fr.ax), Math.round(fy - fr.ay));
  }
  // right: tabs
  (["appearance", "stats"] as Tab[]).forEach((tb, i) => {
    const x = 430 + i * 250, on = tab === tb;
    g.fillStyle = on ? "#7bafd4" : "#10131acc"; g.fillRect(x, 30, 240, 40);
    g.strokeStyle = on ? "#7bafd4" : "#596173"; g.lineWidth = 2; g.strokeRect(x + 1, 31, 238, 38);
    if (row < 0 && on) { g.strokeStyle = "#ffffff"; g.lineWidth = 3; g.strokeRect(x - 2, 28, 244, 46); }
    text(g, (tb === "stats" ? "skills" : tb).toUpperCase(), x + 120, 57, on ? "#0b0918" : "#d7dce2", 16, "center", false);
    addHot(x, 30, 240, 40, () => { tab = tb; row = -1; sfx.menu(); });
  });
  g.fillStyle = "#10131acc"; g.fillRect(430, 78, 490, 432);
  g.strokeStyle = "#596173"; g.strokeRect(431, 79, 488, 430);
  const rows = rowsOf(), rh = tab === "appearance" ? 30 : 46;
  rows.forEach((r, i) => {
    const y = 94 + i * rh, on = i === row;
    if (on) { g.fillStyle = "#7bafd41c"; g.fillRect(440, y - 6, 470, rh - 8); g.strokeStyle = "#7bafd4"; g.lineWidth = 2; g.strokeRect(441, y - 5, 468, rh - 10); }
    const mid = y + (rh - 8) / 2 - 6;
    text(g, r.label, 456, mid + 8, on ? "#ffffff" : "#d7dce2", 16);
    addHot(440, y - 6, 470, rh - 8, () => { row = i; r.open?.(); });
    const bx = 648;
    text(g, "<", bx, mid + 8, "#7bafd4", 16, "center"); addHot(bx - 18, y - 6, 36, rh - 8, () => { row = i; r.change(p, -1); });
    if (r.kind === "text") text(g, r.text!(p), 772, mid + 8, "#ffffff", 16, "center");
    else if (r.kind === "swatch") {
      const cs = r.colors!(p), cur2 = r.cur!(p);
      const sw = Math.min(22, Math.floor(226 / cs.length) - 4);
      cs.forEach((c, k) => {
        const sx = 664 + k * (sw + 4), sy = mid - 5, on2 = c.toLowerCase() === cur2.toLowerCase();
        if (c) { g.fillStyle = c; g.fillRect(sx, sy, sw, 22); }
        else { g.fillStyle = "#1c212b"; g.fillRect(sx, sy, sw, 22); g.strokeStyle = "#e2452b"; g.lineWidth = 2; g.beginPath(); g.moveTo(sx + 2, sy + 20); g.lineTo(sx + sw - 2, sy + 2); g.stroke(); }
        g.strokeStyle = on2 ? "#ffffff" : "#00000088"; g.lineWidth = on2 ? 3 : 1; g.strokeRect(sx + 0.5, sy + 0.5, sw - 1, 21);
        addHot(sx, sy, sw, 22, () => { row = i; r.set!(p, k); });
      });
    } else {
      const v = r.value!(p);
      drawPips(g, 676, mid - 6, 34, 20, 6, v, t);
      text(g, String(v), 886, mid + 8, "#ffffff", 16, "center");
    }
    const ax = 912;
    text(g, ">", ax, mid + 8, "#7bafd4", 16, "center"); addHot(ax - 18, y - 6, 36, rh - 8, () => { row = i; r.change(p, 1); });
  });
  if (tab === "stats") {
    const total = totalOf(p);
    noPoints = Math.max(0, noPoints - 1 / 60);
    text(g, `${Math.max(0, RATING_BUDGET - total)} POINTS LEFT`, 456, 492, noPoints > 0 ? "#ff6b57" : "#4ef0c8", 16);
  }
  text(g, `Up/Down: choose (top = tabs)   Left/Right: change   Q/E: ${tab === "appearance" ? "skills" : "appearance"} tab   R: reset player   ESC: done   (${currentLeague()?.name ?? ""})`, 480, 528, "#a2aaad", 8, "center");
}
