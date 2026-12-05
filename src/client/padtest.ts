// Controller test: one row per connected pad, live d-pad and stick, and reassignable actions.

import { sfx } from "./audio";
import { buttonLabel } from "./pad-labels";
import {
  KB_ACTIONS, assignBind, assignKey, bindsFor, isDown, kbBinds, keyEdge, keyName, keysPressed,
  padName, pollPads, rumble, setPadName, setSlotMode, slotDevice, slotModes, slotMode, type DeviceId, type KbAction, type PadAction, type PadInfo,
} from "./input";
import { DEVICE_COLORS, FONT, text } from "./render";

const ACTIONS: { id: PadAction; label: string; color: string }[] = [
  { id: "pass", label: "PASS", color: "#3ec1ff" },
  { id: "turbo", label: "TURBO", color: "#ffe14d" },
  { id: "shoot", label: "SHOOT", color: "#ff5470" },
  { id: "special", label: "SPECIAL", color: "#5dff9a" },
];
const KB_LABELS: Record<KbAction, { label: string; color: string }> = {
  up: { label: "UP", color: "#d7dce2" }, down: { label: "DOWN", color: "#d7dce2" },
  left: { label: "LEFT", color: "#d7dce2" }, right: { label: "RIGHT", color: "#d7dce2" },
  turbo: { label: "TURBO", color: "#ffe14d" }, pass: { label: "PASS", color: "#3ec1ff" }, shoot: { label: "SHOOT", color: "#ff5470" },
  special: { label: "SPECIAL", color: "#5dff9a" },
};

interface Hit { x: number; y: number; w: number; h: number; fn: () => void }
let hits: Hit[] = [];
type Arm = { kind: "pad"; index: number; action: PadAction } | { kind: "key"; dev: DeviceId; action: KbAction };
let arm: Arm | null = null;
/** True while the controller screen waits for a key to assign. */
export const armingKey = () => arm?.kind === "key";
const prevBtns = new Map<number, boolean[]>();

export function updatePadTest(): "back" | null {
  const esc = keyEdge("Escape"), c = keyEdge("KeyC");
  if (arm?.kind === "key") {
    if (esc) { arm = null; return null; }
    const k = keysPressed().find((code) => code !== "Escape");
    if (k) { assignKey(arm.dev, arm.action, k); sfx.pass(); arm = null; }
    return null;
  }
  if (esc || (c && !arm)) { arm = null; return "back"; }
  const list = pollPads();
  if (arm?.kind === "pad") {
    const a = arm;
    const pad = list.find((p) => p.index === a.index);
    if (!pad) arm = null;
    else {
      const was = prevBtns.get(pad.index) ?? [];
      for (let i = 0; i < pad.buttons.length; i++) {
        if (pad.buttons[i] && !was[i]) {
          assignBind(pad.id, a.action, i);
          sfx.pass();
          rumble("pad" + pad.index, 0.45, 90);
          arm = null;
          break;
        }
      }
    }
  }
  for (const p of list) prevBtns.set(p.index, p.buttons.slice());
  return null;
}

export function clickPadTest(x: number, y: number) {
  const h = [...hits].reverse().find((r) => x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h);
  if (h) h.fn();
}

export function hoverPadTest(x: number, y: number) {
  return hits.some((r) => x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h);
}

function fit(g: CanvasRenderingContext2D, s: string, max: number) {
  g.font = `8px ${FONT}`;
  if (g.measureText(s).width <= max) return s;
  let t = s;
  while (t.length > 1 && g.measureText(t + "..").width > max) t = t.slice(0, -1);
  return t + "..";
}

