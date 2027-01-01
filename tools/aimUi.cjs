/**
 * Plays whole practice sessions through the real bundled client.
 *
 *   npm run validate:aim-ui
 *
 * Runs dist/app/main.cjs with a throwaway profile and a made-up stats folder. Every run is
 * a stats file written into that folder, so what is under test is the path a real run
 * takes: the watcher, the parser, the coach, and the screen. Only opening Steam is stubbed.
 */
const electron = require("electron");
const { app } = electron;
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { mkdirSync, mkdtempSync, writeFileSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join, resolve } = require("node:path");

const root = resolve(__dirname, "..");
const out = join(root, ".cache", "aim-ui");
mkdirSync(out, { recursive: true });
const stats = join(mkdtempSync(join(tmpdir(), "apogee-aim-")), "FPSAimTrainer", "stats");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
app.commandLine.appendSwitch("disable-backgrounding-occluded-windows");
app.commandLine.appendSwitch("disable-renderer-backgrounding");

const opened = [];
electron.shell.openExternal = async (url) => { opened.push(decodeURIComponent(url)); };

const player = spawn(process.platform === "win32" ? "npx.cmd" : "npx", ["tsx", join(__dirname, "aimUiRuns.ts"), stats], { cwd: root, stdio: ["pipe", "pipe", "inherit"], shell: process.platform === "win32" });
const heard = [];
let waiting = null;
player.stdout.on("data", (d) => { for (const l of String(d).split("\n").filter(Boolean)) { if (waiting) { waiting(l); waiting = null; } else heard.push(l); } });
const hear = () => heard.length ? Promise.resolve(heard.shift()) : new Promise((r) => { waiting = r; });

let passed = 0;
const pass = (what) => { passed++; console.log("PASS: " + what); };
const errors = [];

app.on("browser-window-created", (_e, win) => {
  if (app.__aimWin) return;
  app.__aimWin = win;
  win.webContents.on("console-message", (_ev, level, message) => { if (level >= 3) errors.push(message); });
  win.webContents.once("did-finish-load", () => void drive(win).then(() => {
    assert.deepEqual(errors, [], "renderer errors");
    console.log(`PASS: ${passed} aim coach checks in the real client`);
    player.kill(); app.exit(0);
  }).catch((err) => { console.error(err); player.kill(); app.exit(1); }));
});

