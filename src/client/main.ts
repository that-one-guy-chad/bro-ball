// App shell: front end (select.ts), game loop, pause and final screen.

import { cpuInput, createBrain, devCpuInput, type Brain, type DevCfg } from "../sim/ai";
import { DT, createGame, inShoveArc, dunkRange, dunkTier, greenWindow, hoopDist, shotBreakdown, shoveChance, shoveRangeOf, step } from "../sim/sim";
import { COURT, attackHoopX, scaleHitbox, HITBOX_DEFAULT } from "../sim/tuning";
import type { GameEvent, GameState, Input, PlayerSetup, ShotBreakdown } from "../sim/types";
import { TUNING } from "../sim/tuning";
import { ARCHETYPES, RATING_LABELS, RATING_MAX, simRating, simRatings, type Ratings } from "../sim/archetypes";
import { PLAYERS, playerById, type CustomPlayer } from "./roster/index";
import { crowdPause, crowdResume, crowdStart, crowdStop, crowdSwell, setMusic, sfx, unlockAudio } from "./audio";
import { toggleKeyHelp, updateKeyHelp, type Hint } from "./keyhelp";
import { updateSpeaker } from "./speaker";
import { allDevices, devEdges, endFrame, initKeyboard, kbBinds, keyEdge, keyName, menuDevices, readDevice, rumble, type DeviceId, type KbAction } from "./input";
import { armingKey, clickPadTest, drawPadTest, hoverPadTest, updatePadTest } from "./padtest";
import { BS_LEVELS, LEVELS, drawHead, QUARTER_OPTIONS, demo, drawFront, enterDemoSelect, enterSelect, front, joinSeat, teamOfCard, updateDemoSelect, updateFront } from "./select";
import { drawLogin, resetLogin, updateLogin } from "./login";
import { drawMenu, updateMenu } from "./menu";
import { drawSettings, updateSettings } from "./settings";
import { drawEditor, drawPicker, openEditor, openPicker, updateEditor, updatePicker } from "./edit";
import { LEAGUES, login, logout } from "./league";
import { clickHot, hoverHot } from "./ui";
import { perfFrame, perfTag } from "./perflog";
import { FONT, TEAMS, addShake, rimSparkle, triggerShatter, burst, drawInboundPrompt, drawMeters, hoopScreen, playerScreen, screenOf, prepareSprites, renderGame, setShatterHandler, cineTimeScale, text, type Shout } from "./render";

const canvas = document.getElementById("game") as HTMLCanvasElement;
const g = canvas.getContext("2d")!;
canvas.width = 960;
canvas.height = 540;
g.imageSmoothingEnabled = false;
initKeyboard(window);
function canvasPoint(e: PointerEvent) {
  const r = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - r.left) / (r.width || 1)) * canvas.width,
    y: ((e.clientY - r.top) / (r.height || 1)) * canvas.height,
  };
}
canvas.addEventListener("pointerdown", (e) => {
  window.focus(); canvas.focus(); unlockAudio();
  const p = canvasPoint(e);
  if (screen === "pads") clickPadTest(p.x, p.y);
  else if (CLICKABLE.includes(screen)) clickHot(p.x, p.y);
});
canvas.addEventListener("pointermove", (e) => {
  const p = canvasPoint(e);
  canvas.style.cursor = screen === "pads" ? (hoverPadTest(p.x, p.y) ? "pointer" : "") : CLICKABLE.includes(screen) && hoverHot(p.x, p.y) ? "pointer" : "";
});
window.addEventListener("keydown", () => unlockAudio());
// iOS only lets audio start from touchend/click (not pointerdown), so unlock there as well
window.addEventListener("touchend", () => unlockAudio(), { passive: true });
window.addEventListener("click", () => unlockAudio());

// ---------- front end and game state ----------

// "login" = pick a league and enter its PIN; "menu" = Game Start screen; "pick" = choose a player (Edit Player, Practice); "edit" = Edit Player;
// "lobby" = 4-player select for Play Now (select.ts); "quarter" = stats between quarters
type Screen = "login" | "menu" | "pick" | "edit" | "lobby" | "settings" | "pads" | "loading" | "game" | "paused" | "quarter" | "over";
const CLICKABLE: Screen[] = ["login", "menu", "pick", "edit", "settings"];
let pickFor: "edit" | "practice" = "edit";
// Skip the login screen and sign straight into the first league in league.ts. Set to false to pick a league and type its PIN.
const AUTO_LOGIN = true;
if (AUTO_LOGIN) login(LEAGUES[0].id, LEAGUES[0].pin);
let screen: Screen = AUTO_LOGIN ? "menu" : "login";
let st: GameState | null = null;
let brains: Brain[] = [];
let seatOf: ({ dev: DeviceId; color: string } | null)[] = [];
let shout: Shout | null = null;
let netT: [number, number] = [9, 9];
let rimT: [number, number] = [9, 9];
let cheer = 0;
let devMode = false;
let demoMode = false;
let loadU = 0;

/** Bakes the player sprites behind a loading bar, then drops into the game. */
function beginLoading(then: () => void) {
  screen = "loading";
  loadU = 0;
  const game = st;
  prepareSprites(st!, (u) => { loadU = u; }).then(() => { if (st === game && screen === "loading") { screen = "game"; then(); } });
}

/** The character's name (Tank, Hoss...), not the P1/CPU slot label. */
const charName = (p: { name: string; custom?: string }) => (PLAYERS.find((c) => c.id === p.custom)?.name ?? p.name).toUpperCase();

const setupFor = (c: CustomPlayer, name: string, team: 0 | 1, human: boolean, look: number): PlayerSetup =>
  ({ name, team, archetype: c.archetype, human, look, custom: c.id, ratings: c.ratings });

