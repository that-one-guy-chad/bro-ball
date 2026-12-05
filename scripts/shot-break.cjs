const { chromium } = require("/opt/node22/lib/node_modules/playwright");
const out = process.argv[2];
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 960, height: 540 } });
  const errs = []; p.on("pageerror", (e) => errs.push(String(e)));
  await p.goto("file://" + process.cwd() + "/dist/index.html");
  await p.waitForTimeout(1700); await p.click("#game");
  await p.keyboard.press("KeyD"); await p.waitForTimeout(2500);
  await p.keyboard.press("KeyR"); await p.waitForTimeout(200);
  await p.evaluate(() => { const s = window.__dunk.state; s.players[0].z = 34; s.players[0].x = 66; });
  await p.keyboard.down("KeyW"); await p.waitForTimeout(500);
  await p.keyboard.down("KeyL"); await p.keyboard.up("KeyW"); await p.waitForTimeout(400); await p.keyboard.up("KeyL");
  await p.waitForTimeout(300);
  await p.screenshot({ path: out + "/break.png" });
  console.log(errs, await p.evaluate(() => window.__dunk.state.players[0].lastBreak));
  await b.close();
})();
