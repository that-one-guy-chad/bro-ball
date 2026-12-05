// Game Start screen: Play Now, Edit Player, Practice, CPU Demo, Controllers.

import { sfx, toggleMute } from "./audio";
import { keyEdge, type DeviceId } from "./input";
import { drawLogo } from "./logo";
import { text } from "./render";
import { backdrop } from "./select";
import { addHot, clearHot, menuEdges } from "./ui";

export type MenuAction = "play" | "edit" | "practice" | "demo" | "pads" | "settings" | "logout";
const ITEMS: [MenuAction, string][] = [
  ["play", "PLAY NOW"],
  ["edit", "EDIT PLAYER"],
  ["practice", "PRACTICE"],
  ["demo", "CPU DEMO"],
  ["settings", "SETTINGS"],
  ["pads", "CONTROLLERS"],
];
let sel = 0;
let pending: { action: MenuAction; dev: DeviceId } | null = null;

/** Runs one frame; returns the chosen action and the device that chose it. */
export function updateMenu(): { action: MenuAction; dev: DeviceId } | null {
  if (keyEdge("KeyM")) toggleMute();
  const e = menuEdges();
  if (e.dz) { sel = (sel + e.dz + ITEMS.length) % ITEMS.length; sfx.move(); }
  const p = pending; pending = null;
  if (p) return p;
  if (e.ok) { sfx.menu(); return { action: ITEMS[sel][0], dev: e.ok }; }
  if (e.back) { sfx.menu(); return { action: "logout", dev: "kb1" }; }
  return null;
}

/** `idle`: the page doesn't have keyboard focus yet, so show only the logo and a CLICK TO PLAY button (no menu to read past). */
export function drawMenu(g: CanvasRenderingContext2D, t: number, idle = false) {
  clearHot();
  backdrop(g);
  g.fillStyle = "#a2aaad22"; g.fillRect(0, 380, 960, 60);
  drawLogo(g, 480, 22 + Math.round(Math.sin(t * 3) * 2), 2);
  if (idle) {
    // any click on the page focuses it (main.ts), which brings the menu back
    const on = (t * 1.5) % 1 < 0.75;
    g.fillStyle = "#7bafd426"; g.fillRect(270, 250, 420, 76);
    g.strokeStyle = on ? "#7bafd4" : "#596173"; g.lineWidth = 3; g.strokeRect(271.5, 251.5, 417, 73);
    text(g, "CLICK TO PLAY", 480, 298, on ? "#ffffff" : "#d7dce2", 24, "center");
    return;
  }
  ITEMS.forEach(([action, label], i) => {
    const y = 170 + i * 56, on = i === sel;
    g.fillStyle = on ? "#7bafd426" : "#10131acc"; g.fillRect(250, y, 460, 46);
    g.strokeStyle = on ? "#7bafd4" : "#596173"; g.lineWidth = 3; g.strokeRect(251.5, y + 1.5, 457, 43);
    text(g, label, 480, y + 29, on ? "#ffffff" : "#d7dce2", 16, "center");
    if (on && (t * 3) % 1 < 0.7) text(g, ">", 268, y + 30, "#7bafd4", 16);
    addHot(250, y, 460, 46, () => { sel = i; pending = { action, dev: "kb1" }; });
  });
}
