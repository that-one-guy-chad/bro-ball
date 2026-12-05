const { chromium } = require("/opt/node22/lib/node_modules/playwright");
const out = process.argv[2];
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 960, height: 540 } });
  const errs = [];
  p.on("pageerror", (e) => errs.push(String(e)));
  await p.goto("file://" + process.cwd() + "/dist/index.html");
  await p.waitForTimeout(1800);
  await p.click("#game");
  await p.keyboard.press("KeyD");
  const t0 = Date.now();
  await p.waitForFunction(() => window.__dunk.screen === "game", null, { timeout: 20000 });
  console.log("dev load ms", Date.now() - t0);
  await p.waitForTimeout(800);
  // get rid of the ball with a quick jumper, then steal swipe and a rebound jump
  await p.keyboard.press("KeyL"); await p.waitForTimeout(1600);
  await p.keyboard.press("KeyK"); await p.waitForTimeout(140); await p.screenshot({ path: out + "/steal.png" });
  await p.waitForTimeout(900);
  await p.keyboard.press("KeyL"); await p.waitForTimeout(250); await p.screenshot({ path: out + "/jump.png" });
  // full game: snapshot whenever someone passes, shoves or blocks
  await p.keyboard.press("Escape"); await p.waitForTimeout(100); await p.keyboard.press("KeyQ"); await p.waitForTimeout(300);
  await p.evaluate(() => { window.__dunk.join("kb2", 0); window.__dunk.start(); });
  await p.waitForFunction(() => window.__dunk.screen === "game", null, { timeout: 20000 });
  const want = { pass: 0, shove: 0, block: 0 };
  for (let i = 0; i < 400 && (want.pass < 1 || want.shove < 1 || want.block < 1); i++) {
    await p.waitForTimeout(50);
    const k = await p.evaluate(() => { const s = window.__dunk.state, f = s.ball.flight;
      if (f && f.kind === "pass" && f.t > 0.08 && f.t < 0.15) return "pass";
      if (s.players.some((q) => q.swipeT > 0.18 && q.swipeKind === "shove")) return "shove";
      if (f && f.kind === "shot" && s.players.some((q) => q.airborne && q.team !== s.players[f.by].team && q.jumpT > 0.15)) return "block";
      return null; });
    if (k && want[k] < 1) { want[k]++; await p.screenshot({ path: out + `/${k}.png` }); }
  }
  console.log(JSON.stringify(want));
  const ft = await p.evaluate(() => new Promise((res) => { const ts = []; let n = 0; const f = (t) => { ts.push(t); if (++n < 120) requestAnimationFrame(f); else res(ts); }; requestAnimationFrame(f); }));
  const d = ft.slice(1).map((t, i) => t - ft[i]).sort((a, b) => a - b);
  console.log("frame ms median", d[60].toFixed(1), "p95", d[113].toFixed(1), errs);
  await b.close();
})();