function startGame() {
  const seed = (Date.now() & 0x7fffffff) || 1;
  let r = seed;
  const rnd = () => ((r = (r * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const setups: PlayerSetup[] = [];
  seatOf = [];
  // CPU players fill the empty cards with players nobody picked
  const picked = new Set(front.seats.map((s) => PLAYERS[s.cursor].id));
  for (const card of [0, 1, 2, 3]) if (!front.seats.some((s) => s.card === card) && front.cpuPick[card] != null) picked.add(PLAYERS[front.cpuPick[card]!].id);
  const pool = PLAYERS.filter((c) => !picked.has(c.id));
  for (const card of [0, 1, 2, 3] as const) {
    const team = teamOfCard(card);
    const seat = front.seats.find((s) => s.card === card);
    if (seat) {
      setups.push(setupFor(PLAYERS[seat.cursor], "P" + (card + 1), team, true, card));
      seatOf.push(seat);
    } else if (front.cpuPick[card] != null) {
      setups.push(setupFor(PLAYERS[front.cpuPick[card]!], "CPU", team, false, card));
      seatOf.push(null);
    } else {
      const c = pool.length ? pool.splice(Math.floor(rnd() * pool.length), 1)[0] : PLAYERS[Math.floor(rnd() * PLAYERS.length)];
      setups.push(setupFor(c, "CPU", team, false, card));
      seatOf.push(null);
    }
  }
  devMode = false;
  demoMode = false;
  st = createGame(setups, { quarterSeconds: QUARTER_OPTIONS[front.quarterIdx], quarters: 4, cpuLevel: LEVELS[front.levelIdx], bs: BS_LEVELS[front.bsIdx].id, fours: front.foursOn === 1, specials: front.specialsOn === 1, seed });
  brains = st.players.map((p) => createBrain(p.id + seed));
  beginLoading(() => { sfx.start(); crowdStart(); });
}

/** Demo mode: four chosen CPU players play a complete 2-on-2 game; the first two picks are team 1. Always 1-minute quarters and BS "a little" (ratings are evened out). */
function startDemo(picks: number[]) {
  const seed = (Date.now() & 0x7fffffff) || 1;
  const setups: PlayerSetup[] = [];
  for (const card of [0, 1, 2, 3] as const) {
    const c = PLAYERS[picks[card]];
    // demos only: every rating 4, except one random 5 and one random 3 so the matchups stay balanced (Rocky: two 5s, no 3)
    const keys = RATING_LABELS.map(([k]) => k).sort(() => Math.random() - 0.5);
    const ratings = Object.fromEntries(RATING_LABELS.map(([k]) => [k, 4])) as unknown as Ratings;
    ratings[keys[0]] = 5; ratings[keys[1]] = 3;
    if (c.id === "rocky") ratings[keys[1]] = 5; // Rocky gets two 5s and no 3 for a slight edge
    setups.push({ ...setupFor(c, c.name, teamOfCard(card), false, card), ratings });
  }
  seatOf = [null, null, null, null];
  devMode = false;
  demoMode = true;
  st = createGame(setups, { quarterSeconds: 60, quarters: 4, cpuLevel: LEVELS[front.levelIdx], bs: "little", fours: front.foursOn === 1, specials: front.specialsOn === 1, seed });
  brains = st.players.map((p) => createBrain(p.id + seed));
  beginLoading(() => { shout = { text: "DEMO MODE", color: "#4ef0c8", t: 1.5 }; sfx.start(); crowdStart(); });
}

/** Practice (dev mode): just you on the court, no clock, no shot clock. Keyboard or any controller drives the player. */
let devC: CustomPlayer | null = null;
/** Session-only overrides of the dev player's ratings (1-5). They live on the sim player, never on the saved roster player. */
const devStats: Partial<Ratings> = {};
function applyDevStats() {
  const p = st?.players[0];
  if (p) for (const [k, v] of Object.entries(devStats)) p.r[k as keyof Ratings] = simRating(v);
}
let devCpu = false;
const devCfg: DevCfg = { stationary: true, shoot: "off", defend: false };

function startDev(c: CustomPlayer, withCpu = false) {
  if (devC?.id !== c.id) for (const k in devStats) delete devStats[k as keyof Ratings]; // a different player starts from their own stats
  devC = c; devCpu = withCpu;
  const setups = [setupFor(c, "DEV", 0, true, 7)];
  if (withCpu) setups.push(setupFor(PLAYERS.find((q) => q.id !== c.id) ?? c, "CPU", 1, false, 3));
  st = createGame(setups, { quarterSeconds: 9999, quarters: 4, cpuLevel: "pro", seed: 1, dev: true });
  seatOf = [{ dev: "kb1", color: "#ff5470" }];
  brains = st.players.map((p) => createBrain(p.id + 1));
  applyDevStats();
  devMode = true;
  demoMode = false;
  beginLoading(() => { shout = { text: "DEV MODE", color: "#4ef0c8", t: 1.2 }; sfx.start(); crowdStart(); placeDevCpu(); syncCpuBox(); syncStatsBox(); });
}

/** Stand the practice dummy where its job needs it: at its own 3 or dunk spot, or guarding the hoop you attack. */
function placeDevCpu() {
  const p = st?.players[1];
  if (!p) return;
  const own = attackHoopX(1), dir = own < 47 ? 1 : -1;
  p.x = devCfg.shoot === "three" ? own + dir * 24.5 : devCfg.shoot === "dunk" ? own + dir * 6 : devCfg.defend ? COURT.length - COURT.hoopInset - 7 : 70;
  p.z = COURT.hoopZ; p.y = 0; p.vx = p.vy = p.vz = 0; p.airborne = false; p.dunk = null; p.hasShotInAir = false; p.knockdown = 0; p.stun = 0;
  p.facing = devCfg.shoot === "off" ? 1 : -1;
}

function devInput(): Input {
  const all = menuDevices().map(readDevice);
  const mx = all.reduce((a, d) => (Math.abs(d.mx) > Math.abs(a) ? d.mx : a), 0);
  const mz = all.reduce((a, d) => (Math.abs(d.mz) > Math.abs(a) ? d.mz : a), 0);
  return { mx, mz, turbo: all.some((d) => d.turbo), pass: all.some((d) => d.pass), shoot: all.some((d) => d.shoot), special: all.some((d) => d.special) };
}

const devCol = document.createElement("div");
// dev controls live in a bar above the court: hitboxes left, stats in the middle, scale + CPU right
const DEV_TOP_H = 104;
const devTop = document.createElement("div");
devTop.style.cssText = `position:fixed;left:0;right:0;top:0;height:${DEV_TOP_H}px;box-sizing:border-box;padding:6px 12px;background:#0b0918;z-index:10;display:none;flex-direction:row;align-items:center;justify-content:space-between;gap:12px;overflow:hidden`;
document.body.appendChild(devTop);
const devLeft = document.createElement("div"); devLeft.style.cssText = "flex:1;display:flex;justify-content:flex-start";
const devMid = document.createElement("div"); devMid.style.cssText = "display:flex;justify-content:center";
devCol.style.cssText = "flex:1;display:flex;flex-direction:row;gap:6px;align-items:flex-start;justify-content:flex-end";
devTop.append(devLeft, devMid, devCol);

const cpuBox = document.createElement("div");
cpuBox.style.cssText = "display:none;padding:6px 10px;background:#0b0918e6;color:#fff;font:12px monospace;border-radius:4px;line-height:1.9";
cpuBox.innerHTML = `<button data-k="add" style="font:12px monospace;width:100%;white-space:nowrap"></button>
<div data-k="opts" style="display:grid;grid-template-columns:auto auto;column-gap:14px;white-space:nowrap"><label><input type="checkbox" data-k="stat"> STATIONARY</label>
<span>SHOOT <select data-k="shoot" style="font:12px monospace"><option value="off">OFF</option><option value="three">3s</option><option value="dunk">DUNKS</option></select></span>
<label><input type="checkbox" data-k="def"> DEFEND YOU</label></div>`;
devCol.appendChild(cpuBox);
const cpuEl = (k: string) => cpuBox.querySelector(`[data-k="${k}"]`) as any; // eslint-disable-line @typescript-eslint/no-explicit-any
function syncCpuBox() {
  cpuEl("add").textContent = devCpu ? "REMOVE CPU" : "ADD CPU";
  cpuEl("opts").style.display = devCpu ? "grid" : "none";
  cpuEl("stat").checked = devCfg.stationary; cpuEl("shoot").value = devCfg.shoot; cpuEl("def").checked = devCfg.defend;
}
cpuEl("add").addEventListener("click", () => { cpuEl("add").blur(); if (devC) startDev(devC, !devCpu); });
const cpuChanged = () => {
  devCfg.stationary = cpuEl("stat").checked; devCfg.shoot = cpuEl("shoot").value as DevCfg["shoot"]; devCfg.defend = cpuEl("def").checked;
  (document.activeElement as HTMLElement | null)?.blur();
  placeDevCpu();
};
for (const k of ["stat", "shoot", "def"]) cpuEl(k).addEventListener("change", cpuChanged);
syncCpuBox();

// STATS: sliders for the dev player's ratings, for this session only
const statsBox = document.createElement("div");
statsBox.style.cssText = "display:none;padding:6px 10px;background:#0b0918e6;color:#fff;font:12px monospace;border-radius:4px;line-height:1.7";
statsBox.innerHTML = `STATS (this session only) <button data-k="reset" style="font:12px monospace;margin-left:8px">RESET</button><div style="display:grid;grid-template-columns:repeat(4,auto);column-gap:14px">${RATING_LABELS.map(([k, lab]) => `<div style="white-space:nowrap">${lab} <input type="range" data-r="${k}" min="1" max="${RATING_MAX}" step="1" style="width:80px;vertical-align:middle"> <b data-v="${k}"></b></div>`).join("")}</div>`;
devMid.appendChild(statsBox);
const jumpRow = document.createElement("div");
jumpRow.style.cssText = "margin-top:2px;white-space:nowrap";
jumpRow.innerHTML = `JUMP <input type="range" data-j="blockJumpVy" min="8" max="24" step="0.25" style="width:110px;vertical-align:middle"> <b data-jv="blockJumpVy"></b> &nbsp; TURBO JUMP + <input type="range" data-j="jumpTurboVy" min="0" max="10" step="0.25" style="width:110px;vertical-align:middle"> <b data-jv="jumpTurboVy"></b>`;
statsBox.appendChild(jumpRow);
jumpRow.querySelectorAll<HTMLInputElement>("input[data-j]").forEach((sl) => {
  const k = sl.dataset.j as "blockJumpVy" | "jumpTurboVy", lab = jumpRow.querySelector(`[data-jv="${k}"]`) as HTMLElement;
  const show = () => { sl.value = String(TUNING[k]); lab.textContent = `${TUNING[k].toFixed(2)} (${(TUNING[k] ** 2 / (2 * TUNING.gravity)).toFixed(1)} ft)`; };
  show();
  sl.addEventListener("input", () => { TUNING[k] = +sl.value; show(); });
  sl.addEventListener("change", () => sl.blur());
});
const baseRating = (k: keyof Ratings): number => devC ? (({ ...ARCHETYPES[devC.archetype].ratings, ...devC.ratings }) as Ratings)[k] : 3;
function syncStatsBox() {
  for (const [k] of RATING_LABELS) {
    const v = devStats[k] ?? baseRating(k);
    (statsBox.querySelector(`[data-r="${k}"]`) as HTMLInputElement).value = String(v);
    (statsBox.querySelector(`[data-v="${k}"]`) as HTMLElement).textContent = String(v);
  }
}
statsBox.querySelectorAll<HTMLInputElement>("input[data-r]").forEach((sl) => {
  sl.addEventListener("input", () => {
    const k = sl.dataset.r as keyof Ratings;
    devStats[k] = +sl.value; applyDevStats();
    (statsBox.querySelector(`[data-v="${k}"]`) as HTMLElement).textContent = sl.value;
  });
  sl.addEventListener("change", () => sl.blur());
});
(statsBox.querySelector('[data-k="reset"]') as HTMLButtonElement).addEventListener("click", (e) => {
  (e.target as HTMLElement).blur();
  for (const k in devStats) delete devStats[k as keyof Ratings];
  if (st && devC) st.players[0].r = simRatings({ ...ARCHETYPES[devC.archetype].ratings, ...devC.ratings });
  syncStatsBox();
});

// dev-only overlays for the shove circle, dunk zones and block bubbles
const hit = { shove: false, dunks: false, block: false };
const hitBox = document.createElement("div");
hitBox.style.cssText = "display:none;padding:6px 10px;background:#0b0918e6;color:#fff;font:12px monospace;border-radius:4px;line-height:1.6";
hitBox.innerHTML = `HITBOXES<br>${(["shove", "dunks", "block"] as const).map((k) => `<label><input type="checkbox" data-h="${k}"> ${k.toUpperCase()}</label><span data-s="${k}" style="display:none"> <input type="range" min="0.25" max="3" step="0.05" value="${HITBOX_DEFAULT[k]}" style="width:110px;vertical-align:middle"> <b>${HITBOX_DEFAULT[k].toFixed(2)}</b>x</span>`).join("<br>")}`;
devLeft.appendChild(hitBox);
// a ticked box shows a slider that scales the real range (sim and overlay), so you can play with different values
hitBox.querySelectorAll<HTMLInputElement>("input[data-h]").forEach((el) => el.addEventListener("change", () => {
  const k = el.dataset.h as keyof typeof hit;
  hit[k] = el.checked;
  const row = hitBox.querySelector(`[data-s="${k}"]`) as HTMLElement;
  row.style.display = el.checked ? "inline" : "none";
  if (!el.checked) { // unticking puts the real range back to normal
    const sl = row.querySelector("input")!; const d = HITBOX_DEFAULT[k]; sl.value = String(d); row.querySelector("b")!.textContent = d.toFixed(2); scaleHitbox(k, d);
  }
  el.blur();
}));
hitBox.querySelectorAll<HTMLElement>("[data-s]").forEach((row) => {
  const sl = row.querySelector("input")!, val = row.querySelector("b")!;
  sl.addEventListener("input", () => { scaleHitbox(row.dataset.s as keyof typeof hit, +sl.value); val.textContent = (+sl.value).toFixed(2); });
  sl.addEventListener("change", () => sl.blur());
});

/** A world-space circle on the floor (or at a height) as a screen polygon. */
function worldCircle(g: CanvasRenderingContext2D, x: number, y: number, z: number, r: number, fill: string, stroke: string, dash = false) {
  g.beginPath();
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * Math.PI * 2, s = screenOf(x + Math.cos(a) * r, y, z + Math.sin(a) * r);
    i ? g.lineTo(s.x, s.y) : g.moveTo(s.x, s.y);
  }
  g.closePath();
  if (fill) { g.fillStyle = fill; g.fill(); }
  g.strokeStyle = stroke; g.lineWidth = 1; g.setLineDash(dash ? [3, 2] : []); g.stroke(); g.setLineDash([]);
}

function drawHitboxes(g: CanvasRenderingContext2D, s: GameState) {
  const me = s.players[0];
  if (hit.shove) {
    // a half circle: the 180 degrees each player is facing
    for (const p of s.players) {
      const near = s.players.some((o) => o.team !== p.team && o.knockdown <= 0 && inShoveArc(p, o) && Math.hypot(o.x - p.x, o.z - p.z) <= shoveRangeOf(p));
      g.beginPath();
      const c = screenOf(p.x, 0, p.z); g.moveTo(c.x, c.y);
      for (let i = 0; i <= 32; i++) {
        const a = p.aim - Math.PI / 2 + (i / 32) * Math.PI, q = screenOf(p.x + Math.cos(a) * shoveRangeOf(p), 0, p.z + Math.sin(a) * shoveRangeOf(p));
        g.lineTo(q.x, q.y);
      }
      g.closePath();
      g.fillStyle = near ? "#ff3b3b44" : "#ff9a3c22"; g.fill();
      g.strokeStyle = near ? "#ff3b3b" : "#ff9a3c"; g.lineWidth = 1; g.stroke();
    }
  }
  if (hit.dunks) {
    // tier by floor spot for your player: with turbo (filled) and the no-turbo reach (dashed ring)
    const hx = attackHoopX(me.team), hz = COURT.hoopZ, R = dunkRange(me, true), c = 1.5;
    const col = ["", "#5dff8a", "#ffd23f", "#ff6a1a"];
    for (let x = hx - R; x < hx + R; x += c) for (let z = hz - R; z < hz + R; z += c) {
      const d = Math.hypot(x + c / 2 - hx, z + c / 2 - hz);
      if (d > R || d < 1) continue;
      const tier = dunkTier(me, true, d);
      const q = [screenOf(x, 0, z), screenOf(x + c, 0, z), screenOf(x + c, 0, z + c), screenOf(x, 0, z + c)];
      g.beginPath(); q.forEach((v, i) => (i ? g.lineTo(v.x, v.y) : g.moveTo(v.x, v.y))); g.closePath();
      g.fillStyle = col[tier] + "55"; g.fill();
    }
    worldCircle(g, hx, 0, hz, dunkRange(me, false), "", "#ffffff", true);
    const lg = screenOf(hx, 0, hz + R + 1);
    text(g, "DUNK ZONES  green=lvl1  yellow=lvl2  orange=lvl3 (turbo)  dashed=no-turbo reach", lg.x, lg.y, "#ffffff", 4, "center");
  }
  if (hit.block) {
    for (const p of s.players) {
      if (!p.airborne || p.hasShotInAir || p.dunk || p.knockdown > 0) continue; // only while someone is up for a block
      const hy = p.y + 7.4;
      const reach = TUNING.blockReach + p.r.blk * TUNING.blockReachPerPoint;
      const lateReach = TUNING.lateBlockReach + p.r.blk * TUNING.blockReachPerPoint;
      const c0 = screenOf(p.x, hy, p.z);
      const ell = (r: number, fill: string, stroke: string, dash = false) => {
        const rx = Math.abs(screenOf(p.x + r, hy, p.z).x - c0.x), ry = Math.abs(screenOf(p.x, hy + r, p.z).y - c0.y);
        g.beginPath(); g.ellipse(c0.x, c0.y, rx, ry, 0, 0, Math.PI * 2);
        if (fill) { g.fillStyle = fill; g.fill(); }
        g.strokeStyle = stroke; g.lineWidth = 1; g.setLineDash(dash ? [3, 2] : []); g.stroke(); g.setLineDash([]);
      };
      ell(lateReach, "", "#9fe8ff", true); // late block on a falling three
      ell(reach, "#4ef0c844", "#4ef0c8"); // block on a shot just after release
      worldCircle(g, p.x, 0, p.z, TUNING.dunkBlockRadius, "#6a8cff22", "#6a8cff", true); // dunk block: dunker within this of you
    }
  }
}

function updateDevKeys() {
  const s = st!, p = s.players[0];
  if (keyEdge("KeyR")) {
    p.x = 60; p.z = 25; p.y = 0; p.vx = p.vz = p.vy = 0; p.airborne = false; p.dunk = null; p.hasShotInAir = false;
    s.phase = "play"; s.ball.state = "held"; s.ball.holder = 0; s.ball.flight = null; p.turbo = TUNING.turboMax;
  }
  if (keyEdge("KeyF")) { p.onFire = !p.onFire; p.fireShots = 0; shout = { text: p.onFire ? "ON FIRE" : "FIRE OFF", color: "#ff6a1a", t: 1 }; }
}

function fmtBreak(br: ShotBreakdown): string {
  const zone = br.zone === "four" ? "4PT" : br.zone === "three" ? "3PT" : br.zone === "mid" ? "MID" : "LAYUP";
  const parts = [`${zone} ${(br.base * 100).toFixed(0)}%`, `rating x${br.rating.toFixed(2)}`];
  if (br.deep < 1) parts.push(`deep x${br.deep.toFixed(2)}`);
  parts.push(`defense x${br.contest.toFixed(2)}`);
  if (br.timing !== 1) parts.push(`${br.green ? "GREEN" : "meter"} x${br.timing.toFixed(2)}`);
  if (br.fire) parts.push(`fire +${(br.fire * 100).toFixed(0)}`);
  return `${parts.join("  ")}  = ${(br.chance * 100).toFixed(0)}%`;
}

const DEV_PANEL_H = 132;
const devPanel = document.createElement("div");
devPanel.style.cssText = `position:fixed;left:0;right:0;bottom:0;height:${DEV_PANEL_H}px;box-sizing:border-box;padding:8px 14px;background:#0b0918;color:#fff;font:12px/1.55 monospace;white-space:pre;overflow:hidden;z-index:9;display:none;border-bottom:1px solid #4a5f82`;
document.body.appendChild(devPanel);
const devLines: HTMLDivElement[] = [];

/** The calculation readout lives in the page's black space under the court, so it never covers the action. */
function drawDevPanel() {
  const s = st!, p = s.players[0];
  const speed = Math.hypot(p.vx, p.vz);
  const d = hoopDist(p);
  const dr = dunkRange(p, p.input.turbo);
  const gw = greenWindow(p);
  const ls = p.lastShot;
  const rows: [string, string][] = [];
  rows.push([`SPEED ${speed.toFixed(1)} ft/s   TURBO ${p.turbo.toFixed(0)}${p.input.turbo ? " (ON)" : ""}   X ${p.x.toFixed(1)}  Z ${p.z.toFixed(1)}  HEIGHT ${p.y.toFixed(1)}   ${p.action.toUpperCase()}`, "#ffffff"]);
  rows.push([`RIM ${d.toFixed(1)} ft   DUNK RANGE ${dr.toFixed(1)}${d <= dr ? " (DUNK!)" : ""}   GREEN ZONE ${(100 * (1 - gw.lo)).toFixed(0)}% of meter${ls ? `   LAST RELEASE ${(ls.fill * 100).toFixed(0)}% ${ls.green ? "GREEN" : ls.fill < ls.lo ? "EARLY" : "LATE"}` : ""}`, d <= dr ? "#ffd23f" : "#cfcbe8"]);
  // what a jumper would be right now: before the meter, and with a green release
  const now = shotBreakdown(s, p);
  const nowGreen = shotBreakdown(s, p, p.x, p.z, TUNING.greenMult, true);
  rows.push([`SHOT NOW  ${fmtBreak(now)}   (green release: ${(nowGreen.chance * 100).toFixed(0)}%)`, "#5dff8a"]);
  rows.push([p.lastBreak ? `LAST SHOT ${fmtBreak(p.lastBreak)}` : "LAST SHOT  take a jumper to see its full math here", "#ffd23f"]);
  // shove odds against the nearest other player on the floor
  let near: typeof p | undefined, nd = Infinity;
  for (const o of s.players) if (o.team !== p.team && o.knockdown <= 0) { const od = Math.hypot(o.x - p.x, o.z - p.z); if (od < nd) { nd = od; near = o; } }
  const inRange = near && nd <= shoveRangeOf(p) && inShoveArc(p, near);
  rows.push([near ? `SHOVE ${near.name}  ${nd.toFixed(1)} ft${inRange ? "" : !inShoveArc(p, near) ? " (behind you)" : " (out of range, " + shoveRangeOf(p).toFixed(1) + " ft)"}  = ${(shoveChance(p, near, Math.min(nd, shoveRangeOf(p))) * 100).toFixed(0)}% success` : "SHOVE  no other player on the floor (ADD CPU, top right)", inRange ? "#ff9a3c" : "#8a86a8"]);
  rows.push(["R: reset ball   F: on fire   ESC then Q: back to the menu", "#8a86a8"]);
  rows.forEach(([t, c], i) => {
    const el = devLines[i] ?? (devLines[i] = devPanel.appendChild(document.createElement("div")));
    if (el.textContent !== t) el.textContent = t;
    el.style.color = c;
  });
}

// ---------- game ----------

function gatherInputs(): Input[] {
  if (devMode) return st!.players.map((p) => (p.id === 0 ? devInput() : devCpuInput(st!, p, brains[p.id], devCfg)));
  return st!.players.map((p) => {
    const seat = seatOf[p.id];
    if (seat) { const d = readDevice(seat.dev); return { mx: d.mx, mz: d.mz, turbo: d.turbo, pass: d.pass, shoot: d.shoot, special: d.special }; }
    return cpuInput(st!, p, brains[p.id], st!.settings.cpuLevel);
  });
}

const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

function onEvent(e: GameEvent) {
  const s = st!;
  const say = (t: string, color = "#ffd23f") => { shout = { text: t, color, t: 1.4 }; };
  const buzz = (id: number, str: number, ms: number) => { const seat = seatOf[id]; if (seat) rumble(seat.dev, str, ms); };
  switch (e.type) {
    case "score": {
      const team = TEAMS[e.team];
      netT[e.team] = 0;
      rimSparkle(e.team, !!s.players[e.player]?.onFire);
      const h = hoopScreen(e.team);
      if (e.kind === "dunk") {
        rimT[e.team] = 0;
        sfx.dunk(); addShake(8); cheer = 1.5; crowdSwell("dunk");
        burst(h.x, h.y, 26, [team.trim, team.main, "#ffffff"]);
        if (!e.special) say(pick(["SLAMMA JAMMA!", "JAM CITY!", "BOOM! RIM CHECK!", "POSTERIZED!"]), team.trim);
        buzz(e.player, 1, 250);
      } else {
        sfx.swish();
        if (e.kind !== "four" && e.kind !== "three") crowdSwell("two");
        if (e.kind === "four") { cheer = 2; crowdSwell("three"); say(pick(["FOUR POINTS!", "FROM THE PARKING LOT!", "WAY DOWNTOWN!"]), "#ffd23f"); burst(h.x, h.y, 20, ["#ffd23f", "#ffffff", team.trim]); }
        if (e.kind === "three") { cheer = 1; crowdSwell("three"); say(pick(["FROM DOWNTOWN!", "SPLASH!", "BANG! THREE!"]), team.trim); burst(h.x, h.y, 12, ["#ffffff", team.trim]); }
      }
      if (e.buzzer) say("AT THE BUZZER!", "#ffffff");
      break;
    }
    case "specReady": if (seatOf[e.player]) sfx.green(); break;
    case "rim": sfx.rim(); break;
    case "bounce": sfx.bounce(e.v); break;
    case "dribble": sfx.dribble(e.speed); break;
    case "block": sfx.block(); addShake(e.late ? 7 : 4); cheer = e.late ? 2 : 1; crowdSwell("block"); if (e.late) shout = { text: "ROBBED!", color: "#ff3b3b", t: 1.6, flash: true }; else say(pick(["REJECTED!", "GET THAT OUT!", "DENIED!"]), "#4ef0c8"); buzz(e.player, 0.7, 150); break;
    case "special": {
      addShake(5); sfx.dunk();
      break;
    }
    case "specialBeat": {
      const O = playerScreen(e.opp), A = playerScreen(e.player);
      if (e.name === "stomp") { sfx.block(); addShake(8); if (O) burst(O.x, O.top + 6, 14, ["#ffffff", "#ffd23f"]); }
      else if (e.name === "board") { sfx.rim(); addShake(4); }
      else if (e.name === "catch") { if (A) burst(A.x, A.top + 10, 8, ["#ffffff", "#ffd23f"]); }
      else if (e.name === "slam") { addShake(9); triggerShatter(st!.players[e.player].team, e.player); }
      break;
    }
    case "steal": sfx.steal(); say("PICKPOCKET!", "#4ef0c8"); buzz(e.victim, 0.5, 120); break;
    case "shove": sfx.shove(); addShake(3); buzz(e.victim, 0.9, 200); buzz(e.player, 0.4, 100); break;
    case "pass": sfx.pass(); break;
    case "shot": if (e.green && seatOf[e.player]) sfx.green(); break;
    case "onFire": sfx.fire(); say(`${charName(s.players[e.player])} IS ON FIRE!`, "#ff6a1a"); break;
    case "heatingUp": say(`${charName(s.players[e.player])} IS HEATING UP!`, "#ff9a3c"); break;
    case "fireOut": break;
    case "shotClock": sfx.buzzer(); say("SHOT CLOCK!", "#e2452b"); break;
    case "buzzer": sfx.buzzer(); break;
    case "quarterStart": if (e.quarter > 1) say(e.quarter > s.settings.quarters ? "OVERTIME!" : `QUARTER ${e.quarter}`, "#ffffff"); break;
    case "tipCount": if (e.n > 0) { shout = { text: String(e.n), color: "#ffffff", t: 0.9 }; sfx.menu(); } else { shout = { text: "GO!", color: "#ffd23f", t: 1.2 }; sfx.start(); } break;
    case "tip": sfx.block(); addShake(3); break;
    case "gameOver": screen = "over"; overT = 0; cheer = 2; crowdSwell("gameOver"); break;
  }
}

let overT = 0;

setShatterHandler((team, player) => {
  cheer = 2.5; sfx.block(); crowdSwell("shatter");
  const seat = seatOf[player]; if (seat) rumble(seat.dev, 1, 400);
  void team;
});

let lastTick = 99, lastShotTick = 99;
function updateGame() {
  const s = st!;
  step(s, gatherInputs());
  for (const e of s.events) onEvent(e);
  s.events.length = 0;
  // beep once per second as the game clock or shot clock runs under 5s (one beep even if both tick)
  const cs = Math.ceil(s.clock), ss = Math.ceil(s.shotClock);
  const gameTick = s.clock > 0 && s.clock <= 5 && cs !== lastTick;
  const shotTick = s.shotClock > 0 && s.shotClock <= 5 && ss !== lastShotTick;
  if (!s.settings.dev && s.clockRunning && (gameTick || shotTick)) sfx.tick();
  lastTick = s.clockRunning ? cs : 99;
  lastShotTick = s.clockRunning ? ss : 99;
  // the last break of a decided game goes straight to the final screen
  const decided = s.quarter >= s.settings.quarters && s.score[0] !== s.score[1];
  if (screen === "game" && s.phase === "break" && !s.settings.dev && !decided) { screen = "quarter"; quarterT = 0; crowdPause(); }
}

let quarterT = 0;

/** Between quarters: any Start button or Enter skips the rest of the break and tips off the next quarter. */
function updateQuarterBreak(dt: number) {
  quarterT += dt;
  let go = keyEdge("Enter");
  for (const seat of front.seats) if (seat.dev.startsWith("pad") && devEdges(seat.dev).start) go = true;
  if (demoMode && quarterT > 6) go = true; // the CPU demo rolls through the breaks on its own
  if (go && (quarterT > 0.8 || demoMode)) { st!.phaseT = TUNING.quarterBreak; screen = "game"; crowdResume(); }
}
function pausePressed(): boolean {
  let p = keyEdge("Escape") || keyEdge("KeyP");
  for (const seat of front.seats) if (seat.dev.startsWith("pad") && devEdges(seat.dev).start) p = true;
  return p;
}

// ---------- drawing outside the court ----------

function drawOverlay(title: string, lines: [string, string][], footer: string) {
  g.fillStyle = "#0b0918dd"; g.fillRect(140, 120, 680, 300);
  g.strokeStyle = "#7bafd4"; g.lineWidth = 2; g.strokeRect(141, 121, 678, 298);
  text(g, title, 480, 170, "#7bafd4", 24, "center");
  lines.forEach(([s, c], i) => text(g, s, 480, 210 + i * 22, c, i === 0 ? 16 : 8, "center"));
  text(g, footer, 480, 400, "#ffffff", 8, "center");
}

/** A rainbow stroke that slides through the hues, like a rating of 5. */
function rainbowStroke(x: number, y: number, w: number, h: number, lw: number) {
  const gr = g.createLinearGradient(x, y, x + w, y + h);
  for (let i = 0; i <= 6; i++) gr.addColorStop(i / 6, `hsl(${Math.round((t * 140 + i * 60) % 360)} 100% 62%)`);
  g.strokeStyle = gr; g.lineWidth = lw; g.strokeRect(x + lw / 2, y + lw / 2, w - lw, h - lw);
}

/** The stat cards shared by the quarter breaks and the final screen. mvp gets a title and a rainbow border. */
function drawStatCards(title: string, sub: string, footer: string, mvp = -1) {
  const s = st!;
  g.fillStyle = "#0b0918e6"; g.fillRect(40, 40, 880, 460);
  g.strokeStyle = "#7bafd4"; g.lineWidth = 2; g.strokeRect(41, 41, 878, 458);
  text(g, title, 480, 84, "#7bafd4", 24, "center");
  text(g, sub, 480, 114, "#ffffff", 16, "center");
  const n = s.players.length, cw = 196, gap = 14;
  const x0 = 480 - (n * cw + (n - 1) * gap) / 2;
  s.players.forEach((p, i) => {
    const x = x0 + i * (cw + gap), y = 166, h = 292;
    const team = TEAMS[p.team];
    const seat = seatOf[p.id];
    const c = playerById(p.custom);
    g.fillStyle = "#16112a"; g.fillRect(x, y, cw, h);
    if (p.id === mvp) { rainbowStroke(x, y, cw, h, 4); text(g, "MVP", x + cw / 2, y - 8, `hsl(${Math.round((t * 140) % 360)} 100% 62%)`, 16, "center"); }
    else { g.strokeStyle = seat ? seat.color : "#3a3550"; g.lineWidth = 3; g.strokeRect(x + 1.5, y + 1.5, cw - 3, h - 3); }
    g.fillStyle = team.dark; g.fillRect(x + 5, y + 5, cw - 10, 18);
    text(g, team.name, x + cw / 2, y + 19, "#ffffff", 8, "center");
    if (c) { g.fillStyle = "#0b0918"; g.fillRect(x + cw / 2 - 30, y + 29, 60, 60); drawHead(g, c, x + cw / 2 - 28, y + 31, 56); }
    const name = (c?.name ?? p.name).toUpperCase();
    text(g, name.length > 11 ? name.slice(0, 11) : name, x + cw / 2, y + 114, "#ffffff", 16, "center");
    const rows: [string, number | string][] = [["PTS", p.stats.pts], ["3 PTS", `${p.stats.tpm}/${p.stats.tpa}`], ["DUNKS", `${p.stats.dunks}/${p.stats.dka}`], ["STEALS", p.stats.stl], ["BLOCKS", p.stats.blk]];
    rows.forEach(([lab, v], k) => {
      const ry = y + 152 + k * 27;
      g.fillStyle = k % 2 ? "#1d1735" : "#221b3e"; g.fillRect(x + 8, ry - 18, cw - 16, 25);
      text(g, lab, x + 18, ry, "#cfcbe8", 8);
      text(g, String(v), x + cw - 18, ry + 2, "#ffffff", 16, "right");
    });
  });
  if (footer) text(g, footer, 480, 482, "#ffffff", 8, "center");
}

function drawOver() {
  const s = st!;
  const w = s.score[0] > s.score[1] ? 0 : 1;
  const mvp = [...s.players].sort((a, b) => b.stats.pts - a.stats.pts)[0];
  drawStatCards(`${TEAMS[w].name} WIN!`, `${TEAMS[0].name} ${s.score[0]}  -  ${s.score[1]} ${TEAMS[1].name}`, overT > 1.5 && (t * 1.6) % 1 < 0.7 ? "PRESS L, A OR ENTER FOR PLAYER SELECT" : "", mvp.id);
}

function drawQuarterBreak() {
  const s = st!;
  const q = s.quarter, reg = s.settings.quarters;
  const title = q > reg ? `END OF OT${q - reg > 1 ? q - reg : ""}` : q === reg / 2 ? "HALFTIME" : `END OF Q${q}`;
  const footer = demoMode ? `NEXT QUARTER IN ${Math.max(1, Math.ceil(6 - quarterT))}` : quarterT > 0.8 && (t * 1.6) % 1 < 0.7 ? "PRESS START OR ENTER" : "";
  drawStatCards(title, `${TEAMS[0].name} ${s.score[0]}  -  ${s.score[1]} ${TEAMS[1].name}`, footer);
}

// ---------- loop ----------

let last = performance.now();
let acc = 0;
let t = 0;

const clickBanner = document.createElement("div");
clickBanner.textContent = "CLICK TO PLAY";
clickBanner.style.cssText = `position:fixed;top:0;left:0;right:0;padding:6px 0;text-align:center;font:16px ${FONT};color:#7bafd4;background:#000;z-index:8;pointer-events:none;display:none`;
document.body.appendChild(clickBanner);

// Touch devices: no keyboard or pad, so a big tap target starts a random CPU demo, and EXIT returns to it
// (any-pointer: fine) is true in Chrome's device emulation on a desktop with a mouse, so it can't veto: go by the primary pointer, the UA, or ?mobile
const TOUCH = matchMedia("(pointer: coarse)").matches || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || /[?&]mobile\b/.test(location.search);
const touchStyle = document.createElement("style");
touchStyle.textContent = `
  #touchDemo { position:fixed; inset:0; z-index:20; background:#10131a; display:none; flex-direction:column; align-items:center; justify-content:center; gap:28px; font-family:${FONT}; text-align:center; }
  #touchDemo b { font-weight:normal; color:#7bafd4; font-size:clamp(20px,6vw,40px); }
  #touchDemo button { font:inherit; font-size:clamp(14px,4vw,24px); color:#07060f; background:#7bafd4; border:0; padding:22px 30px; }
  #touchDemo i { font-style:normal; color:#a2aaad; font-size:12px; display:none; }
  @media (orientation: portrait) { #touchDemo i { display:block; } }
  #touchExit { position:fixed; top:6px; right:6px; z-index:19; display:none; font:10px ${FONT}; color:#fff; background:#000a; border:1px solid #fff6; padding:10px 12px; }`;
document.head.appendChild(touchStyle);
const touchDemo = document.createElement("div");
touchDemo.id = "touchDemo";
touchDemo.innerHTML = `<b>BRO BALL</b><button>TAP FOR CPU DEMO</button><i>TURN YOUR PHONE SIDEWAYS</i>`;
const touchExit = document.createElement("button");
touchExit.id = "touchExit"; touchExit.textContent = "EXIT";
document.body.append(touchDemo, touchExit);
function touchHome() {
  crowdStop(); screen = "menu"; demoMode = false;
  touchDemo.style.display = "flex"; touchExit.style.display = "none";
}
if (TOUCH) {
  touchDemo.style.display = "flex";
  touchDemo.querySelector("button")!.addEventListener("click", () => {
    unlockAudio();
    const picks = PLAYERS.map((_, i) => i).sort(() => Math.random() - 0.5).slice(0, 4);
    touchDemo.style.display = "none"; touchExit.style.display = "block";
    startDemo(picks);
  });
  touchExit.addEventListener("click", touchHome);
}
// phone browsers: 100vh includes the area behind the address bar, so size from the real visible height
const setVh = () => document.documentElement.style.setProperty("--vh", `${(window.visualViewport?.height ?? window.innerHeight) / 100}px`);
setVh();
window.addEventListener("resize", setVh); window.addEventListener("orientationchange", setVh); window.visualViewport?.addEventListener("resize", setVh);
/** The key help bar's line for the current screen, in keyboard 1's current keys. `players` adds the player controls. */
function keyHints(): { hints: Hint[]; players: boolean } {
  const b = kbBinds("kb1"), k = (a: KbAction) => keyName(b[a]);
  const arrows = b.up === "ArrowUp" && b.left === "ArrowLeft" && b.down === "ArrowDown" && b.right === "ArrowRight";
  const upDown = `${k("up")}/${k("down")}`, ok = k("shoot"), back = k("pass");
  const dpad = arrows ? "ARROWS" : `${k("up")}/${k("left")}/${k("down")}/${k("right")}`;
  const menu = (hints: Hint[]) => ({ hints, players: false });
  switch (screen) {
    case "menu": if (!TOUCH && !document.hasFocus()) return menu([["CLICK", "PLAY"]]);
      return menu([[upDown, "MOVE"], [`${ok} OR ENTER`, "SELECT"], ["M", "MUTE"]]);
    case "pick": return menu([[dpad, "MOVE"], [ok, "SELECT"], [back, "BACK"]]);
    case "edit": return menu([[upDown, "ROW"], [`${k("left")}/${k("right")}`, "CHANGE"], [ok, "OPEN"], ["TAB", "STATS/LOOKS"], ["R", "RESET PLAYER"], [back, "BACK"]]);
    case "settings": return menu([[dpad, "MOVE"], [ok, "CHANGE"], ["ESC", "BACK"]]);
    case "pads": return menu(armingKey() ? [["ANY KEY", "ASSIGN"], ["ESC", "CANCEL"]] : [["ESC OR C", "BACK"]]);
    case "lobby": {
      // player select: just moving, selecting and cancelling (the screen itself says how to tip off)
      if (demo.active) return menu([[dpad, "MOVE"], [ok, "SELECT"], [back, "CANCEL"]]);
      const seat = front.seats.find((s) => s.dev === "kb1");
      if (!seat) return menu([[`${ok} OR ENTER`, "SELECT"], ["ESC", "CANCEL"]]);
      return menu([[dpad, "MOVE"], [ok, "SELECT"], [back, "CANCEL"]]);
    }
    case "loading": // same as the game it is loading, so the bar does not jump
    case "game":
      if (demoMode) return menu([["ESC", "PAUSE"]]);
      if (devMode) return { hints: [["R", "RESET BALL"], ["F", "TOGGLE FIRE"], ["[", showDevSliders ? "HIDE SLIDERS" : "SLIDERS"], ["]", showDevMetrics ? "HIDE METRICS" : "METRICS"], ["ESC", "PAUSE"]], players: true };
      return { hints: [["ESC OR P", "PAUSE"]], players: true };
    case "paused": return { hints: [["ESC OR P", "RESUME"], ["Q", demoMode || devMode ? "QUIT TO MENU" : "QUIT TO PLAYER SELECT"]], players: !demoMode };
    case "quarter": return menu([["ENTER", "NEXT QUARTER"]]);
    case "over": return menu([[`${ok} OR ENTER`, "CONTINUE"]]);
    default: return menu([]);
  }
}

let simT = 0;
let showDevSliders = false, showDevMetrics = false; // practice panels, toggled with [ and ]
let devSlidersOn = false, devMetricsOn = false; // whether each shows this frame
function frame(now: number) {
  const f0 = performance.now(), rawDt = (now - last) * (last ? 1 : 0);
  let dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  t += dt;
  devSlidersOn = devMetricsOn = false; // set again below when practice is on screen
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.imageSmoothingEnabled = false;

  setMusic(screen === "login" || screen === "menu" ? "theme" : screen === "pick" || screen === "edit" || screen === "lobby" || screen === "settings" || screen === "pads" || screen === "quarter" || screen === "over" ? "menus" : null);
  let ticks = 0;
  if (screen === "login") {
    if (updateLogin(dt)) screen = "menu";
    drawLogin(g, t);
  } else if (screen === "menu") {
    const m = updateMenu();
    if (m) switch (m.action) {
      case "play": demo.active = false; enterSelect(m.dev); screen = "lobby"; break;
      case "edit": pickFor = "edit"; openPicker("edit"); screen = "pick"; break;
      case "practice": pickFor = "practice"; openPicker("practice"); screen = "pick"; break;
      case "demo": enterDemoSelect(); screen = "lobby"; break;
      case "settings": screen = "settings"; break;
      case "pads": screen = "pads"; break;
      case "logout": if (AUTO_LOGIN) break; logout(); resetLogin(); screen = "login"; break;
    }
    if (screen === "menu") drawMenu(g, t, !TOUCH && !document.hasFocus());
  } else if (screen === "pick") {
    const r = updatePicker(dt);
    if (r === "back") screen = "menu";
    else if (r) { if (pickFor === "edit") { openEditor(r.id); screen = "edit"; } else startDev(playerById(r.id)!); }
    if (screen === "pick") drawPicker(g, t);
  } else if (screen === "edit") {
    if (updateEditor() === "back") { openPicker("edit"); screen = "pick"; }
    else drawEditor(g, t);
  } else if (screen === "lobby") {
    const go = demo.active ? updateDemoSelect() : updateFront();
    if (go === "start") { if (demo.active) { demo.active = false; startDemo(demo.picks); } else startGame(); }
    else if (go === "back") screen = "menu";
    drawFront(g, t);
  } else if (screen === "settings") {
    if (updateSettings() === "back") screen = "menu";
    if (screen === "settings") drawSettings(g, t);
  } else if (screen === "pads") {
    if (updatePadTest() === "back") { screen = "menu"; canvas.style.cursor = ""; }
    else drawPadTest(g, t);
  } else if (screen === "loading") {
    g.fillStyle = "#120d26"; g.fillRect(0, 0, 960, 540);
    text(g, "BRO BALL", 480, 220, "#7bafd4", 40, "center");
    text(g, "LACING UP...", 480, 270, "#ffffff", 8, "center");
    g.fillStyle = "#2a2440"; g.fillRect(330, 290, 300, 12);
    g.fillStyle = "#4ef0c8"; g.fillRect(330, 290, Math.round(300 * loadU), 12);
    acc = 0;
  } else {
    // the Shatter Special slows game time (sim, animation, glass); the press that starts it is never slowed
    const real = dt;
    if (st && screen === "game") dt *= cineTimeScale(st);
    if (screen === "game") {
      if (pausePressed()) { screen = "paused"; crowdPause(); }
      if (devMode) updateDevKeys();
      acc += dt;
      const s0 = performance.now();
      while (acc >= DT && screen === "game") { updateGame(); acc -= DT; ticks++; }
      simT = performance.now() - s0;    } else if (screen === "quarter") {
      acc = 0;
      updateQuarterBreak(real);
    } else if (screen === "paused") {
      acc = 0;
      if (pausePressed()) { screen = "game"; crowdResume(); }
      if (keyEdge("KeyQ")) { screen = devMode || demoMode ? "menu" : "lobby"; crowdStop(); for (const x of front.seats) x.locked = false; }
    } else if (screen === "over") {
      overT += real;
      acc += dt;
      while (acc >= DT) { updateGame(); acc -= DT; }
      if (overT > 1.5) {
        let go = keyEdge("Enter");
        for (const seat of front.seats) { const e = devEdges(seat.dev); if (e.ok || e.start) go = true; }
        if (go) { screen = demoMode ? "menu" : "lobby"; crowdStop(); for (const x of front.seats) x.locked = false; }
      }
    }
    if (shout) shout.t -= dt;
    netT[0] += dt; netT[1] += dt; rimT[0] += dt; rimT[1] += dt;
    cheer = Math.max(0, cheer - dt);
    if (st) {
      g.save();
      g.scale(2, 2);
      const labels = st.players.map((p) => { const seat = seatOf[p.id]; return seat ? { text: p.name, color: seat.color } : null; });
      renderGame(g, st, labels, screen === "game" ? shout : null, t, dt, netT, cheer, rimT);
      if (devMode && screen === "game") drawHitboxes(g, st);
      g.restore();
    }
    // practice: [ shows the sliders along the top, ] the calculations under the court (both start hidden)
    devSlidersOn = devMode && screen !== "lobby" && showDevSliders;
    devMetricsOn = devMode && screen !== "lobby" && showDevMetrics;
    if (devMetricsOn) drawDevPanel();
    if (st && screen !== "lobby") {
      g.save(); g.scale(2, 2);
      drawMeters(g, st, st.players.map((p) => (seatOf[p.id] ? { text: p.name, color: seatOf[p.id]!.color } : null)), t);
      const inSeat = st.phase === "inbound" ? seatOf[st.inbounder] : null;
      drawInboundPrompt(g, st, inSeat ? `${inSeat.dev.startsWith("pad") ? "X" : keyName(kbBinds(inSeat.dev).pass)}: INBOUND` : null, t);
      g.restore();
    }
    if (screen === "paused") drawOverlay("PAUSED", [["", "#fff"], ["ESC, P or START: resume", "#ffffff"], ["Q: quit to lobby", "#cfcbe8"]], "");
    if (screen === "quarter") drawQuarterBreak();
    if (screen === "over") drawOver();
  }

  if (TOUCH && demoMode && screen === "over" && overT > 4) touchHome();
  // key help bar: = shows / hides it (not on the controller test screen, where = may be a key being assigned)
  if (screen !== "pads" && keyEdge("Equal")) toggleKeyHelp();
  if (devMode && (screen === "game" || screen === "paused")) {
    if (keyEdge("BracketLeft")) showDevSliders = !showDevSliders;
    if (keyEdge("BracketRight")) showDevMetrics = !showDevMetrics;
  }
  // sound button: everywhere but live play (and not under the practice sliders, or on touch screens, which have their own EXIT there)
  updateSpeaker(!TOUCH && !devSlidersOn && screen !== "game" && screen !== "loading", t);
  const help = keyHints();
  const barH = updateKeyHelp(!TOUCH, help.hints, help.players);
  for (const el of [cpuBox, statsBox, hitBox]) el.style.display = devSlidersOn ? "block" : "none";
  devTop.style.display = devSlidersOn ? "flex" : "none";
  devPanel.style.display = devMetricsOn ? "block" : "none";
  devPanel.style.bottom = `${barH}px`; // the readout sits on top of the key bar, a divider line between them
  // shrink the court so the bars above and below it never cover it
  const topH = devSlidersOn ? DEV_TOP_H : 0, botH = barH + (devMetricsOn ? DEV_PANEL_H : 0);
  canvas.style.width = topH + botH ? `min(100vw, calc((var(--vh, 1vh) * 100 - ${topH + botH}px) * 16 / 9))` : "";
  canvas.style.margin = topH + botH ? `${topH}px 0 ${botH}px` : "";
  const unfocused = !TOUCH && !document.hasFocus();
  // in the CPU demo the banner lives in the page's top black border so it never covers the court
  clickBanner.style.display = unfocused && demoMode ? "block" : "none";
  if (unfocused && !demoMode && screen !== "menu") { // the menu draws its own CLICK TO PLAY
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = "#000000aa"; g.fillRect(0, 230, 960, 70);
    text(g, "CLICK TO PLAY", 480, 274, "#7bafd4", 16, "center");
  }
  // a quick tap stays latched until a sim tick has read it, so no press is ever dropped
  if (screen !== "game" || ticks > 0) endFrame();
  if (st && screen === "game") perfTag(`ticks=${ticks} phase=${st.phase} seq=${st.seq ? 1 : 0}`); else perfTag("");
  perfFrame(rawDt, simT, performance.now() - f0 - simT, screen);
  simT = 0;
  requestAnimationFrame(frame);
}

// wait for the pixel font so the first frame isn't drawn in a fallback face
const fontReady = (document as Document & { fonts?: FontFaceSet }).fonts?.load(`16px ${FONT}`).catch(() => {}) ?? Promise.resolve();
Promise.race([fontReady, new Promise((r) => setTimeout(r, 1500))]).then(() => requestAnimationFrame(frame));

// debug hooks for automated checks
(window as unknown as { __dunk: object }).__dunk = {
  get state() { return st; },
  get screen() { return screen; },
  /** Seat a device on a card (0-3) with the cursor on a player id, already locked in. */
  join(dev: DeviceId, card: 0 | 1 | 2 | 3, id = PLAYERS[0].id) { const s = joinSeat(dev, card, Math.max(0, PLAYERS.findIndex((c) => c.id === id))); if (s) s.locked = true; screen = "lobby"; },
  start: () => startGame(),
  attackHoopX,
};
