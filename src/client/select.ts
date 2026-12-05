// Front end: the 4-player select screen (reached from Play Now on the menu).
// Top: 8 players in 2 rows of 4. Bottom: 4 cards, one per seat, each with its own colour that also marks
// that seat's cursor in the panel, so up to four people pick at the same time.

import { ARCHETYPES, RATING_LABELS } from "../sim/archetypes";
import { drawPips, menuEdges } from "./ui";
import type { CpuLevel } from "../sim/tuning";
import { sfx, toggleMute } from "./audio";
import { buttonLabel } from "./pad-labels";
import { bindsFor, padInfoOf, allDevices, devEdges, keyEdge, keyName, kbBinds, rumble, slotOf, slotDevice, deviceLabel, type DeviceId } from "./input";
import { DEVICE_COLORS, FONT, TEAMS, lookForCustom, text } from "./render";
import { PLAYERS, type CustomPlayer } from "./roster/index";
import { PlayerSprites } from "./sprites/dunk-sprites.js";

export interface Seat { dev: DeviceId; card: 0 | 1 | 2 | 3; cursor: number; locked: boolean; color: string }
/** Cards 1-2 play for HOJO, cards 3-4 for EHAUS (NBA Jam style: P1 and P2 are teammates). */
export const teamOfCard = (card: number): 0 | 1 => (card < 2 ? 0 : 1);

export const QUARTER_OPTIONS = [60, 120, 180];
export const LEVELS: CpuLevel[] = ["rookie", "pro", "legend"];
export const BS_LEVELS = [{ id: "none", label: "NONE" }, { id: "little", label: "A LITTLE" }, { id: "lot", label: "A LOT" }] as const;
export const front = {
  seats: [] as Seat[],
  quarterIdx: 1,
  levelIdx: 1,
  bsIdx: 1,
  foursOn: 0, // 0 = OFF, 1 = ON
  specialsOn: 1, // 0 = OFF, 1 = ON
  /** Per card: the CPU player chosen for it when no human holds it (index into PLAYERS), or null for a random one. */
  cpuPick: [null, null, null, null] as (number | null)[],
  cpuCursor: 0,
};
/** The first card no human holds and no CPU has been picked for yet. */
export const nextCpuCard = () => ([0, 1, 2, 3] as const).find((c) => !front.seats.some((s) => s.card === c) && front.cpuPick[c] == null) ?? null;
/** The seat whose controls pick the CPU players once it has locked in: the lowest card. */
const picker = () => front.seats.slice().sort((a, b) => a.card - b.card)[0];

/** CPU Demo select: one cursor picks four players in turn; picks 1-2 fill team 1's cards, 3-4 team 2's. */
export const demo = { active: false, picks: [] as number[], cursor: 0 };
export function enterDemoSelect() { demo.active = true; demo.picks = []; demo.cursor = 0; }

const COLS = 4;
const CARD_X = (i: number) => 12 + i * 237;

// ---------- headshots ----------

const heads = new Map<string, HTMLCanvasElement | HTMLImageElement>();
/** The player's portrait if they have one, otherwise the head and shoulders of their in-game sprite. */
function headshot(c: CustomPlayer): HTMLCanvasElement | HTMLImageElement {
  let h = heads.get(c.id);
  if (h) return h;
  if (c.portrait) {
    const img = new Image();
    img.src = c.portrait;
    h = img;
  } else {
    const spr = new PlayerSprites(lookForCustom(c, { main: "#596173", shorts: "#25213a", trim: "#a2aaad" }, false), { scale: 1 });
    const fr = spr.frame("land", Math.PI / 2, 1, { ball: false });
    const cv = document.createElement("canvas");
    cv.width = 44; cv.height = 44;
    const g = cv.getContext("2d")!;
    g.drawImage(fr.canvas, Math.round(22 - fr.ax), 2);
    h = cv;
  }
  heads.set(c.id, h);
  return h;
}
const cardSprites = new Map<string, PlayerSprites>();
for (const c of PLAYERS) if (c.portrait) headshot(c); // start loading the portraits on the login screen so they are there when select opens
/** Forget cached headshots and card sprites after a player is edited. */
export function clearSpriteCaches() {
  for (const [id, h] of heads) if (h instanceof HTMLCanvasElement) heads.delete(id); // drawn headshots follow the edit; portrait images stay loaded
  cardSprites.clear();
}
/** The player's in-game sprite (same look as on court, at full scale) for the join cards. */
function cardSprite(c: CustomPlayer, team: 0 | 1): PlayerSprites {
  const key = c.id + ":" + team;
  let spr = cardSprites.get(key);
  if (!spr) { spr = new PlayerSprites(lookForCustom(c, TEAMS[team]), { scale: 1 }); cardSprites.set(key, spr); }
  return spr;
}

