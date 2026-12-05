// Entry for the dunk review page (bundled by scripts/dunk-viewer.mjs). Not used by the game.
import { PlayerSprites, HEAD_PRESETS, SKIN_PRESETS, facingFromVelocity } from "../src/client/sprites/dunk-sprites.js";
import { seqPlan } from "../src/sim/specials.ts";

const GROUPS = [
  { title: "Level 1 - Layup (DNK 1-2)", lift: 40, items: [["layup", "Layup"]] },
  { title: "Level 2 - Medium (DNK 3, or 12 ft or closer)", lift: 70, items: [["reverse", "Reverse Jam"], ["twohand", "Two-Hand Jam"], ["windmill", "Windmill"], ["cradle", "Cradle"]] },
  { title: "Level 3 - Big (DNK 4-5 + turbo, beyond 12 ft)", lift: 100, items: [["spin", "360 Spin"], ["tomahawk", "Tomahawk"], ["kneeup", "Knee-Up Pump"], ["betweenlegs", "Between the Legs"], ["glide", "Sky Glide"], ["flip", "Flip Jam"]] },
  { title: "Level 4 - Special dunks (one per player, the backboard shatters on every one)", lift: 120, items: [["special", "Shatter Special"]] },
];
const look = { skin: SKIN_PRESETS[1], jersey: "#7bafd4", shorts: "#7bafd4", trim: "#ffffff", kit: { number: 5 }, shoe: "#ffffff", build: "wing", head: HEAD_PRESETS[0] };
const spr = new PlayerSprites(look, { scale: 1.3 });

const state = { speed: 1, facing: 0, ball: true, paused: false };
const W = 300, H = 300, GROUND = 270, HOOPX = 255, RIM = 130, END = 38;
const cards = [];
const root = document.getElementById("root");
for (const grp of GROUPS) {
  const h = document.createElement("h2"); h.textContent = grp.title; root.appendChild(h);
  const row = document.createElement("div"); row.className = "row"; root.appendChild(row);
  for (const [type, name] of grp.items) {
    const card = document.createElement("div"); card.className = "card";
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const cap = document.createElement("div"); cap.textContent = name;
    card.append(cv, cap); row.appendChild(card);
    cards.push({ type, lift: grp.lift, g: cv.getContext("2d"), special: grp.title.startsWith("Level 4") && type !== "special" ? 0 : 0 });
  }
}

