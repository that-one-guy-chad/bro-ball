// Keyboard and game controllers, both turned into the same Input the game logic understands.

import type { Input } from "../sim/types";

export type DeviceId = string; // "kb1", "kb2", "pad0".."pad3"

const keys = new Set<string>();
const tapped = new Set<string>(); // keys pressed and released within one frame still count once
const GAME_KEYS = new Set([
  "KeyW", "KeyA", "KeyS", "KeyD", "Space", "KeyK", "KeyL",
  "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "ShiftRight", "Period", "Slash",
  "KeyQ", "KeyE", "Enter", "Escape", "KeyP", "KeyR", "KeyF", "ShiftLeft",
  "Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6", "Backquote",
]);

export function initKeyboard(target: Window) {
  target.addEventListener("keydown", (e) => {
    if (GAME_KEYS.has(e.code) || isBoundKey(e.code)) e.preventDefault();
    keys.add(e.code);
    tapped.add(e.code);
  });
  target.addEventListener("keyup", (e) => keys.delete(e.code));
  target.addEventListener("blur", () => keys.clear());
}

export const isDown = (code: string) => keys.has(code) || tapped.has(code);
export function endFrame() { tapped.clear(); }
/** Key codes pressed since the last frame ended (for "press a key to reassign"). */
export const keysPressed = () => [...tapped];

export type KbAction = "up" | "down" | "left" | "right" | "turbo" | "pass" | "shoot" | "special";
export const KB_ACTIONS: KbAction[] = ["up", "down", "left", "right", "turbo", "pass", "shoot", "special"];
type KbMap = Record<KbAction, string>;
// Player 1 layout is the one Chad picked: WASD, hold Space for turbo, K pass/steal, L shoot/block.
const KB_DEFAULT: Record<"kb1" | "kb2" | "kb3" | "kb4", KbMap> = {
  kb1: { up: "KeyW", down: "KeyS", left: "KeyA", right: "KeyD", turbo: "Space", pass: "KeyK", shoot: "KeyL", special: "ShiftLeft" },
  kb2: { up: "ArrowUp", down: "ArrowDown", left: "ArrowLeft", right: "ArrowRight", turbo: "ShiftRight", pass: "Period", shoot: "Slash", special: "Quote" },
  kb3: { up: "KeyT", down: "KeyG", left: "KeyF", right: "KeyH", turbo: "KeyR", pass: "KeyV", shoot: "KeyB", special: "KeyY" },
  kb4: { up: "Numpad8", down: "Numpad5", left: "Numpad4", right: "Numpad6", turbo: "Numpad0", pass: "Numpad1", shoot: "Numpad2", special: "Numpad3" },
};
const KB_KEY = "dunk-fest-kb-binds";
const KB: Record<string, KbMap> = { kb1: { ...KB_DEFAULT.kb1 }, kb2: { ...KB_DEFAULT.kb2 }, kb3: { ...KB_DEFAULT.kb3 }, kb4: { ...KB_DEFAULT.kb4 } };

try {
  const saved = JSON.parse(localStorage.getItem(KB_KEY) ?? "{}") as Record<string, Partial<KbMap>>;
  for (const dev of ["kb1", "kb2", "kb3", "kb4"]) for (const a of KB_ACTIONS) {
    const c = saved?.[dev]?.[a];
    if (typeof c === "string" && c.length < 32) KB[dev][a] = c;
  }
} catch { /* defaults */ }

function saveKb() { try { localStorage.setItem(KB_KEY, JSON.stringify(KB)); } catch { /* private mode */ } }
function isBoundKey(code: string) { return Object.values(KB).some((m) => Object.values(m).includes(code)); }

export const kbBinds = (dev: DeviceId): KbMap => KB[dev] ?? KB.kb1;

/** Give an action a key on one keyboard layout. If another action there already uses it, the two swap. */
export function assignKey(dev: DeviceId, action: KbAction, code: string) {
  const m = KB[dev];
  if (!m) return;
  const other = KB_ACTIONS.find((a) => a !== action && m[a] === code);
  if (other) m[other] = m[action];
  m[action] = code;
  saveKb();
}
export function resetKeys(dev: DeviceId) {
  const d = KB_DEFAULT[dev as "kb1" | "kb2" | "kb3" | "kb4"];
  if (!d) return;
  KB[dev] = { ...d };
  saveKb();
}