export function drawHead(g: CanvasRenderingContext2D, c: CustomPlayer, x: number, y: number, size: number) {
  if (c.portrait) {
    const h = headshot(c);
    if (h instanceof HTMLImageElement && !h.complete) return;
    g.imageSmoothingEnabled = true;
    g.drawImage(h, x, y, size, size);
    return;
  }
  if (c.placeholder) {
    // silhouette until the real player is built
    const u = size / 44;
    g.fillStyle = "#2c323e"; g.fillRect(x, y, size, size);
    g.fillStyle = "#596173";
    g.beginPath(); g.ellipse(x + 22 * u, y + 17 * u, 9 * u, 10 * u, 0, 0, Math.PI * 2); g.fill();
    g.fillRect(x + 8 * u, y + 30 * u, 28 * u, 14 * u);
    text(g, "?", x + 22 * u, y + 23 * u, "#a2aaad", Math.round(8 * u), "center", false);
    return;
  }
  const h = headshot(c);
  if (h instanceof HTMLImageElement && !h.complete) return;
  g.imageSmoothingEnabled = false;
  g.drawImage(h, x, y, size, size);
}

// ---------- input ----------

function freeCard(): Seat["card"] | null {
  for (const c of [0, 1, 2, 3] as const) if (!front.seats.some((s) => s.card === c)) return c;
  return null;
}
function usedColor(card: number) { return DEVICE_COLORS[card]; }

export function joinSeat(dev: DeviceId, card?: Seat["card"], cursor?: number): Seat | null {
  const slot = slotOf(dev);
  const c = card ?? (slot >= 0 && !front.seats.some((s) => s.card === slot) ? (slot as Seat["card"]) : freeCard());
  if (c == null || front.seats.some((s) => s.dev === dev)) return null;
  const seat: Seat = { dev, card: c, cursor: cursor ?? (c * 2) % PLAYERS.length, locked: false, color: usedColor(c) };
  front.seats.push(seat);
  return seat;
}

export function enterSelect(firstDev: DeviceId) {
  // every player switched on in Controller Settings is already in, no button press needed
  for (const d of allDevices()) joinSeat(d, Math.max(0, slotOf(d)) as Seat["card"]);
  if (!front.seats.length) joinSeat(firstDev, 0, 0);
  for (const s of front.seats) s.locked = false;
}

/** One frame of the demo select. Returns "start" once four players are chosen, or "back" to leave. */
export function updateDemoSelect(): "start" | "back" | null {
  const e = menuEdges();
  if (e.dx || e.dz) {
    const col = demo.cursor % COLS, row = Math.floor(demo.cursor / COLS);
    demo.cursor = Math.min(PLAYERS.length - 1, ((row + e.dz + 2) % 2) * COLS + (col + e.dx + COLS) % COLS);
    sfx.move();
  }
  if (e.ok) {
    if (demo.picks.includes(demo.cursor)) sfx.rim();
    else { demo.picks.push(demo.cursor); sfx.menu(); if (demo.picks.length === 4) return "start"; }
  } else if (e.back) {
    sfx.menu();
    if (demo.picks.length) demo.picks.pop(); else { demo.active = false; return "back"; }
  }
  return null;
}