function drawDpad(g: CanvasRenderingContext2D, x: number, y: number, buttons: boolean[], axes: number[]) {
  const s = 18, gap = 4, w = s * 3 + gap * 2;
  g.fillStyle = "#596173";
  g.fillRect(x + s + gap, y, s, w);
  g.fillRect(x, y + s + gap, w, s);
  const armAt = (cx: number, cy: number, on: boolean) => {
    if (!on) return;
    g.fillStyle = "#ffd23f";
    g.fillRect(x + cx * (s + gap), y + cy * (s + gap), s, s);
  };
  armAt(1, 0, !!buttons[12]);
  armAt(0, 1, !!buttons[14]);
  armAt(2, 1, !!buttons[15]);
  armAt(1, 2, !!buttons[13]);
  const ax = Math.max(-1, Math.min(1, axes[0] ?? 0));
  const ay = Math.max(-1, Math.min(1, axes[1] ?? 0));
  const dx = Math.round(x + w / 2 + ax * (w / 2 - 6)) - 3;
  const dy = Math.round(y + w / 2 + ay * (w / 2 - 6)) - 3;
  g.fillStyle = Math.hypot(ax, ay) > 0.2 ? "#4ef0c8" : "#d7dce2";
  g.fillRect(dx, dy, 6, 6);
}

function drawReadout(g: CanvasRenderingContext2D, x: number, y: number, pad: PadInfo) {
  const held = pad.buttons.flatMap((on, i) => (on ? [buttonLabel(pad.id, pad.mapping, i)] : []));
  text(g, "HELD", x, y, "#a2aaad", 8, "left", false);
  g.font = `8px ${FONT}`;
  text(g, held.length ? held.join(" ") : "NONE", x + g.measureText("HELD").width + 12, y, held.length ? "#ffd23f" : "#a2aaad", 8, "left", false);
}

function box(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string, fill = "#10131add") {
  g.fillStyle = fill; g.fillRect(x, y, w, h);
  g.strokeStyle = color; g.lineWidth = 2; g.strokeRect(x + 1, y + 1, w - 2, h - 2);
}

const MODE_LABEL = { off: "OFF", key: "KEY", cont: "CONT" } as const;

/** A little pixel pencil, tip down-left. */
function drawPencil(g: CanvasRenderingContext2D, x: number, y: number, color: string) {
  g.fillStyle = color;
  for (let i = 0; i < 8; i++) g.fillRect(x + i, y + 8 - i - 1, 3, 2); // diagonal body
  g.fillRect(x, y + 8, 2, 2); // tip
  g.fillStyle = "#ff7ad9";
  g.fillRect(x + 7, y, 3, 2); // eraser
}

const PW = 452, PH = 228;

