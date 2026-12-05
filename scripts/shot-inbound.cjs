const { chromium } = require("/opt/node22/lib/node_modules/playwright");
const out = process.argv[2];
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 960, height: 540 } });
  const errs = []; p.on("pageerror", (e) => errs.push(String(e)));
  await p.goto("file://" + process.cwd() + "/dist/index.html");
  await p.waitForTimeout(1700); await p.click("#game");
  // P1 on EHAUS so P1 is the one inbounding after HOJO scores
  await p.evaluate(() => { window.__dunk.join("kb1", 1, "general"); window.__dunk.start(); });
  await p.waitForTimeout(500);
  await p.evaluate(() => {
    const s = window.__dunk.state; s.phase = "play"; s.clockRunning = true;
    const shooter = s.players[0]; shooter.x = 84; shooter.z = 25;
    s.ball.state = "held"; s.ball.holder = 0; s.ball.flight = null;
    shooter.dunk = null; shooter.hasShotInAir = false;
  });
  // force the CPU shooter to dunk by faking a score
  await p.waitForFunction(() => ["setup", "inbound"].includes(window.__dunk.state.phase), null, { timeout: 30000 }).catch(() => {});
  await p.waitForTimeout(400);
  await p.screenshot({ path: out + "/inb-setup.png" });
  await p.waitForFunction(() => window.__dunk.state.phase === "inbound", null, { timeout: 5000 }).catch(() => {});
  await p.waitForTimeout(300);
  await p.screenshot({ path: out + "/inb-wait.png" });
  const info = await p.evaluate(() => { const s = window.__dunk.state; return { phase: s.phase, inb: s.inbounder, score: s.score }; });
  await p.keyboard.press("KeyK"); await p.waitForTimeout(100);
  console.log(errs, info, await p.evaluate(() => window.__dunk.state.phase));
  await b.close();
})();