/** A short on-screen name for a key code: KeyL -> L, ArrowUp -> UP, Slash -> /. */
export function keyName(code: string): string {
  const special: Record<string, string> = {
    Space: "SPACE", ShiftLeft: "L SHIFT", ShiftRight: "R SHIFT", ControlLeft: "L CTRL", ControlRight: "R CTRL",
    AltLeft: "L ALT", AltRight: "R ALT", ArrowUp: "UP", ArrowDown: "DOWN", ArrowLeft: "LEFT", ArrowRight: "RIGHT",
    Period: ".", Comma: ",", Slash: "/", Backslash: "\\", Semicolon: ";", Quote: "'", BracketLeft: "[", BracketRight: "]",
    Minus: "-", Equal: "=", Backquote: "`", Enter: "ENTER", Backspace: "BKSP", Tab: "TAB", CapsLock: "CAPS",
  };
  if (special[code]) return special[code];
  if (code.startsWith("Key")) return code.slice(3);
  if (code.startsWith("Digit")) return code.slice(5);
  if (code.startsWith("Numpad")) return "NUM " + code.slice(6).toUpperCase();
  return code.toUpperCase();
}

const DEADZONE = 0.2;

function pads(): (Gamepad | null)[] {
  try {
    return navigator.getGamepads ? Array.from(navigator.getGamepads()) : [];
  } catch {
    return []; // some embedded frames block the Gamepad API
  }
}

const down = (b: GamepadButton | undefined) => !!b && (b.pressed || b.value > 0.5);

/** One connected pad, exactly as the Gamepad API reports it this frame. */
export interface PadInfo {
  index: number;
  id: string;
  mapping: string;
  axes: number[];
  buttons: boolean[];
  /** When the browser last updated this sample, in the same clock as performance.now(). */
  timestamp: number;
}

export function pollPads(): PadInfo[] {
  const out: PadInfo[] = [];
  for (const [index, p] of pads().entries()) {
    if (!p || !p.connected) continue;
    out.push({
      index,
      id: p.id || "Gamepad",
      mapping: p.mapping,
      axes: Array.from(p.axes),
      buttons: Array.from(p.buttons, (b) => down(b)),
      timestamp: p.timestamp,
    });
    if (out.length >= 4) break;
  }
  return out;
}

export type PadAction = "pass" | "turbo" | "shoot" | "special";
const PAD_ACTIONS: PadAction[] = ["pass", "turbo", "shoot", "special"];
/** Menus use fixed buttons on every pad: bottom face selects, top face backs out. */
export const PAD_OK_BUTTON = 0, PAD_BACK_BUTTON = 3;

const DEFAULT_BINDS: Record<PadAction, number[]> = {
  pass: [2],
  turbo: [4, 5, 6, 7],
  shoot: [0, 1],
  special: [3],
};

const BIND_KEY = "dunk-fest-pad-binds";
type BindMap = Partial<Record<PadAction, number[]>>;

function asButtons(v: unknown): number[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const ns = v.filter((n) => typeof n === "number" && n >= 0 && n < 64 && n === Math.floor(n));
  return ns.length ? ns : undefined;
}