/** One player's panel: a mode toggle on top, then that device's controls. */
function drawSlot(g: CanvasRenderingContext2D, slot: number, list: PadInfo[], t: number) {
  const x = 16 + (slot % 2) * (PW + 24), y = 44 + Math.floor(slot / 2) * (PH + 8), w = PW, h = PH;
  const color = DEVICE_COLORS[slot];
  const dev = slotDevice(slot);
  box(g, x, y, w, h, color);
  g.fillStyle = color; g.fillRect(x, y, 6, h);
  text(g, "P" + (slot + 1), x + 18, y + 28, color, 16);
  slotModes(slot).forEach(({ mode, enabled }, i) => {
    const bx = x + 80 + i * 78, by = y + 10, on = slotMode(slot) === mode;
    g.fillStyle = on ? color : "#1c212b"; g.fillRect(bx, by, 72, 26);
    g.strokeStyle = enabled ? color : "#596173"; g.lineWidth = 2; g.strokeRect(bx + 1, by + 1, 70, 24);
    text(g, MODE_LABEL[mode], bx + 36, by + 18, on ? "#0b0918" : enabled ? "#ffffff" : "#596173", 8, "center", false);
    if (enabled) hits.push({ x: bx, y: by, w: 72, h: 26, fn: () => { arm = null; setSlotMode(slot, mode); sfx.menu(); } });
  });
  const lx = x + 18, ly = y + 56;
  if (!dev) {
    text(g, "OFF", lx, ly, "#a2aaad", 8);
    return;
  }
  if (dev.startsWith("kb")) {
    text(g, "KEYBOARD " + dev.slice(2), lx, ly, "#d7dce2", 8);
    drawKeys(g, dev, x + 18, y + 72);
    text(g, "CLICK A KEY, THEN PRESS A NEW ONE", x + w / 2, y + h - 14, "#a2aaad", 8, "center");
    return;
  }
  const pad = list.find((p) => p.index === Number(dev.slice(3)));
  g.font = `8px ${FONT}`;
  if (!pad) {
    text(g, "PAD " + (Number(dev.slice(3)) + 1) + " NOT CONNECTED", lx, ly, "#e2452b", 8);
    text(g, "PRESS A BUTTON ON IT", lx, ly + 20, "#a2aaad", 8);
    return;
  }
  const tag = pad.mapping === "standard" ? "" : "  NO STANDARD MAP";
  const custom = padName(pad.id);
  const label = "PAD " + (pad.index + 1) + "  " + (custom ?? pad.id).toUpperCase() + tag;
  drawPencil(g, lx, ly - 8, "#d7dce2");
  text(g, fit(g, label, w - 36 - 20), lx + 20, ly, pad.mapping === "standard" ? (custom ? "#ffffff" : "#4ef0c8") : "#e2452b", 8);
  hits.push({ x: lx - 4, y: ly - 12, w: w - 28, h: 18, fn: () => {
    arm = null;
    let next: string | null = null;
    try { next = window.prompt("Name this controller (blank resets it)", custom ?? ""); } catch { /* prompts can be blocked */ }
    if (next !== null) setPadName(pad.id, next);
    sfx.menu();
  } });
  drawPadControls(g, pad, x, y + 60, t);
}

function drawKeys(g: CanvasRenderingContext2D, dev: DeviceId, x: number, y: number) {
  const binds = kbBinds(dev);
  // directions as a d-pad cross, the three actions beside it
  const cw = 56, ch = 30, gap = 4, ax = x + 3 * cw + 2 * gap + 18, aw = 112, ah = (3 * ch + 2 * gap - gap) / 2;
  const spot = (a: KbAction): [number, number, number, number] => {
    switch (a) {
      case "up": return [x + cw + gap, y, cw, ch];
      case "left": return [x, y + ch + gap, cw, ch];
      case "right": return [x + 2 * (cw + gap), y + ch + gap, cw, ch];
      case "down": return [x + cw + gap, y + 2 * (ch + gap), cw, ch];
      default: { const i = ["turbo", "pass", "shoot", "special"].indexOf(a); return [ax + (i % 2) * (aw + 4), y + Math.floor(i / 2) * (ah + gap), aw, ah]; }
    }
  };
  const small = (a: KbAction) => a === "up" || a === "down" || a === "left" || a === "right";
  const bigDirs = KB_ACTIONS.filter(small).every((a) => keyName(binds[a]).length <= 2); // keep the four directions one size
  KB_ACTIONS.forEach((a) => {
    const [bx, by, bw, bh] = spot(a);
    const { label, color } = KB_LABELS[a];
    const held = isDown(binds[a]);
    const listening = arm?.kind === "key" && arm.dev === dev && arm.action === a;
    const py = held ? by + 2 : by;
    g.fillStyle = held ? color : "#1c212b"; g.fillRect(bx, py, bw, bh - (held ? 2 : 0));
    g.strokeStyle = listening ? "#4ef0c8" : color; g.lineWidth = listening && Math.floor(performance.now() / 250) % 2 === 0 ? 4 : 2;
    g.strokeRect(bx + 1, py + 1, bw - 2, bh - (held ? 4 : 2));
    const nm = listening ? "PRESS" : keyName(binds[a]);
    const tc = listening ? "#4ef0c8" : held ? "#0b0918" : color;
    if (small(a)) {
      text(g, nm, bx + bw / 2, py + (bigDirs ? 23 : 19), tc, bigDirs ? 16 : 8, "center", !held);
    } else {
      text(g, label, bx + bw / 2, py + 16, held ? "#0b0918" : "#ffffff", 8, "center", !held);
      text(g, nm, bx + bw / 2, py + 38, tc, nm.length > 2 ? 8 : 16, "center", !held);
    }
    hits.push({ x: bx, y: by, w: bw, h: bh, fn: () => { arm = listening ? null : { kind: "key", dev, action: a }; sfx.menu(); } });
  });
}

