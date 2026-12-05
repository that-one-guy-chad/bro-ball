// BRO BALL wordmark: italic pixel block letters with a navy outline, Carolina-blue shadow and chrome fill Baked once to a small offscreen canvas, then drawn scaled up with no smoothing.

const GLYPHS: Record<string, string[]> = {
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  N: ["10001", "11001", "10101", "10101", "10011", "10001", "10001"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
};

export const LOGO_W = 200;
export const LOGO_H = 46;
const S = 4, SHEAR = 0.25, TEXT_X = 5, TEXT_Y = 7;

let baked: HTMLCanvasElement | null = null;

function bake(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = LOGO_W; c.height = LOGO_H;
  const g = c.getContext("2d")!;
  const W = LOGO_W, H = LOGO_H;
  const rect = (x: number, y: number, w: number, h: number, col: string) => { g.fillStyle = col; g.fillRect(x, y, w, h); };

  // text mask
  const m = new Uint8Array(W * H);
  const set = (a: Uint8Array, x: number, y: number) => { if (x >= 0 && y >= 0 && x < W && y < H) a[y * W + x] = 1; };
  let cx = TEXT_X;
  for (const ch of "BRO BALL") {
    if (ch === " ") { cx += 3 * S + S; continue; }
    const gl = GLYPHS[ch];
    for (let gy = 0; gy < 7; gy++) for (let gx = 0; gx < 5; gx++) {
      if (gl[gy][gx] !== "1") continue;
      for (let oy = 0; oy < S; oy++) {
        const row = gy * S + oy, off = Math.round((7 * S - 1 - row) * SHEAR);
        for (let ox = 0; ox < S; ox++) set(m, cx + gx * S + ox + off, TEXT_Y + row);
      }
    }
    cx += 5 * S + S;
  }
  const paint = (a: Uint8Array, fn: (x: number, y: number) => string, dx = 0, dy = 0) => {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (a[y * W + x]) rect(x + dx, y + dy, 1, 1, fn(x, y));
  };
  const outline = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!m[y * W + x]) continue;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) set(outline, x + dx, y + dy);
  }
  for (let i = 4; i >= 1; i--) paint(outline, () => "#3a86c8", i, i);
  paint(outline, () => "#13294b");
  paint(m, (_x, y) => {
    const t = (y - TEXT_Y) / (7 * S);
    return t <= 0.1 ? "#ffffff" : t <= 0.3 ? "#e6eaee" : t <= 0.55 ? "#a2aaad" : t <= 0.8 ? "#6b7480" : "#3a4150";
  });

  return c;
}

/** Draws the logo centered on `cx`, top edge at `top`, at an integer pixel scale. */
export function drawLogo(g: CanvasRenderingContext2D, cx: number, top: number, scale: number) {
  baked ??= bake();
  const prev = g.imageSmoothingEnabled;
  g.imageSmoothingEnabled = false;
  g.drawImage(baked, Math.round(cx - (LOGO_W * scale) / 2), Math.round(top), LOGO_W * scale, LOGO_H * scale);
  g.imageSmoothingEnabled = prev;
}
