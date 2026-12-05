// First screen: pick a league, type its PIN.

import { sfx } from "./audio";
import { keyEdge } from "./input";
import { LEAGUES, lastLeagueIndex, login } from "./league";
import { drawLogo } from "./logo";
import { text } from "./render";
import { backdrop } from "./select";
import { addHot, clearHot, menuEdges } from "./ui";

const PIN_MAX = 6;
let sel = -1; // -1 = not yet set from the last-used league
let pin = "";
let wrongT = 0;

export function resetLogin() { sel = lastLeagueIndex(); pin = ""; wrongT = 0; }

function submit(): boolean {
  if (login(LEAGUES[sel].id, pin)) { sfx.menu(); return true; }
  sfx.rim(); wrongT = 1.4; pin = "";
  return false;
}

/** Returns true once the league PIN is accepted. */
export function updateLogin(dt: number): boolean {
  if (sel < 0) resetLogin();
  wrongT = Math.max(0, wrongT - dt);
  for (let d = 0; d <= 9; d++) {
    if ((keyEdge("Digit" + d) || keyEdge("Numpad" + d)) && pin.length < PIN_MAX) { pin += d; sfx.menu(); }
  }
  if (keyEdge("Backspace")) pin = pin.slice(0, -1);
  const e = menuEdges();
  if (e.dz) { sel = (sel + e.dz + LEAGUES.length) % LEAGUES.length; sfx.move(); }
  if (e.ok && pin.length) return submit();
  return false;
}

export function drawLogin(g: CanvasRenderingContext2D, t: number) {
  if (sel < 0) resetLogin();
  clearHot();
  backdrop(g);
  g.fillStyle = "#a2aaad22"; g.fillRect(0, 300, 960, 120);
  drawLogo(g, 480, 20 + Math.round(Math.sin(t * 3) * 2), 3);
  text(g, "SELECT YOUR LEAGUE", 480, 178, "#a2aaad", 16, "center");
  LEAGUES.forEach((l, i) => {
    const y = 214 + i * 40, on = i === sel;
    g.fillStyle = on ? "#7bafd426" : "#10131acc"; g.fillRect(260, y, 440, 32);
    g.strokeStyle = on ? "#7bafd4" : "#596173"; g.lineWidth = 2; g.strokeRect(261, y + 1, 438, 30);
    text(g, l.name.toUpperCase(), 480, y + 22, on ? "#ffffff" : "#d7dce2", 16, "center");
    addHot(260, y, 440, 32, () => { sel = i; sfx.menu(); });
  });
  const py = 214 + LEAGUES.length * 40 + 36;
  text(g, "ENTER PIN", 480, py, "#ffffff", 16, "center");
  const shake = wrongT > 0 ? Math.sin(t * 60) * 5 : 0;
  for (let i = 0; i < PIN_MAX; i++) {
    const x = 480 - (PIN_MAX * 36) / 2 + i * 36 + shake;
    g.fillStyle = "#0b0918"; g.fillRect(x, py + 14, 30, 36);
    g.strokeStyle = wrongT > 0 ? "#e2452b" : i === pin.length ? "#7bafd4" : "#596173"; g.lineWidth = 2; g.strokeRect(x + 1, py + 15, 28, 34);
    if (i < pin.length) text(g, "*", x + 15, py + 46, "#ffffff", 24, "center");
  }
  if (wrongT > 0) text(g, "WRONG PIN", 480, py + 80, "#e2452b", 16, "center");
  text(g, "Type the PIN, then ENTER   Up/Down: change league   Backspace: delete", 480, 520, "#a2aaad", 8, "center");
}