function drawPadControls(g: CanvasRenderingContext2D, pad: PadInfo, x: number, y: number, t: number) {
  drawDpad(g, x + 22, y + 24, pad.buttons, pad.axes);
  const bw = 72, bh = 62, gap = 6, bx0 = x + 100, by = y + 24;
  const binds = bindsFor(pad.id);
  ACTIONS.forEach((a, i) => {
    const bx = bx0 + i * (bw + gap);
    const on = binds[a.id].some((n) => pad.buttons[n]);
    const listening = arm?.kind === "pad" && arm.index === pad.index && arm.action === a.id;
    const py = on ? by + 2 : by;
    g.fillStyle = on ? a.color : "#1c212b"; g.fillRect(bx, py, bw, bh - (on ? 2 : 0));
    g.strokeStyle = listening ? "#4ef0c8" : a.color; g.lineWidth = listening && Math.floor(t * 4) % 2 === 0 ? 4 : 2;
    g.strokeRect(bx + 1, py + 1, bw - 2, bh - (on ? 4 : 2));
    text(g, a.label, bx + bw / 2, py + 20, on ? "#0b0918" : "#ffffff", 8, "center", !on);
    const names = binds[a.id].map((n) => buttonLabel(pad.id, pad.mapping, n));
    const lines = listening ? ["PRESS"] : names.join(" ").length * 8 > bw - 6 ? [names.slice(0, Math.ceil(names.length / 2)).join(" "), names.slice(Math.ceil(names.length / 2)).join(" ")] : [names.join(" ")];
    const lc = listening ? "#4ef0c8" : on ? "#0b0918" : a.color;
    lines.forEach((l, k) => text(g, l, bx + bw / 2, py + (lines.length > 1 ? 40 : 46) + k * 12, lc, 8, "center", !on));
    hits.push({ x: bx, y: by, w: bw, h: bh, fn: () => { arm = listening ? null : { kind: "pad", index: pad.index, action: a.id }; sfx.menu(); } });
  });
  drawReadout(g, x + 22, y + 108, pad);
  text(g, "CLICK A BUTTON, THEN PRESS A NEW ONE", x + PW / 2, y + 152, "#a2aaad", 8, "center");
}

export function drawPadTest(g: CanvasRenderingContext2D, t: number) {
  hits = [];
  const bg = g.createLinearGradient(0, 0, 0, 540);
  bg.addColorStop(0, "#161a22");
  bg.addColorStop(1, "#3a4150");
  g.fillStyle = bg;
  g.fillRect(0, 0, 960, 540);
  g.fillStyle = "#ffffff08";
  for (let i = 0; i < 12; i++) g.fillRect(0, 60 + i * 40, 960, 18);

  text(g, "CONTROLLERS", 480, 28, "#7bafd4", 16, "center");
  const list = pollPads();
  for (let slot = 0; slot < 4; slot++) drawSlot(g, slot, list, t);
  const foot = arm?.kind === "pad" ? `PRESS A BUTTON ON PAD ${arm.index + 1} TO SET ${arm.action.toUpperCase()}`
    : arm?.kind === "key" ? "PRESS A KEY.  ESC CANCELS"
    : list.length ? "ESC OR C: BACK" : "NO CONTROLLER FOUND. PRESS A BUTTON ON ONE. ESC OR C: BACK";
  text(g, foot, 480, 532, arm ? "#4ef0c8" : "#a2aaad", 8, "center");
}