async function drive(win) {
  win.setSize(1440, 1000);
  const run = (js) => win.webContents.executeJavaScript(js, true);
  const until = async (js, what, ms = 15000) => {
    for (const end = Date.now() + ms; Date.now() < end; await wait(120)) if (await run(js)) return;
    await shot("failed");
    throw new Error("never happened: " + what + "\n" + await run(`document.getElementById("coachToday").innerText.slice(0,900)`));
  };
  const click = async (sel) => {
    assert.ok(await run(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e||e.disabled||!e.checkVisibility())return false;e.click();return true})()`), "can press " + sel);
    await wait(250);
  };
  const shot = async (name) => { await wait(350); win.webContents.invalidate(); await wait(120); writeFileSync(join(out, name + ".png"), (await win.webContents.capturePage()).toPNG()); };
  const view = () => run(`apogee.aim().then(r=>r.view)`);
  const liveBlock = async () => { const s = (await view()).session; return s && s.startedAt ? s.blocks[s.at] : null; };
  const play = async (scenario, skill = 0.36) => {
    // Stats file names carry whole seconds.
    await wait(1050);
    player.stdin.write(scenario + "\t" + skill + "\n");
    const line = await hear();
    assert.ok(line.startsWith("ran"), line);
    return Number(line.split("\t")[2]);
  };
  const tries = () => view().then((v) => (v.session?.startedAt ? v.session.blocks.reduce((n, b) => n + b.attempts.length, 0) : Infinity));
  const playAndSee = async (scenario, skill) => {
    const before = await tries();
    const score = await play(scenario, skill);
    for (const end = Date.now() + 12000; Date.now() < end; await wait(150)) if (await tries() > before) return score;
    throw new Error("a run on " + scenario + " was not counted");
  };

  await run(`openScreen("home")`);
  await until(`!!document.querySelector('#coachToday [data-aim="start"]')`, "a planned session", 30000);
  assert.ok(await run(`document.querySelectorAll('#coachToday .aim-star').length === 6`));
  assert.equal(await run(`document.querySelectorAll('.nav > .tab:not([hidden]), .nav .nav-hub').length`), 5);
  await shot("1-today");
  pass("Today opens with a focus, six skills and one button; the menu has five places");

  for (const [key, screen] of [["2", "mixtape"], ["3", "queue"], ["4", "profile"], ["5", "theory"], ["1", "home"]]) {
    await run(`document.body.dispatchEvent(new KeyboardEvent("keydown",{key:"${key}",bubbles:true}))`);
    assert.equal(await run(`document.body.dataset.screen`), screen, "key " + key);
  }
  await run(`openScreen("crowns"); openScreen("home")`);
  await click('.nav-group[data-hub="compete"] .nav-hub');
  assert.equal(await run(`document.body.dataset.screen`), "crowns");
  assert.equal(await run(`[...document.querySelectorAll(".nav-group.open")].map(g=>g.dataset.hub).join()`), "compete");
  pass("Number keys reach all five places, and a group opens where it was left");

  await run(`openScreen("queue")`); await wait(400);
  assert.ok(await run(`document.getElementById("aimPreflight").innerText.includes("Not warm yet")`));
  await shot("2-before-a-match");
  pass("The ranked screen says you are cold");

  await run(`openScreen("home")`);
  await click('[data-aim-minutes="15"]');
  await until(`document.querySelector('[data-aim-minutes="15"]').getAttribute("aria-pressed")==="true"`, "15 minutes picked");
  await run(`(()=>{const s=document.getElementById("aimSkill");s.value="Static Clicking";s.dispatchEvent(new Event("change",{bubbles:true}))})()`);
  await until(`document.querySelector("#coachToday .aim-skill").innerText.includes("Static Clicking")`, "the picked skill");
  pass("Length and skill can be changed before starting");

  await click('#coachToday [data-aim="start"]');
  await until(`!!document.querySelector(".aim-live")`, "a live session");
  let b = await liveBlock();
  assert.ok(opened.at(-1).includes(b.scenario), "KovaaK's was opened on the first scenario");
  await shot("3-warm-up");
  await play("Apogee Pong Novice");
  await until(`document.querySelector(".aim-said").innerText.includes("This step is")`, "a word about the wrong scenario");
  assert.equal((await liveBlock()).attempts.length, 0);
  pass("Starting opens the right scenario, and a run on another one is not counted");

  let sawFocus = false, guard = 0;
  while ((b = await liveBlock()) && b.phase !== "call" && guard++ < 30) {
    if (b.phase === "rest") { await click('[data-aim="skip"]'); continue; }
    await playAndSee(b.scenario, b.phase === "focus" && guard % 2 ? 0.2 : 0.42);
    if (b.phase === "focus" && !sawFocus && (await liveBlock())?.id === b.id) { sawFocus = true; await shot("4-focus");
      const tops = await run(`[...document.querySelectorAll(".aim-path-bar i:not(.rest)")].map((x) => Math.round(x.getBoundingClientRect().top))`);
      assert.equal(new Set(tops).size, 1, "every step of the session strip sits on one line: " + tops); }
  }
  assert.ok(sawFocus, "a focus step lasted more than one run");
  assert.equal((await view()).lastRun.scenario.startsWith("Apogee"), true);
  pass("Real stats files carry the session from warm-up through focus and mix");

  b = await liveBlock();
  await until(`!!document.getElementById("aimCall")`, "the call form");
  await shot("5-call");
  await play(b.scenario);
  await until(`document.querySelector(".aim-said").innerText.includes("before your call")`, "the early run refused");
  await run(`document.getElementById("aimCallScore").value="nope";document.getElementById("aimCall").requestSubmit()`);
  await until(`!!document.querySelector(".aim-note")`, "a word about a call that is not a number");
  await run(`document.getElementById("aimCallScore").value="1,000";document.getElementById("aimCall").requestSubmit()`);
  await until(`document.querySelector(".aim-goal").innerText.includes("1,000")`, "the call taken");
  await play(b.scenario);
  await until(`!!document.querySelector(".aim-done")`, "the summary");
  await shot("6-done");
  pass("A called shot needs a number first, and the session ends on it");

  await click('[data-aim-feel="overflick"]');
  await until(`document.querySelector('[data-aim-feel="overflick"]').getAttribute("aria-pressed")==="true"`, "the answer kept");
  await click('[data-aim="dismiss"]');
  const after = await view();
  const heardIt = after.report.skills.find((s) => s.skill === "Static Clicking");
  assert.ok(heardIt.fault === "overflick" || heardIt.severity >= 0.7, JSON.stringify([heardIt.fault, heardIt.severity]));
  assert.equal(after.results.length, 1);
  pass("How it felt changes what the coach thinks of that skill");

  await run(`openScreen("queue")`); await wait(400);
  assert.ok(!(await run(`document.getElementById("aimPreflight").innerText`)).includes("Not warm yet"));
  pass("After the session the ranked screen says you are warm");

  await run(`openScreen("profile")`); await wait(500);
  for (const skill of ["Static Clicking", "Precise Tracking", "Evasive Switching"]) {
    await click(`.aim-skills [data-aim-skill="${skill}"]`);
    assert.ok(await run(`document.querySelector(".aim-detail .aim-skill").innerText.includes(${JSON.stringify(skill)})`));
  }
  await shot("7-your-aim");
  await click(".aim-detail [data-aim-chapter]");
  assert.equal(await run(`document.body.dataset.screen`), "theory");
  const drawn = (i) => run(`(()=>{const c=document.querySelectorAll("#theoryRoot canvas")[${i}];const d=c.getContext("2d").getImageData(0,0,c.width,c.height).data;let n=0;for(let k=3;k<d.length;k+=4)if(d[k])n++;return n})()`);
  await wait(500);
  assert.ok(await drawn(0) > 50 && await drawn(1) > 50, "both films are drawn");
  for (const skill of ["practice", "Static Clicking", "Dynamic Clicking", "Precise Tracking", "Reactive Tracking", "Speed Switching"]) await click(`#theoryRoot [data-aim-chapter="${skill}"]`);
  await shot("8-theory");
  pass("Every skill and every theory chapter opens");

  const last = await run(`practice.scenarios.find(r=>r.runs>5).scenario`);
  const score = await play(last); await wait(1500);
  await run(`renderSettled({verdict:"win",yourMatchScore:.01,theirMatchScore:0,ratingChange:9,ratingAfter:1509,ratingWeight:1,explanation:"",rounds:[{scenario:${JSON.stringify(last)},score:${score},baseline:900,delta:.02,opponentDelta:.01,counted:true}]});openScreen("result")`);
  await until(`!document.getElementById("aimDebrief").hidden`, "the match debrief");
  await shot("9-after-a-match");
  pass("A settled match is followed by how it was played");

  for (const [w, h] of [[1100, 720], [940, 640], [640, 900]]) {
    win.setMinimumSize(300, 300); win.setContentSize(w, h);
    for (const s of ["home", "profile", "theory", "queue"]) {
      await run(`openScreen("${s}")`); await wait(300);
      const over = await run(`(()=>{const e=document.querySelector(".scroll");return e.scrollWidth-e.clientWidth})()`);
      assert.ok(over <= 2, `${s} at ${w} spills ${over}px sideways`);
      await shot(`w${w}-${s}`);
    }
  }
  pass("Nothing spills sideways at three window sizes");
}

process.env.APOGEE_STATS_DIR = stats;
for (const flag of ["--fresh"]) if (!process.argv.includes(flag)) process.argv.push(flag);
void hear().then(() => require(join(root, "dist", "app", "main.cjs")));