/** Runs one frame of the player select. Returns "start" to tip off, or "back" to return to the menu. */
export function updateFront(): "start" | "back" | null {
  if (keyEdge("KeyM")) toggleMute();
  const edges = allDevices().map((dev) => ({ dev, e: devEdges(dev) }));

  if (keyEdge("Escape")) { front.seats = []; front.cpuPick = [null, null, null, null]; sfx.menu(); return "back"; }
  let tip = keyEdge("Enter");
  for (const { dev, e } of edges) {
    const seat = front.seats.find((s) => s.dev === dev);
    if (!seat) {
      if ((e.start || e.ok) && joinSeat(dev)) { sfx.menu(); rumble(dev, 0.4, 120); }
      continue;
    }
    if (seat.locked) {
      if (seat === picker()) {
        if (e.dx || e.dz) {
          const col = front.cpuCursor % COLS, row = Math.floor(front.cpuCursor / COLS);
          front.cpuCursor = Math.min(PLAYERS.length - 1, ((row + e.dz + 2) % 2) * COLS + (col + e.dx + COLS) % COLS);
          sfx.move();
        }
        const nc = nextCpuCard();
        if (e.ok && nc != null) { front.cpuPick[nc] = front.cpuCursor; sfx.menu(); continue; }
        if (e.back) {
          const last = ([3, 2, 1, 0] as const).find((c) => front.cpuPick[c] != null && !front.seats.some((q) => q.card === c));
          if (last != null) front.cpuPick[last] = null; else seat.locked = false;
          sfx.menu(); continue;
        }
      } else if (e.back) { seat.locked = false; sfx.menu(); }
      if (e.start || e.ok) tip = true;
      continue;
    }
    if (e.dx || e.dz) {
      const col = seat.cursor % COLS, row = Math.floor(seat.cursor / COLS);
      const nc = (col + e.dx + COLS) % COLS, nr = (row + e.dz + 2) % 2;
      seat.cursor = Math.min(PLAYERS.length - 1, nr * COLS + nc);
      sfx.move();
    }
    if (e.ok) { seat.locked = true; front.cpuCursor = seat.cursor; sfx.menu(); rumble(dev, 0.5, 100); }
    else if (e.back) { front.seats.splice(front.seats.indexOf(seat), 1); sfx.menu(); if (!front.seats.length) return "back"; }
  }
  const ready = front.seats.length > 0 && front.seats.every((s) => s.locked);
  return ready && tip ? "start" : null;
}

// ---------- drawing (960x540, no 2x transform) ----------

export function backdrop(g: CanvasRenderingContext2D) {
  const bg = g.createLinearGradient(0, 0, 0, 540);
  bg.addColorStop(0, "#161a22"); bg.addColorStop(1, "#3a4150");
  g.fillStyle = bg; g.fillRect(0, 0, 960, 540);
  g.fillStyle = "#ffffff08";
  for (let i = 0; i < 12; i++) g.fillRect(0, 60 + i * 40, 960, 18);
}


