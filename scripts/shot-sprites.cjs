const { chromium } = require("/opt/node22/lib/node_modules/playwright");
const out = process.argv[2];
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 960, height: 540 } });
  const errs = [];
  p.on("pageerror", (e) => errs.push(String(e)));
  p.on("console", (m) => { if (m.type() === "error" && !/font|ERR_CERT/i.test(m.text())) errs.push(m.text()); });
  await p.goto("file://" + process.cwd() + "/dist/index.html");
  await p.waitForTimeout(1800);
  await p.click("#game");
  await p.keyboard.press("KeyL"); // home -> select
  await p.waitForTimeout(150);
  await p.keyboard.press("KeyL"); // lock in
  await p.waitForTimeout(150);
  await p.keyboard.press("Space");
  await p.waitForTimeout(150);
  await p.screenshot({ path: out + "/loading.png" });
  const t0 = Date.now();
  await p.waitForFunction(() => window.__dunk.screen === "game", null, { timeout: 15000 });
  console.log("load ms", Date.now() - t0);
  await p.waitForTimeout(2500);
  await p.screenshot({ path: out + "/g1.png" });
  await p.keyboard.down("KeyD"); await p.keyboard.down("Space");
  await p.waitForTimeout(700);
  await p.screenshot({ path: out + "/g2.png" });
  await p.keyboard.up("KeyD"); await p.keyboard.up("Space");
  for (let i = 0; i < 6; i++) { await p.waitForTimeout(1500); await p.screenshot({ path: out + `/g${3 + i}.png` }); }
  // frame timing
  const ft = await p.evaluate(() => new Promise((res) => { const ts = []; let n = 0; const f = (t) => { ts.push(t); if (++n < 120) requestAnimationFrame(f); else res(ts); }; requestAnimationFrame(f); }));
  const d = ft.slice(1).map((t, i) => t - ft[i]); d.sort((a, b) => a - b);
  console.log("frame ms median", d[60].toFixed(1), "p95", d[113].toFixed(1));
  const s = await p.evaluate(() => { const st = window.__dunk.state; return { score: st.score, clock: st.clock, phase: st.phase }; });
  console.log(JSON.stringify(s), errs);
  await b.close();
})();
