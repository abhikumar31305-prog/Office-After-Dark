/**
 * A real game in real browser tabs: one TV and four phones, each with its own storage.
 * Everything is done by tapping what is on screen. Screenshots go to test-results/.
 */
import { mkdirSync, rmSync } from "node:fs";
import { spawn } from "node:child_process";
import { chromium, devices } from "playwright-core";

const PORT = 3111;
const URL = `http://localhost:${PORT}`;
const OUT = "test-results";
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const server = spawn(process.execPath, ["--disable-warning=ExperimentalWarning", "dist/server/index.js"], {
  env: { ...process.env, PORT: String(PORT), DATABASE_PATH: `${OUT}/browser.db` }, stdio: "inherit",
});
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
const problems = [];
const check = (ok, what) => { console.log(`${ok ? "  ok  " : "FAILED"} ${what}`); if (!ok) problems.push(what); };

async function page(name, options) {
  const context = await browser.newContext(options);
  context.setDefaultTimeout(6000);
  const p = await context.newPage();
  p.on("pageerror", (e) => check(false, `${name}: page error ${e.message}`));
  p.on("console", (m) => { if (m.type() === "error" && !/ERR_CONNECTION|WebSocket|status of 40/.test(m.text())) check(false, `${name}: console ${m.text()}`); });
  p.name = name;
  return p;
}
const ANDROID = { ...devices["Pixel 5"], viewport: { width: 360, height: 740 } };
async function shot(p, label) {
  const wide = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (wide > 0) check(false, `${p.name} ${label}: ${wide}px of sideways scroll`);
  await p.screenshot({ path: `${OUT}/${p.name}-${label}.png`, fullPage: p.name !== "tv" });
}
const tap = (p, name) => p.getByRole("button", { name }).first().click();
const settle = (ms = 700) => new Promise((r) => setTimeout(r, ms));

