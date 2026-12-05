// Small helpers shared by the login, menu, picker and edit screens: clickable regions and one-call-per-frame menu input.

import { menuDevices, devEdges, keyEdge, type DeviceId } from "./input";

interface Hot { x: number; y: number; w: number; h: number; fn: () => void }
let hots: Hot[] = [];
/** Call at the start of each screen's draw, then addHot for everything that can be clicked. */
export const clearHot = () => { hots = []; };
export const addHot = (x: number, y: number, w: number, h: number, fn: () => void) => { hots.push({ x, y, w, h, fn }); };
const hit = (px: number, py: number) => [...hots].reverse().find((r) => px >= r.x && px < r.x + r.w && py >= r.y && py < r.y + r.h);
export function clickHot(px: number, py: number): boolean { const r = hit(px, py); if (r) r.fn(); return !!r; }
export const hoverHot = (px: number, py: number) => !!hit(px, py);

/** act: any action button (shoot / pass / turbo / special); esc: Escape or a pad's Select, for screens where the action buttons do something else. */
export interface MenuEdges { dx: number; dz: number; ok: DeviceId | null; back: boolean; alt: boolean; act: boolean; esc: boolean }
/** Menu input from every keyboard layout and controller. Call once per frame (it reads edge state). */
export function menuEdges(): MenuEdges {
  let dx = 0, dz = 0, ok: DeviceId | null = null, back = false, alt = false, act = false, selectBtn = false;
  const enter = keyEdge("Enter") || keyEdge("Space");
  const esc = keyEdge("Escape");
  for (const dev of menuDevices()) {
    const e = devEdges(dev);
    dx = dx || e.dx; dz = dz || e.dz;
    if (!ok && (e.ok || e.start || (dev === "kb1" && enter))) ok = dev;
    if (e.back) back = true;
    if (e.turbo) alt = true;
    if (e.shoot || e.pass || e.turbo || e.special) act = true;
    if (e.select) selectBtn = true;
  }
  return { dx, dz, ok, back: back || esc, alt, act: act || enter, esc: esc || selectBtn };
}

const PIP_COLORS = ["", "#e2452b", "#ff9a2e", "#ffd23f", "#5dff8a"]; // 1 red, 2 orange, 3 yellow, 4 green; 5 is the rainbow
/** The colour for a 1-5 rating (a 5 shimmers through the rainbow over time). */
export function ratingColor(v: number, t = 0, i = 0): string {
  return v >= 5 ? `hsl(${Math.round((t * 140 + i * 48) % 360)} 100% 62%)` : PIP_COLORS[Math.max(1, Math.round(v))];
}
/** A row of 5 pips. A full 5 shimmers and throws off sparkles. */
export function drawPips(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, gap: number, v: number, t: number) {
  for (let i = 0; i < 5; i++) {
    g.fillStyle = i < v ? ratingColor(v, t, i) : "#2c323e";
    g.fillRect(x + i * (w + gap), y, w, h);
  }
  if (v < 5) return;
  for (let k = 0; k < 5; k++) { // little four-point stars that twinkle in and out above the bar
    const ph = (t * 1.3 + k * 0.37) % 1.5;
    if (ph > 1) continue;
    const sx = x + ((k * 0.61 + Math.floor(t * 1.3 + k * 0.37 / 1.5)) * 0.37 % 1) * (5 * (w + gap)), sy = y - 1 - ph * h * 0.5;
    const r = Math.max(1, Math.round(h * 0.22 * Math.sin(ph * Math.PI)));
    g.fillStyle = "#ffffff";
    g.fillRect(sx - r, sy, r * 2 + 1, 1); g.fillRect(sx, sy - r, 1, r * 2 + 1);
  }
}