/* ---- scripted specials: both players, ball, squash, mist, spotlights, slow motion ---- */
const spec = [["mario", "The Mario"], ["backboard", "The Backboard (throw off the glass, catch it in the air, 540)"]];
const h2 = document.createElement("h2"); h2.textContent = "Level 4 - scripted specials: everyone else is frozen, spotlight on the player (and the victim)"; root.appendChild(h2);
const oppLook = { ...look, jersey: "#ffffff", shorts: "#ffffff", skin: SKIN_PRESETS[3], head: HEAD_PRESETS[1] || HEAD_PRESETS[0] };
const sprOpp = new PlayerSprites(oppLook, { scale: 1.3 });
const SW = 860, SH = 360, PX = 11.2, GY = 310, X0 = 22;
const sx = (x) => (x - X0) * PX, sy = (z, y) => GY - (z - 25) * 2.2 - y * PX;
const specCards = spec.map(([kind, name]) => {
  const card = document.createElement("div"); card.className = "card";
  const cv = document.createElement("canvas"); cv.width = SW; cv.height = SH;
  const cap = document.createElement("div"); cap.textContent = name;
  const bar = document.createElement("div"); bar.style.cssText = "display:flex;gap:10px;align-items:center;padding:4px 8px";
  const rng = document.createElement("input"); rng.type = "range"; rng.min = 0; rng.step = 0.01; rng.style.flex = "1";
  const play = document.createElement("button"); play.textContent = "Play";
  bar.append(play, rng); card.append(cv, bar, cap); root.appendChild(card);
  const plan = seqPlan(kind, { ax: 30, az: 25, ox: 46, oz: 26, hx: 88.75, dir: 1 });
  rng.max = plan.T;
  const c = { kind, plan, g: cv.getContext("2d"), t: 0, hold: 0, manual: false, rng };
  rng.oninput = () => { c.manual = true; c.t = +rng.value; };
  play.onclick = () => { c.manual = false; };
  return c;
});
function drawSpec(c, dt) {
  const { g, plan } = c;
  if (c.hold > 0) { c.hold -= dt; if (c.hold <= 0) c.t = 0; }
  else if (!state.paused && !c.manual) { const slow = plan.frame(c.t).slow; c.t += dt * state.speed * slow; if (c.t >= plan.T) { c.t = plan.T; c.hold = 1.2; } }
  if (!c.manual) c.rng.value = c.t;
  const f = plan.frame(c.t);
  g.clearRect(0, 0, SW, SH); g.imageSmoothingEnabled = false;
  g.fillStyle = "#8a6a43"; g.fillRect(0, GY - 20, SW, SH - GY + 20);
  const hx = sx(88.75); // rim x (court x = 94 - 5.25)
  const slamT = (plan.events.find((e) => e.name === "slam") || { t: 1e9 }).t;
  g.fillStyle = c.t >= slamT ? "#3a4456" : "#cfe6f3"; g.fillRect(hx + 26, sy(25, 14), 6, 4 * PX); g.fillStyle = "#ef4a26"; g.fillRect(hx - 8, sy(25, 10), 36, 4);
  g.strokeStyle = "#fffa"; g.beginPath(); g.moveTo(hx - 8, sy(25, 10) + 4); g.lineTo(hx - 2, sy(25, 10) + 28); g.lineTo(hx + 20, sy(25, 10) + 28); g.lineTo(hx + 26, sy(25, 10) + 4); g.stroke();
  const drawBody = (b, sprite, extra) => {
    const x = sx(b.x), y = sy(b.z, b.y);
    g.fillStyle = "#0004"; g.beginPath(); g.ellipse(x, sy(b.z, 0), 22, 6, 0, 0, 7); g.fill();
    const fr = sprite.frame(b.anim, facingFromVelocity(b.fx, b.fz * 0.6), b.t, { ball: b.ball });
    if (false) { g.save(); g.translate(x, y); g.rotate(-Math.PI / 2); g.drawImage(fr.canvas, -fr.ax, -fr.ay); g.restore(); return { x, top: y - 30 }; }
    const q = extra ? extra.squash : 1, wx = 1 + (1 - q) * 0.35, w = Math.round(fr.canvas.width * wx), h = Math.round(fr.canvas.height * q);
    g.drawImage(fr.canvas, Math.round(x - fr.ax * wx), Math.round(y - fr.ay * q), w, h);
    return { x, top: y - fr.ay * q };
  };
  const oppPos = drawBody(f.opp, sprOpp, f.opp);
  const actPos = drawBody(f.actor, spr, null);
  const slamEv = plan.events.find((e) => e.name === "slam");
  if (slamEv && c.t >= slamEv.t) { // the backboard shatters: glass shards fall and the frame stays empty
    const k = c.t - slamEv.t; let r = 9;
    g.fillStyle = "#e8f6ff";
    for (let i = 0; i < 28; i++) { r = (r * 1103515245 + 12345) & 0x7fffffff; const a = r / 0x7fffffff * 6.28; r = (r * 1103515245 + 12345) & 0x7fffffff; const sp = 20 + r / 0x7fffffff * 90;
      const x = hx + 28 + Math.cos(a) * sp * k, y = sy(25, 12) + Math.sin(a) * sp * k * 0.6 + 120 * k * k; if (y < GY + 10) g.fillRect(x, y, 4, 4); }
  }
  if (f.ball) { g.fillStyle = "#e0661c"; g.beginPath(); g.arc(sx(f.ball.x), sy(f.ball.z, f.ball.y), 7, 0, 7); g.fill(); }
  // lights down, spotlight on both
  if (f.dark > 0.01) {
    if (!c.lay) { c.lay = document.createElement("canvas"); c.lay.width = SW; c.lay.height = SH; }
    const L = c.lay.getContext("2d"); L.globalCompositeOperation = "source-over"; L.clearRect(0, 0, SW, SH);
    L.fillStyle = "rgba(6,3,18," + 0.72 * f.dark + ")"; L.fillRect(0, 0, SW, SH);
    L.globalCompositeOperation = "destination-out";
    for (const p of (f.solo ? [actPos] : [actPos, oppPos])) for (const [k, al] of [[1.3, 0.3], [1.1, 0.55], [0.9, 1]]) { L.fillStyle = "rgba(0,0,0," + al + ")"; L.beginPath(); L.ellipse(p.x, p.top + 40, 70 * k, 85 * k, 0, 0, 7); L.fill(); }
    g.drawImage(c.lay, 0, 0);
  }
  g.fillStyle = "#fff"; g.font = "11px monospace"; g.fillText(f.actor.anim + " / " + f.opp.anim + "   t=" + c.t.toFixed(2) + "/" + plan.T.toFixed(1) + (f.slow < 1 ? "  SLOW-MO" : ""), 8, 14);
}