function loadBinds(): Record<string, BindMap> {
  try {
    const raw = localStorage.getItem(BIND_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return {};
    const out: Record<string, BindMap> = {};
    for (const [id, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (!v || typeof v !== "object") continue;
      const src = v as Record<string, unknown>;
      const row: BindMap = {};
      for (const action of PAD_ACTIONS) {
        const buttons = asButtons(src[action]);
        if (buttons) row[action] = buttons;
      }
      if (Object.keys(row).length) out[id] = row;
    }
    return out;
  } catch {
    return {};
  }
}

let bindCache = loadBinds();

/** Buttons that fire an action for this controller. Defaults until someone reassigns it. */
export function bindsFor(id: string): Record<PadAction, number[]> {
  const custom = bindCache[id] ?? {};
  return {
    pass: custom.pass ?? DEFAULT_BINDS.pass,
    turbo: custom.turbo ?? DEFAULT_BINDS.turbo,
    shoot: custom.shoot ?? DEFAULT_BINDS.shoot,
    special: custom.special ?? DEFAULT_BINDS.special,
  };
}

/** Remember one button as the only control for an action on this controller name. */
export function assignBind(id: string, action: PadAction, button: number) {
  const row = bindCache[id] ?? {};
  row[action] = [button];
  bindCache[id] = row;
  try { localStorage.setItem(BIND_KEY, JSON.stringify(bindCache)); } catch { /* private mode */ }
}

const NAME_KEY = "dunk-fest-pad-names";
let nameCache: Record<string, string> = {};
try {
  const raw = JSON.parse(localStorage.getItem(NAME_KEY) ?? "{}") as Record<string, unknown>;
  for (const [id, v] of Object.entries(raw)) if (typeof v === "string" && v.trim()) nameCache[id] = v.slice(0, 24);
} catch { /* no saved names */ }

/** The name given to this controller model, if any. Like button assignments, it applies to every pad with the same id. */
export const padName = (id: string): string | undefined => nameCache[id];
/** Save a name for a controller model; an empty name goes back to the default. */
export function setPadName(id: string, name: string) {
  const n = name.trim().slice(0, 24);
  if (n) nameCache[id] = n; else delete nameCache[id];
  try { localStorage.setItem(NAME_KEY, JSON.stringify(nameCache)); } catch { /* private mode */ }
}

/** The browser id of the pad behind a device, for naming its buttons on screen. */
export function padInfoOf(dev: DeviceId): { id: string; mapping: string } | null {
  const p = dev.startsWith("pad") ? pads()[Number(dev.slice(3))] : null;
  return p?.connected ? { id: p.id || "Gamepad", mapping: p.mapping } : null;
}

export function connectedPads(): number[] {
  return pads().map((p, i) => (p && p.connected ? i : -1)).filter((i) => i >= 0);
}

const btn = (p: Gamepad, i: number) => down(p.buttons[i]);

/** Standard mapping: A/Cross shoot, X/Square pass, RT or RB turbo, Start pause. */
export function readDevice(dev: DeviceId): Input & { start: boolean; select: boolean; ok: boolean; back: boolean } {
  const kb = KB[dev];
  if (kb) {
    const mx = (isDown(kb.right) ? 1 : 0) - (isDown(kb.left) ? 1 : 0);
    const mz = (isDown(kb.down) ? 1 : 0) - (isDown(kb.up) ? 1 : 0);
    return {
      mx, mz, turbo: isDown(kb.turbo), pass: isDown(kb.pass), shoot: isDown(kb.shoot), special: isDown(kb.special),
      start: dev === "kb1" ? isDown("Enter") : false, select: false,
      ok: isDown(kb.shoot), back: isDown(kb.pass) || isDown(kb.turbo),
    };
  }
  const p = pads()[Number(dev.slice(3))];
  if (!p || !p.connected) return { mx: 0, mz: 0, turbo: false, pass: false, shoot: false, start: false, select: false, ok: false, back: false };
  let mx = p.axes[0] ?? 0, mz = p.axes[1] ?? 0;
  if (Math.hypot(mx, mz) < DEADZONE) { mx = 0; mz = 0; }
  if (btn(p, 14)) mx = -1;
  if (btn(p, 15)) mx = 1;
  if (btn(p, 12)) mz = -1;
  if (btn(p, 13)) mz = 1;
  const bound = bindsFor(p.id || "Gamepad");
  const held = (list: number[]) => list.some((i) => btn(p, i));
  return {
    mx, mz,
    turbo: held(bound.turbo),
    pass: held(bound.pass),
    shoot: held(bound.shoot),
    special: held(bound.special),
    ok: held(bound.shoot),
    back: held(bound.pass) || held(bound.turbo),
    start: btn(p, 9),
    select: btn(p, 8),
  };
}

export function rumble(dev: DeviceId, strength: number, ms: number) {
  if (!dev.startsWith("pad")) return;
  try {
    const p = pads()[Number(dev.slice(3))] as (Gamepad & { vibrationActuator?: { playEffect?: (t: string, o: object) => Promise<unknown> } }) | null;
    p?.vibrationActuator?.playEffect?.("dual-rumble", { duration: ms, strongMagnitude: strength, weakMagnitude: strength * 0.6 })?.catch(() => {});
  } catch {
    /* rumble is optional */
  }
}

// ---------- player slots: which device drives P1..P4 ----------

const SLOT_KEY = "dunk-fest-slots";
/** Device for each player slot, or null when it is off. P1 starts on the keyboard; the rest start off. */
let slots: (DeviceId | null)[] = ["kb1", null, null, null];
// Every slot can use a pad or its own keyboard layout (kb1..kb4).
const slotOk = (slot: number, d: unknown) =>
  d === null || (typeof d === "string" && (/^pad[0-3]$/.test(d) || d === "kb" + (slot + 1)));
try {
  const saved = JSON.parse(localStorage.getItem(SLOT_KEY) ?? "null") as unknown;
  if (Array.isArray(saved) && saved.length === 4 && saved.every((v, i) => slotOk(i, v)) && saved[0]) {
    const pads = saved.filter((v): v is string => !!v && v.startsWith("pad"));
    if (new Set(pads).size === pads.length) slots = saved as (DeviceId | null)[];
  }
} catch { /* defaults */ }

function saveSlots() { try { localStorage.setItem(SLOT_KEY, JSON.stringify(slots)); } catch { /* private mode */ } }

export const slotDevice = (slot: number): DeviceId | null => slots[slot] ?? null;
export const slotOf = (dev: DeviceId) => slots.indexOf(dev);
const isLive = (d: DeviceId) => d.startsWith("kb") || connectedPads().includes(Number(d.slice(3)));

/** Every device that can pick, join and play: the assigned, working ones, in slot order. */
export function allDevices(): DeviceId[] {
  return slots.filter((d): d is DeviceId => !!d && isLive(d));
}

/** Devices that can drive menus: the main keyboard always works so nobody gets locked out. */
export function menuDevices(): DeviceId[] {
  return [...new Set<DeviceId>(["kb1", ...allDevices()])];
}

export type SlotMode = "off" | "key" | "cont";
/** Which modes a slot offers. Controller needs one connected that no other player is using. */
export function slotModes(slot: number): { mode: SlotMode; enabled: boolean }[] {
  const mine = slots[slot];
  const free = connectedPads().some((i) => "pad" + i === mine || !slots.includes("pad" + i));
  const out: { mode: SlotMode; enabled: boolean }[] = [];
  if (slot !== 0) out.push({ mode: "off", enabled: true });
  out.push({ mode: "key", enabled: true });
  out.push({ mode: "cont", enabled: free });
  return out;
}
export function slotMode(slot: number): SlotMode {
  const d = slots[slot];
  return !d ? "off" : d.startsWith("kb") ? "key" : "cont";
}

/** Switch a slot. Choosing Controller again moves to the next free controller. */
export function setSlotMode(slot: number, mode: SlotMode) {
  if (!slotModes(slot).some((m) => m.mode === mode && m.enabled)) return;
  const next = slots.slice();
  if (mode === "off") next[slot] = null;
  else if (mode === "key") next[slot] = "kb" + (slot + 1);
  else {
    const usable = connectedPads().filter((i) => "pad" + i === slots[slot] || !slots.includes("pad" + i));
    const cur = usable.indexOf(Number((slots[slot] ?? "").slice(3)));
    next[slot] = "pad" + usable[(cur + 1) % usable.length]; // cur is -1 when not on a pad, which lands on the first
  }
  slots = next;
  saveSlots();
}

export function deviceLabel(dev: DeviceId): string {
  if (dev === "kb1") return "KEYBOARD 1";
  if (/^kb[2-4]$/.test(dev)) return "KEYBOARD " + dev.slice(2);
  return "PAD " + (Number(dev.slice(3)) + 1);
}

// per-device edge detection
const prevDev = new Map<DeviceId, ReturnType<typeof readDevice>>();
const prevKeys = new Map<string, boolean>();
export function devEdges(dev: DeviceId) {
  const cur = readDevice(dev);
  const prev = prevDev.get(dev) ?? cur;
  prevDev.set(dev, cur);
  const e = (k: "shoot" | "pass" | "turbo" | "special" | "start" | "select" | "ok" | "back") => cur[k] && !prev[k];
  const axis = (v: number, pv: number) => (v > 0.6 && pv <= 0.6 ? 1 : v < -0.6 && pv >= -0.6 ? -1 : 0);
  return { cur, ok: e("ok"), back: e("back"), shoot: e("shoot"), pass: e("pass"), turbo: e("turbo"), special: e("special"), start: e("start"), select: e("select"), dx: axis(cur.mx, prev.mx), dz: axis(cur.mz, prev.mz) };
}
export function keyEdge(code: string) {
  const d = isDown(code), p = prevKeys.get(code) ?? false;
  prevKeys.set(code, d);
  return d && !p;
}