function drawPanel(g: CanvasRenderingContext2D, t: number) {
  const x0 = 40, y0 = 40, cw = 214, ch = 112, gap = 8;
  PLAYERS.forEach((c, i) => {
    const x = x0 + (i % COLS) * (cw + gap), y = y0 + Math.floor(i / COLS) * (ch + gap);
    g.fillStyle = "#10131acc"; g.fillRect(x, y, cw, ch);
    g.strokeStyle = "#596173"; g.lineWidth = 2; g.strokeRect(x + 1, y + 1, cw - 2, ch - 2);
    const nm = c.name.toUpperCase(); // name on one line above the picture
    text(g, nm, x + cw / 2, y + 22, "#ffffff", Math.min(16, Math.floor((cw - 28) / nm.length)), "center");
    drawHead(g, c, x + (cw - 80) / 2, y + 28, 80);
    if (c.placeholder && !c.portrait) text(g, "COMING SOON", x + cw / 2, y + ch - 6, "#6b7480", 8, "center");
    if (demo.active) {
      const slot = demo.picks.indexOf(i);
      if (slot >= 0) { g.strokeStyle = DEVICE_COLORS[slot]; g.lineWidth = 4; g.strokeRect(x + 2, y + 2, cw - 4, ch - 4); text(g, "P" + (slot + 1), x + cw - 10, y + 18, DEVICE_COLORS[slot], 8, "right"); }
      if (i === demo.cursor) { g.strokeStyle = (t * 4) % 2 < 1.4 ? "#ffffff" : "#ffffff66"; g.lineWidth = 2; g.strokeRect(x + 5, y + 5, cw - 10, ch - 10); }
      return;
    }
    if (picker()?.locked && nextCpuCard() != null && i === front.cpuCursor) { g.strokeStyle = (t * 4) % 2 < 1.4 ? "#ffffff" : "#ffffff66"; g.lineWidth = 3; g.strokeRect(x + 6, y + 6, cw - 12, ch - 12); }
    // every seat on this cell gets its own nested border, so two people on one player both show
    const here = front.seats.filter((s) => s.cursor === i).sort((a, b) => a.card - b.card);
    here.forEach((s, k) => {
      const inset = k * 5;
      const on = s.locked || (t * 4 + s.card) % 2 < 1.4;
      g.strokeStyle = on ? s.color : s.color + "66"; g.lineWidth = 4;
      g.strokeRect(x + 2 + inset, y + 2 + inset, cw - 4 - inset * 2, ch - 4 - inset * 2);
      text(g, "P" + (s.card + 1), x + cw - 10 - inset, y + 18 + inset + k * 2, s.color, 8, "right");
    });
  });
}

function drawCard(g: CanvasRenderingContext2D, card: number, t: number) {
  if (demo.active) {
    const pick = card === demo.picks.length ? demo.cursor : demo.picks[card]; // the next card previews the highlighted player
    drawCardFor(g, card, pick == null ? null : PLAYERS[pick], card < demo.picks.length, t, "", "");
    return;
  }
  const seat = front.seats.find((s) => s.card === card);
  if (!seat) {
    const pick = front.cpuPick[card];
    if (pick != null) { drawCardFor(g, card, PLAYERS[pick], false, t, "", "CPU", true); return; }
    const mine = nextCpuCard() === card && picker()?.locked;
    if (mine) { drawCardFor(g, card, PLAYERS[front.cpuCursor], false, t, "", "PICK A CPU PLAYER", true); return; }
    drawCardFor(g, card, null, false, t, "", "");
    return;
  }
  const pi = seat ? padInfoOf(seat.dev) : null;
  const footer = seat ? (seat.dev.startsWith("pad") ? (pi ? `${buttonLabel(pi.id, pi.mapping, bindsFor(pi.id).shoot[0])}: PICK   ${buttonLabel(pi.id, pi.mapping, bindsFor(pi.id).pass[0])}: LEAVE` : "PICK / LEAVE") : `${keyName(kbBinds(seat.dev).shoot)}: PICK   ${keyName(kbBinds(seat.dev).pass)}: LEAVE`) : "";
  drawCardFor(g, card, seat ? PLAYERS[seat.cursor] : null, !!seat?.locked, t, "", footer, !!seat);
}

