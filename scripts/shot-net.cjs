const { chromium } = require("/opt/node22/lib/node_modules/playwright");
const out = process.argv[2];
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 960, height: 540 } });
  const errs = [];
  p.on("pageerror", (e) => errs.push(String(e)));
  await p.goto("file://" + process.cwd() + "/dist/index.html");
  await p.waitForTimeout(1700);
  await p.click("#game");
  await p.keyboard.press("KeyD");
  await p.waitForTimeout(2500);
  await p.keyboard.press("KeyR");
  await p.waitForTimeout(200);
  // far sideline, then shoot
  await p.evaluate(() => { const s = window.__dunk.state; s.players[0].z = 1; s.players[0].x = 70; });
  await p.waitForTimeout(400);
  await p.keyboard.down("KeyL"); await p.waitForTimeout(250);
  await p.screenshot({ path: out + "/meter-top.png" });
  await p.keyboard.up("KeyL");
  await p.waitForTimeout(1500);
  await p.keyboard.press("KeyR");
  await p.waitForTimeout(200);
  await p.evaluate(() => { const s = window.__dunk.state; s.players[0].z = 25; s.players[0].x = 84; });
  await p.waitForTimeout(100);
  await p.keyboard.down("Space"); await p.keyboard.down("KeyL"); await p.waitForTimeout(80); await p.keyboard.up("KeyL"); await p.keyboard.up("Space");
  // wait until the score lands, then grab a few frames of the net
  await p.waitForFunction(() => window.__dunk.state.phase === "scored", null, { timeout: 4000 }).catch(() => {});
  for (const ms of [40, 120, 300]) { await p.waitForTimeout(ms === 40 ? 40 : ms - 40); await p.screenshot({ path: `${out}/net-${ms}.png`, clip: { x: 640, y: 40, width: 320, height: 300 } }); }
  console.log(errs, await p.evaluate(() => window.__dunk.state.score));
  await b.close();
})();