// controls
const $ = (id) => document.getElementById(id);
$("speed").oninput = (e) => { state.speed = +e.target.value; $("sv").textContent = state.speed.toFixed(2) + "x"; };
$("facing").oninput = (e) => { state.facing = +e.target.value; };
$("ball").onchange = (e) => { state.ball = e.target.checked; };
$("pause").onclick = () => { state.paused = !state.paused; $("pause").textContent = state.paused ? "Play" : "Pause"; };

const DUNK_S = 1.0, HANG_S = 0.9, GAP = 0.3;
let clock = 0, last = performance.now();
function draw(c, t) {
  const g = c.g; g.clearRect(0, 0, W, H); g.imageSmoothingEnabled = false;
  // floor, backboard, rim
  g.fillStyle = "#8a6a43"; g.fillRect(0, GROUND, W, H - GROUND);
  g.fillStyle = "#cfe6f3"; g.fillRect(HOOPX + 22, GROUND - RIM - 60, 6, 60);
  g.fillStyle = "#ef4a26"; g.fillRect(HOOPX - 12, GROUND - RIM, 34, 4);
  g.strokeStyle = "#ffffffaa"; g.beginPath(); g.moveTo(HOOPX - 12, GROUND - RIM + 4); g.lineTo(HOOPX - 6, GROUND - RIM + 26); g.lineTo(HOOPX + 16, GROUND - RIM + 26); g.lineTo(HOOPX + 22, GROUND - RIM + 4); g.stroke();
  const total = DUNK_S + HANG_S + GAP, tt = t % total;
  const x0 = 70, x1 = HOOPX - 38;
  let anim, ph, u = Math.min(1, tt / DUNK_S);
  if (tt < DUNK_S) { anim = "dunk:" + c.type; ph = u; }
  else if (tt < DUNK_S + HANG_S) {
    const s = (tt - DUNK_S) / HANG_S;
    if (c.type === "special") { anim = "hangswing"; ph = s; } else { anim = "hang"; ph = Math.min(1, s * 2.5); }
  } else { anim = "idle"; ph = tt; }
  const e = u * u * (3 - 2 * u);
  const air = tt < DUNK_S + HANG_S;
  const x = air ? x0 + (x1 - x0) * e : x1;
  const rise = Math.sin(Math.min(1, u) * Math.PI / 2) * END + Math.sin(u * Math.PI) * c.lift * 0.3;
  const y = tt < DUNK_S ? rise : tt < DUNK_S + HANG_S ? Math.max(0, END * (1 - Math.max(0, (tt - DUNK_S - 0.4) / (HANG_S - 0.4)))) : 0;
  g.fillStyle = "#0004"; g.beginPath(); g.ellipse(x, GROUND, 22, 6, 0, 0, 7); g.fill();
  const f = spr.frame(anim, state.facing, ph, { ball: state.ball && anim.startsWith("dunk:") });
  g.drawImage(f.canvas, Math.round(x - f.ax), Math.round(GROUND - y - f.ay));
  g.fillStyle = "#fff"; g.font = "10px monospace"; g.fillText(anim + "  " + ph.toFixed(2), 6, 14);
}
function tick(now) {
  const dt = Math.max(0, (now - last) / 1000); last = now;
  if (!state.paused) clock += dt * state.speed;
  for (const c of cards) draw(c, clock);
  for (const c of specCards) drawSpec(c, Math.min(dt, 0.05));
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
