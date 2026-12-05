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
  await p.waitForTimeout(2500); // tip comes down
  await p.keyboard.down("KeyD"); await p.keyboard.down("Space");
  await p.waitForTimeout(1200);
  await p.screenshot({ path: out + "/dev1.png" });
  await p.keyboard.up("Space"); await p.keyboard.up("KeyD");
  const s = await p.evaluate(() => { const st = window.__dunk.state; return { n: st.players.length, ball: st.ball.state, x: st.players[0].x, dev: st.settings.dev, screen: window.__dunk.screen }; });
  await p.keyboard.down("KeyL"); await p.waitForTimeout(420); await p.keyboard.up("KeyL");
  await p.waitForTimeout(500);
  await p.screenshot({ path: out + "/dev2.png" });
  console.log(JSON.stringify(s), errs);
  await b.close();
})();
