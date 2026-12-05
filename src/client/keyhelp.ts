// Key help bar along the bottom of the page: what the keys do on this screen, and (in player select and in game)
// each keyboard player's current controls.
// = shows or hides its text (shown by default; remembered on this device). Hidden keeps the bar's space, so the screen never jumps.

import { kbBinds, keyName, type DeviceId } from "./input";
import { FONT } from "./render";
import { front } from "./select";

const LINE_H = 32; // px per line of the bar; the court shrinks to keep it clear
const STORE = "bro-ball-keyhelp";

let shown = true;
try { shown = localStorage.getItem(STORE) !== "hidden"; } catch { /* private mode: default */ }

const style = document.createElement("style");
style.textContent = `
  #keyHelp { position:fixed; left:0; right:0; bottom:0; box-sizing:border-box; padding:0 12px; z-index:8;
    display:none; align-items:center; gap:24px; background:#000; border-top:1px solid #1f2f52; font:12px ${FONT}; color:#e8e6f5;
    white-space:nowrap; overflow:hidden; pointer-events:none; }
  #keyHelp .rows { display:flex; flex-direction:column; flex:1; min-width:0; overflow:hidden; }
  #keyHelp .line { height:${LINE_H}px; display:flex; align-items:center; gap:28px; }
  #keyHelp i { font-style:normal; color:#a2aaad; }
  #keyHelp b { font-weight:normal; color:#7bafd4; }
  #keyHelp .tog { color:#a2aaad; }
  #keyHelp.off .rows { visibility:hidden; }
  #keyHelp.off .tog { color:#5d6678; }`;
document.head.appendChild(style);
const bar = document.createElement("div");
bar.id = "keyHelp";
document.body.append(bar);

export function toggleKeyHelp() {
  shown = !shown;
  try { localStorage.setItem(STORE, shown ? "shown" : "hidden"); } catch { /* private mode */ }
}

const ARROWS = ["ArrowUp", "ArrowLeft", "ArrowDown", "ArrowRight"];
function moveKeys(dev: DeviceId): string {
  const m = kbBinds(dev);
  const codes = [m.up, m.left, m.down, m.right];
  if (codes.every((c, i) => c === ARROWS[i])) return "ARROWS";
  return codes.map(keyName).join(" ");
}

function rowHtml(dev: DeviceId, label: string, color: string): string {
  const m = kbBinds(dev);
  return `<span><b style="color:${color}">${label} CONTROLS</b> &nbsp;<b>MOVE:</b> ${moveKeys(dev)} &nbsp;<b>SHOOT:</b> ${keyName(m.shoot)}`
    + ` &nbsp;<b>PASS:</b> ${keyName(m.pass)} &nbsp;<b>TURBO:</b> ${keyName(m.turbo)} &nbsp;<b>SPECIAL:</b> ${keyName(m.special)}</span>`;
}

/** One screen hint: the key(s), then what they do. */
export type Hint = [keys: string, action: string];

let lastHtml = "";
/**
 * Call once a frame. `allowed` is false where there is no bar at all (touch devices).
 * `hints` is this screen's line; `players` adds each keyboard player's controls under it.
 * Returns how many px the bar takes up (the same whether its text is shown or hidden), so the court can be shrunk to clear it.
 */
export function updateKeyHelp(allowed: boolean, hints: Hint[], players: boolean): number {
  bar.style.display = allowed ? "flex" : "none";
  if (!allowed) return 0;
  bar.classList.toggle("off", !shown);
  const lines: string[] = [];
  if (hints.length) lines.push(hints.map(([k, a]) => `<span>${k}<i>: ${a}</i></span>`).join(""));
  if (players) {
    // the keyboards sitting at a card, in card order; before anyone joins, keyboard 1
    const seats = front.seats.filter((s) => s.dev.startsWith("kb")).sort((a, b) => a.card - b.card);
    if (seats.length) for (const s of seats) lines.push(rowHtml(s.dev, `PLAYER ${s.card + 1}`, s.color));
    else lines.push(rowHtml("kb1", "PLAYER 1", "#ffd23f"));
  }
  if (!lines.length) return 0;
  const html = `<div class="rows">${lines.map((l) => `<div class="line">${l}</div>`).join("")}</div><span class="tog">${shown ? "=: HIDE" : "=: SHOW KEYS"}</span>`;
  if (html !== lastHtml) { bar.innerHTML = html; lastHtml = html; }
  return lines.length * LINE_H;
}
