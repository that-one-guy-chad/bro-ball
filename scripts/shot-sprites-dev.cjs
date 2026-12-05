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
  await p.waitForFunction(() => window.__dunk.screen === "game", null, { timeout: 15000 });
  await p.waitForTimeout(1300);
  const st = () => p.evaluate(() => { const s = window.__dunk.state, q = s.players[0]; return { x: q.x.toFixed(1), z: q.z.toFixed(1), y: q.y.toFixed(1), act: q.action, dunk: !!q.dunk, air: q.airborne, ball: s.ball.state }; });
  // dunk: run at the hoop on turbo, press L
  await p.keyboard.down("KeyD"); await p.keyboard.down("Space");
  await p.waitForTimeout(1700);
  await p.screenshot({ path: out + "/run.png" });
  await p.keyboard.press("KeyL");
  console.log("press", JSON.stringify(await st()));
  for (const [ms, n] of [[60, "d1"], [150, "d2"], [150, "d3"], [200, "d4"], [250, "d5"], [300, "d6"]]) { await p.waitForTimeout(ms); await p.screenshot({ path: out + `/${n}.png` }); console.log(n, JSON.stringify(await st())); }
  await p.keyboard.up("KeyD"); await p.keyboard.up("Space");
  await p.waitForTimeout(2500);
  // jumper: reset with R puts the ball back at x 60
  await p.keyboard.press("KeyR"); await p.waitForTimeout(400);
  await p.keyboard.down("KeyL");
  await p.waitForTimeout(16);
  await p.screenshot({ path: out + "/j0.png" }); console.log("j0", JSON.stringify(await st()));
  await p.waitForTimeout(250);
  await p.screenshot({ path: out + "/j1.png" });
  await p.keyboard.up("KeyL");
  await p.waitForTimeout(120);
  await p.screenshot({ path: out + "/j2.png" });
  await p.waitForTimeout(350);
  await p.screenshot({ path: out + "/j3.png" });
  // tap test: 1 ms tap must still start a shot
  await p.waitForTimeout(1500);
  await p.keyboard.press("KeyR"); await p.waitForTimeout(400);
  await p.evaluate(() => { window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyL" })); window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyL" })); });
  await p.waitForTimeout(100);
  console.log("tap", JSON.stringify(await st()), JSON.stringify(await p.evaluate(() => window.__dunk.state.players[0].lastShot)));
  console.log(errs);
  await b.close();
})();