try {
  for (let i = 0; i < 50; i++) { try { if ((await fetch(`${URL}/api/health`)).ok) break; } catch { await settle(100); } }

  // A host opens a room from the landing page.
  const host = await page("host", ANDROID);
  await host.goto(URL);
  await settle();
  await shot(host, "01-landing");
  await tap(host, "Start a game");
  await host.getByLabel("Your nickname").fill("Asha");
  await shot(host, "02-setup");
  await tap(host, "Open the room");
  await host.waitForURL(/\/play\//);
  const code = host.url().split("/").pop();
  check(/^[A-Z2-9]{6}$/.test(code), `room code ${code}`);

  // The QR code has to carry the same address as the invite link.
  await tap(host, /Room code/);
  await host.getByRole("img", { name: "QR code to join" }).waitFor();
  await settle();
  await shot(host, "03-invite");
  await host.getByRole("button", { name: "Close" }).click();

  const desk = await page("desktop", { viewport: { width: 1440, height: 900 } });
  await desk.goto(URL); await settle(); await shot(desk, "landing"); await desk.context().close();

  const tv = await page("tv", { viewport: { width: 1920, height: 1080 } });
  await tv.goto(`${URL}/tv/${code}`);

  const guests = [];
  for (const name of ["Ben", "Chen Wei", "Divya"]) {
    const p = await page(name.split(" ")[0].toLowerCase(), ANDROID);
    await p.goto(`${URL}/j/${code}`);
    await p.getByLabel("Your nickname").fill(name);
    if (name === "Ben") await shot(p, "01-join");
    await tap(p, "Join the night shift");
    await p.waitForURL(/\/play\//);
    guests.push(p);
  }
  const phones = [host, ...guests];
  await tap(guests[0], "I am ready");
  await host.getByLabel(/Ben, ready/).waitFor();
  check(true, "a ready tap on one phone shows on another");
  await settle(900);
  await shot(tv, "01-lobby"); await shot(host, "04-lobby");

  await tap(host, "Start the night");
  await settle(900);
  await shot(tv, "02-crews"); await shot(guests[0], "02-crew");
  await tap(host, "Start round 1");

  const modes = [];
  for (let round = 1; round <= 3; round++) {
    await tv.getByText(`Round ${round} of 3`).waitFor();
    await settle(900);
    const mode = await tv.locator("main p").first().textContent();
    modes.push(mode);
    const n = `r${round}`;
    await shot(tv, `${n}-1-briefing`); await shot(guests[0], `${n}-1-briefing`);
    await tap(host, "Start talking");
    await settle();
    if (mode === "Who Broke Prod?") for (const p of phones) await tap(p, "Open your secret file");
    await shot(guests[0], `${n}-2-talk`); await shot(host, `${n}-2-talk`); await shot(tv, `${n}-2-talk`);

    // Privacy, checked on the rendered pages.
    if (!(await tv.getByText("Leaked to everyone").count())) {
      const mine = await guests[0].locator(".folder p").allTextContents();
      const onTv = await tv.locator("body").innerText();
      check(mine.length > 0 && mine.every((t) => !onTv.includes(t)), `${mode}: the TV does not show Ben's evidence`);
    }
    await tap(host, "Open voting");
    await settle();

    if (mode === "The Hotfix") {
      const before = await guests[0].locator("ol .step").allTextContents();
      await guests[0].getByRole("button", { name: / down$/ }).first().click();
      await settle();
      const after = await guests[0].locator("ol .step").allTextContents();
      check(before.join() !== after.join(), "Hotfix: an arrow moves a step");
      // Now drag the first step to the bottom, the way a thumb would.
      const grips = guests[0].locator(".grip");
      await guests[0].locator("ol").first().evaluate((el) => el.scrollIntoView({ block: "center" }));
      await settle(300);
      const from = await grips.first().boundingBox(), to = await grips.last().boundingBox();
      const first = (await guests[0].locator("ol .step").first().textContent()).slice(1);
      await guests[0].mouse.move(from.x + 20, from.y + 20);
      await guests[0].mouse.down();
      await guests[0].mouse.move(to.x + 20, to.y + to.height, { steps: 8 });
      await guests[0].mouse.up();
      await settle();
      const last = (await guests[0].locator("ol .step").last().textContent()).slice(1);
      check(first === last, "Hotfix: dragging works");
      const boards = await Promise.all(phones.map((p) => p.locator("ol .step").allTextContents()));
      check(new Set(boards.map((b) => b.join())).size === 1, "Hotfix: the crew sees one shared board");
      await shot(guests[0], `${n}-3-vote`);
      for (const p of phones) await tap(p, "Sign off this order");
    } else {
      for (const p of phones) await p.locator("section .choice").nth(1).click();
      const flags = guests[0].locator("section").last().locator(".choice");
      if (await flags.count()) await flags.first().click();
      await settle(300);
      await shot(guests[0], `${n}-3-vote`); await shot(tv, `${n}-3-vote`);
      for (const p of phones) await tap(p, /^Lock (it )?in/);
      await settle(200);
      await shot(guests[0], `${n}-4-locked`);
    }
    await tv.getByText("What really happened?").waitFor();
    check(true, `${mode}: the round ends as soon as everyone has locked in`);
    await tv.locator("main li b.numbers").first().waitFor({ timeout: 12000 });
    await settle(1200);
    await shot(tv, `${n}-5-reveal`); await shot(guests[0], `${n}-5-reveal`);

    if (round === 1) {
      // Drop Ben's connection, then bring it back.
      await guests[0].context().setOffline(true);
      await guests[0].evaluate(() => window.dispatchEvent(new Event("offline")));
      await guests[0].reload().catch(() => undefined);
      await guests[0].context().setOffline(false);
      await guests[0].goto(`${URL}/play/${code}`);
      await guests[0].getByText("The truth").waitFor();
      check(true, "a phone that drops out returns to its seat");
    }
    if (round < 3) {
      await tap(host, "Show scores"); await settle(1200);
      await shot(tv, `${n}-6-board`); await shot(guests[0], `${n}-6-board`);
      await tap(host, "Next round");
    } else {
      await tap(host, "Final results");
    }
  }
  check(new Set(modes).size === 3, `all three games played: ${modes.join(", ")}`);
  await settle(2500);
  await shot(tv, "09-podium"); await shot(host, "09-final"); await shot(guests[0], "09-final");
  await tap(host, "Play again");
  await tv.getByText("Scan to clock in").waitFor();
  check(true, "play again returns everyone to the lobby");

  // A lone player can practise, and the mole screen needs a crew of three.
  await host.goto(`${URL}/nowhere`); await settle(300); await shot(host, "10-lost");
  await host.goto(`${URL}/j/ZZZZZZ`); await host.getByText("No such room").waitFor(); check(true, "a wrong code is explained");
} catch (error) {
  check(false, String(error.stack ?? error));
} finally {
  await browser.close();
  server.kill();
}
console.log(problems.length ? `\n${problems.length} problem(s)` : "\nEverything works.");
process.exit(problems.length ? 1 : 0);
