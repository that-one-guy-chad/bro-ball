// Performance log. Always sampling (cheap); F3 toggles the overlay, F4 downloads the log, window.__perf.dump() prints it.
// A line is written once a second, and any frame over 50 ms is logged on its own with what the game was doing.
type Spr = { bakes: number; bakeMs: number; bakeMax: number; sprites: number; px: number };
const S: Spr = ((globalThis as unknown as { __spr?: Spr }).__spr ??= { bakes: 0, bakeMs: 0, bakeMax: 0, sprites: 0, px: 0 });

const lines: string[] = [];
let show = false, winStart = performance.now(), frames = 0, worst = 0, slow = 0, simMs = 0, drawMs = 0, hitches = 0;
let prevBakes = 0, prevBakeMs = 0, tag = "";

function push(s: string) { lines.push(s); if (lines.length > 4000) lines.splice(0, 500); if (new URLSearchParams(location.search).has("perf")) console.log(s); }
const mb = (n: number) => (n / 1048576).toFixed(0);

export function perfTag(s: string) { tag = s; }

/** Call once per frame with the frame's real dt (ms) and how long sim and drawing took (ms). */
export function perfFrame(dtMs: number, sim: number, draw: number, screen: string) {
  frames++; simMs += sim; drawMs += draw; if (dtMs > worst) worst = dtMs; if (dtMs > 33) slow++;
  if (dtMs > 50) {
    hitches++;
    push(`${stamp()} HITCH ${dtMs.toFixed(0)}ms (sim ${sim.toFixed(1)} draw ${draw.toFixed(1)}) screen=${screen} ${tag} bakesSoFar=${S.bakes}`);
  }
  const now = performance.now();
  if (now - winStart < 1000) return;
  const el = (now - winStart) / 1000;
  const heap = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? 0;
  const line = `${stamp()} fps=${(frames / el).toFixed(0)} worst=${worst.toFixed(0)}ms slow=${slow} sim=${(simMs / frames).toFixed(1)}ms draw=${(drawMs / frames).toFixed(1)}ms`
    + ` | bakes=${S.bakes - prevBakes} (${(S.bakeMs - prevBakeMs).toFixed(0)}ms, max ${S.bakeMax.toFixed(0)}ms) sprites=${S.sprites} spritePx=${mb(S.px * 4)}MB heap=${mb(heap)}MB | ${screen} ${tag}`;
  push(line);
  if (show) overlay(line);
  prevBakes = S.bakes; prevBakeMs = S.bakeMs; S.bakeMax = 0;
  winStart = now; frames = 0; worst = 0; slow = 0; simMs = 0; drawMs = 0;
}

function stamp() { return (performance.now() / 1000).toFixed(1).padStart(7) + "s"; }

let box: HTMLPreElement | null = null;
function overlay(latest: string) {
  if (!box) {
    box = document.createElement("pre");
    box.style.cssText = "position:fixed;left:0;bottom:0;margin:0;padding:4px 6px;background:#000c;color:#4ef0c8;font:11px monospace;z-index:9;pointer-events:none;white-space:pre-wrap;max-width:100vw";
    document.body.appendChild(box);
  }
  box.style.display = "block";
  box.textContent = lines.slice(-6).join("\n") + (latest ? "" : "");
}

function download() {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/plain" }));
  a.download = `dunkfest-perf-${Date.now()}.log`; a.click();
}

addEventListener("keydown", (e) => {
  if (e.code === "F3") { show = !show; if (!show && box) box.style.display = "none"; e.preventDefault(); }
  if (e.code === "F4") { download(); e.preventDefault(); }
});
addEventListener("error", (e) => push(`${stamp()} ERROR ${e.message} @ ${e.filename}:${e.lineno}`));
addEventListener("unhandledrejection", (e) => push(`${stamp()} REJECTION ${String(e.reason)}`));
document.addEventListener("visibilitychange", () => push(`${stamp()} visibility=${document.visibilityState}`));
if (new URLSearchParams(location.search).has("perf")) show = true;

(window as unknown as { __perf: object }).__perf = { lines, dump: () => lines.join("\n"), download, hitches: () => hitches };