/** A card showing a player's dribbling sprite and ratings. Also used under the practice picker. */
export function drawCardFor(g: CanvasRenderingContext2D, card: number, c: CustomPlayer | null, locked: boolean, t: number, emptyMsg: string, footer: string, joined = !!c, at?: { x: number; y: number }) {
  const x = at?.x ?? CARD_X(card), y = at?.y ?? 292, w = 225, h = 214;
  const seat = joined ? { locked } : null;
  const team = TEAMS[teamOfCard(card)];
  const color = DEVICE_COLORS[card];
  g.fillStyle = "#10131add"; g.fillRect(x, y, w, h);
  g.strokeStyle = seat ? color : color + "55"; g.lineWidth = 4; g.strokeRect(x + 2, y + 2, w - 4, h - 4);
  g.fillStyle = team.dark; g.fillRect(x + 6, y + 6, w - 12, 16);
  text(g, `P${card + 1}`, x + 12, y + 19, color, 8);
  text(g, team.name, x + w - 12, y + 19, "#ffffff", 8, "right");
  if (!seat || !c) {
    if (demo.active) { text(g, emptyMsg, x + w / 2, y + 112, "#a2aaad", 16, "center"); return; }
    text(g, "CPU", x + w / 2, y + 112, "#ffffff", 16, "center");
    return;
  }
  const R = { ...ARCHETYPES[c.archetype].ratings, ...c.ratings };
  // left: the in-game player, dribbling in place in this card's team kit
  const fx = demo.active ? x + w / 2 : x + 52, fy = y + 172; // demo cards show just the model, centered
  g.fillStyle = "rgba(0,0,0,0.45)";
  g.beginPath(); g.ellipse(fx, fy, 26, 6, 0, 0, Math.PI * 2); g.fill();
  const fr = cardSprite(c, teamOfCard(card)).frame("idle", Math.PI * 0.35, t + card * 0.13, { ball: true });
  g.imageSmoothingEnabled = false;
  g.drawImage(fr.canvas, Math.round(fx - fr.ax), Math.round(fy - fr.ay));
  // right: name and ratings
  const rx0 = x + 108;
  const nm = c.name.toUpperCase(); // one line across the top of the card, shrinking only if it would overflow
  text(g, nm, x + w / 2, y + 46, "#ffffff", Math.min(16, Math.floor((w - 16) / nm.length)), "center");
  if (!demo.active) RATING_LABELS.forEach(([k, lab], i) => {
    const ry = y + 86 + i * 12;
    text(g, lab, rx0, ry + 7, "#d7dce2", 8, "left", false);
    const v = R[k];
    drawPips(g, rx0 + 30, ry, 12, 8, 2, v, t);
  });
  if (demo.active) return;
  if (seat.locked) {
    g.fillStyle = color; g.fillRect(x + 6, y + h - 28, w - 12, 22);
    text(g, "READY", x + w / 2, y + h - 11, "#0b0918", 16, "center", false);
  } else if (footer) {
    text(g, footer, x + w / 2, y + h - 12, "#d7dce2", 8, "center");
  }
}

export function drawFront(g: CanvasRenderingContext2D, t: number) {
  backdrop(g);
  text(g, demo.active ? "CPU DEMO" : "SELECT YOUR PLAYER", 480, 28, "#7bafd4", 16, "center");
  drawPanel(g, t);
  for (let c = 0; c < 4; c++) drawCard(g, c, t);
  g.fillStyle = "#0b0918"; g.fillRect(456, 380, 48, 36);
  g.strokeStyle = "#ffffff"; g.lineWidth = 2; g.strokeRect(457, 381, 46, 34);
  text(g, "VS", 480, 405, "#ffffff", 16, "center");
  if (demo.active) {
    text(g, "Move to choose, pick to fill the next card   ESC: back", 480, 524, "#a2aaad", 8, "center");
    return;
  }
  const ready = front.seats.length > 0 && front.seats.every((s) => s.locked);
  g.font = `8px ${FONT}`;
  if (ready) text(g, nextCpuCard() != null ? "Pick CPU players or START/ENTER: TIP OFF (rest random)" : "START, SPACE or ENTER: TIP OFF!", 480, 524, (t * 2) % 2 < 1.4 ? "#7bafd4" : "#ffffff", 16, "center");
  else text(g, "Move to choose, pick to lock in   ESC: back", 480, 524, "#a2aaad", 8, "center");
}
