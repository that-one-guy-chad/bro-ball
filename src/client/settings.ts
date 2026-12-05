// Settings screen: quarter length, CPU difficulty, BS level. Values live on `front` so the lobby and the game read the same ones.

import { sfx } from "./audio";
import { drawLogo } from "./logo";
import { text } from "./render";
import { BS_LEVELS, LEVELS, QUARTER_OPTIONS, backdrop, front } from "./select";
import { addHot, clearHot, menuEdges } from "./ui";

interface Row { label: string; hint: string; options: string[]; get: () => number; set: (i: number) => void }
const ROWS: Row[] = [
  { label: "QUARTER LENGTH", hint: "", options: QUARTER_OPTIONS.map((s) => `${s / 60} MIN`),
    get: () => front.quarterIdx, set: (i) => { front.quarterIdx = i; } },
  { label: "CPU DIFFICULTY", hint: "", options: LEVELS.map((l) => l.toUpperCase()),
    get: () => front.levelIdx, set: (i) => { front.levelIdx = i; } },
  { label: "BS LEVEL", hint: "Keeps games close", options: BS_LEVELS.map((l) => l.label),
    get: () => front.bsIdx, set: (i) => { front.bsIdx = i; } },
  { label: "4 POINTERS", hint: "32 ft arc, worth 4", options: ["OFF", "ON"],
    get: () => front.foursOn, set: (i) => { front.foursOn = i; } },
  { label: "SPECIALS", hint: "Meter + special dunks", options: ["OFF", "ON"],
    get: () => front.specialsOn, set: (i) => { front.specialsOn = i; } },
];
let sel = 0;

const cycle = (r: Row, d: number) => { r.set((r.get() + d + r.options.length) % r.options.length); sfx.menu(); };

/** One frame of input; returns "back" when the player leaves. */
export function updateSettings(): "back" | null {
  const e = menuEdges();
  // two columns: left/right switch columns, up/down move within one, any action button advances the setting
  const PER = Math.ceil(ROWS.length / 2), col = Math.floor(sel / PER), row = sel % PER;
  if (e.dz) { const n = Math.min(PER, ROWS.length - col * PER); sel = col * PER + ((row + e.dz + n) % n); sfx.move(); }
  if (e.dx) { const c = Math.max(0, Math.min(1, col + e.dx)); sel = Math.min(ROWS.length - 1, c * PER + row); if (c !== col) sfx.move(); }
  if (e.act) cycle(ROWS[sel], 1);
  if (e.esc) { sfx.menu(); return "back"; }
  return null;
}

export function drawSettings(g: CanvasRenderingContext2D, t: number) {
  clearHot();
  backdrop(g);
  drawLogo(g, 480, 22 + Math.round(Math.sin(t * 3) * 2), 2);
  text(g, "SETTINGS", 480, 140, "#a2aaad", 16, "center");
  // two columns of three, filled down the left column first
  const PER = Math.ceil(ROWS.length / 2), CW = 450;
  ROWS.forEach((r, i) => {
    const col = Math.floor(i / PER), x0 = 20 + col * (CW + 20), y = 170 + (i % PER) * 112, on = i === sel;
    g.fillStyle = on ? "#7bafd426" : "#10131acc"; g.fillRect(x0, y, CW, 100);
    g.strokeStyle = on ? "#7bafd4" : "#596173"; g.lineWidth = 3; g.strokeRect(x0 + 1.5, y + 1.5, CW - 3, 97);
    text(g, r.label, x0 + 16, y + 28, on ? "#ffffff" : "#d7dce2", 14);
    if (r.hint) text(g, r.hint, x0 + CW - 16, y + 28, "#a2aaad", 8, "right", false);
    const cur = r.get(), n = r.options.length, bw = Math.min(100, Math.floor((CW - 32 - (n - 1) * 8) / n));
    r.options.forEach((o, k) => {
      const x = x0 + 16 + k * (bw + 8);
      g.fillStyle = k === cur ? "#7bafd4" : "#252b36"; g.fillRect(x, y + 48, bw, 34);
      text(g, o, x + bw / 2, y + 70, k === cur ? "#0b0918" : "#a2aaad", 8, "center", false);
      addHot(x, y + 48, bw, 34, () => { sel = i; r.set(k); sfx.menu(); });
    });
    addHot(x0, y, CW, 44, () => { sel = i; });
  });
  text(g, "ARROWS: CHOOSE BOX   ANY ACTION BUTTON: CHANGE   ESC: BACK", 480, 524, "#a2aaad", 8, "center");
}
