// Home screen -> select (P1 on WASD keys, P2 on the arrow keys) -> tip off.
const { chromium } = require("/opt/node22/lib/node_modules/playwright");
const out = process.argv[2];
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 960, height: 540 } });
  const errs = []; p.on("pageerror", (e) => errs.push(String(e)));
  await p.goto("file://" + process.cwd() + "/dist/index.html"); await p.waitForTimeout(1800);
  await p.click("#game");
  await p.screenshot({ path: out + "/home.png" });
  await p.keyboard.press("Enter"); await p.waitForTimeout(200);
  await p.keyboard.press("KeyD"); await p.waitForTimeout(80); await p.keyboard.press("KeyS"); await p.waitForTimeout(80);
  await p.keyboard.press("Slash"); await p.waitForTimeout(120); await p.keyboard.press("ArrowRight"); await p.waitForTimeout(150);
  await p.screenshot({ path: out + "/select.png" });
  await p.keyboard.press("KeyL"); await p.waitForTimeout(100); await p.keyboard.press("Slash"); await p.waitForTimeout(200);
  await p.screenshot({ path: out + "/ready.png" });
  await p.keyboard.press("Space");
  await p.waitForFunction(() => window.__dunk.screen === "game", null, { timeout: 20000 });
  const who = await p.evaluate(() => window.__dunk.state.players.map((q) => `${q.name}:${q.custom}:${q.team}`));
  console.log(who.join(" "));
  await p.waitForTimeout(2500); await p.screenshot({ path: out + "/game.png" });
  console.log(errs); await b.close();
})();
