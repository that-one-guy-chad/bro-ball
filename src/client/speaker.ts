// Sound button, top right of the page: a pixel speaker whose waves pulse outward while music plays,
// with a red line through it when muted. Click it to toggle mute (M does the same on the main menu and player select). Hidden during live games.

import { muted, musicPlaying, toggleMute, unlockAudio } from "./audio";

const W = 20, H = 16, SCALE = 2; // icon grid, and CSS px per grid cell
const BLUE = "#7bafd4", NAVY = "#1f2f52", WHITE = "#ffffff", RED = "#ff3b3b";

const btn = document.createElement("button");
btn.id = "soundBtn";
btn.style.cssText = `position:fixed;top:8px;right:8px;z-index:9;display:none;padding:4px;background:#000a;border:1px solid #fff3;cursor:pointer;line-height:0`;
const cv = document.createElement("canvas");
cv.width = W; cv.height = H;
cv.style.cssText = `width:${W * SCALE}px;height:${H * SCALE}px;image-rendering:pixelated;display:block`;
btn.append(cv);
document.body.append(btn);
btn.addEventListener("mousedown", (e) => e.preventDefault()); // keep keyboard focus on the game canvas
btn.addEventListener("click", (e) => { e.stopPropagation(); unlockAudio(); toggleMute(); draw(performance.now() / 1000); });
const g = cv.getContext("2d")!;

type Cell = [number, number];
const SPEAKER: Cell[] = [];
for (let y = 6; y <= 9; y++) for (let x = 2; x <= 4; x++) SPEAKER.push([x, y]);
for (const [x, a, b] of [[5, 5, 10], [6, 4, 11], [7, 3, 12], [8, 2, 13]]) for (let y = a; y <= b; y++) SPEAKER.push([x, y]);
const ARCS: Cell[][] = [
  [[10, 6], [11, 7], [11, 8], [10, 9]],
  [[12, 4], [13, 5], [14, 6], [14, 7], [14, 8], [14, 9], [13, 10], [12, 11]],
  [[15, 2], [16, 3], [17, 4], [17, 5], [17, 6], [17, 7], [17, 8], [17, 9], [17, 10], [17, 11], [16, 12], [15, 13]],
];
// two cells wide, corner to corner across the speaker
const MUTE_LINE: Cell[] = [];
for (let i = 0; i <= 15; i++) { const x = Math.round(2 + i * 16 / 15), y = Math.round(14 - i * 13 / 15); MUTE_LINE.push([x, y], [x + 1, y]); }

function cells(list: Cell[], color: string, outline = false) {
  if (outline) {
    g.fillStyle = NAVY;
    for (const [x, y] of list) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) g.fillRect(x + dx, y + dy, 1, 1);
  }
  g.fillStyle = color;
  for (const [x, y] of list) g.fillRect(x, y, 1, 1);
}

let lastKey = "";
function draw(t: number) {
  const playing = musicPlaying();
  // waves build outward (1, 2, 3 arcs, the newest in white) while music plays; one still arc when nothing plays
  const k = playing ? 1 + Math.floor(t * 4) % 3 : -1;
  const key = `${muted}|${k}`;
  if (key === lastKey) return;
  lastKey = key;
  g.clearRect(0, 0, W, H);
  cells(SPEAKER, BLUE, true);
  g.fillStyle = WHITE; g.fillRect(2, 6, 1, 1); g.fillRect(5, 5, 1, 1);
  if (!muted) ARCS.forEach((a, i) => { if (k < 0 ? i === 0 : i < k) cells(a, i === k - 1 ? WHITE : BLUE); });
  if (muted) cells(MUTE_LINE, RED);
  btn.title = btn.ariaLabel = muted ? "Sound off: click to turn on" : "Sound on: click to mute";
}

/** Call once a frame. `visible` is false during live games and on touch devices. */
export function updateSpeaker(visible: boolean, t: number) {
  btn.style.display = visible ? "block" : "none";
  if (visible) draw(t);
}
