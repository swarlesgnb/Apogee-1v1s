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

// Keep both paths as arguments. A Windows command shell splits a checkout or
// temporary folder with spaces before the fixture writer can open it.
const player = spawn(process.execPath, [require.resolve("tsx/cli"), join(__dirname, "aimUiRuns.ts"), stats], {
  cwd: root, stdio: ["pipe", "pipe", "inherit"], env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" },
});
player.on("error", (error) => { console.error(error); app.exit(1); });
player.on("exit", (code) => { if (code) { console.error("Fixture writer exited", code); app.exit(1); } });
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
  // The synthetic history can complete quests during the initial scan. Their
  // dialogs own the keyboard until the player acknowledges them.
  await wait(600);
  for (let i = 0; i < 10 && await run(`!document.getElementById("celebrate").hidden`); i++) {
    await click("#celebrateClose");
  }
  assert.ok(await run(`document.getElementById("celebrate").hidden`), "startup awards acknowledged");
  await click("#railShortcuts");
  assert.ok(await run(`document.getElementById('practiceShortcuts').open`));
  await click("#practiceShortcuts button");
  await click(".aim-plan summary");
  assert.ok(await run(`document.querySelector(".aim-steplist li").checkVisibility()`));
  await click(".aim-plan summary");
  assert.ok(await run(`document.querySelectorAll('#coachToday .aim-star').length === 6`));
  assert.equal(await run(`document.querySelectorAll('.nav > .tab:not([hidden]), .nav .nav-hub').length`), 5);
  await shot("1-today");
  pass("Today opens with a focus, six skills and one button; the menu has five places");

  // Last year's story. Fresh only in January and February, and always on the orbit card.
  const fresh = (await view()).story.fresh;
  assert.equal(fresh, new Date().getMonth() < 2);
  assert.equal(await run(`!!document.querySelector(".mo-banner")`), fresh);
  await click('#coachToday .mo-card [data-mo="story"]');
  await wait(3000);
  await shot("10-story");
  const titles = [];
  for (let i = 0; i < 14; i++) {
    titles.push(await run(`document.querySelector(".mo-words h1").innerText`));
    assert.ok(await run(`(()=>{const e=document.querySelector(".mo-stage");return e.scrollWidth-e.clientWidth<=2&&e.scrollHeight-e.clientHeight<=2})()`), "a scene fits the window: " + titles.at(-1));
    if (!(await run(`!!document.querySelector('[data-mo="next"]')`))) break;
    await run(`document.querySelector(".mo-stage").dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowRight",bubbles:true}))`);
    await wait(350);
  }
  assert.ok(titles.length >= 5 && titles[0].startsWith("Your ") && titles.at(-1).startsWith("Now "), titles.join(" / "));
  await shot("11-story-end");
  await click('[data-mo="close"]');
  await until(`!document.querySelector(".mo-banner")`, "the banner put away once it has been watched");
  for (const layout of ["landscape", "portrait"]) {
    const card = await run(`apogee.shareCard("year","${layout}","preview")`);
    assert.ok(card.ok, card.error);
    writeFileSync(join(out, `year-${layout}.png`), Buffer.from(card.png.split(",")[1], "base64"));
  }
  pass("Last year plays as a story, and comes out as a picture in both shapes");

  // Thirty flicks by a hand that always goes past, with real pointer events.
  await click('#coachToday [data-mo="flicks"]');
  await shot("12-flicks-start");
  const aim = () => run(`(()=>{const t=document.querySelector(".mo-target");if(!t)return null;const b=t.getBoundingClientRect();return [b.x+b.width/2,b.y+b.height/2]})()`);
  const send = (type, [x, y]) => win.webContents.sendInputEvent({ type, x: Math.round(x), y: Math.round(y), ...(type === "mouseMove" ? {} : { button: "left", clickCount: 1 }) });
  let hand = [700, 300];
  const glide = async (to, n) => { const from = hand; for (let i = 1; i <= n; i++) { const u = i / n, s = 10 * u ** 3 - 15 * u ** 4 + 6 * u ** 5; hand = [from[0] + (to[0] - from[0]) * s, from[1] + (to[1] - from[1]) * s]; send("mouseMove", hand); await wait(9); } };
  for (let i = 0; i <= 30; i++) {
    const to = await aim();
    assert.ok(to, "a target " + i);
    if (i) { const d = Math.hypot(to[0] - hand[0], to[1] - hand[1]), k = (d + 45) / d; await glide([hand[0] + (to[0] - hand[0]) * k, hand[1] + (to[1] - hand[1]) * k], 14); await wait(25); }
    await glide(to, 6);
    send("mouseDown", to); send("mouseUp", to); await wait(30);
  }
  await until(`!!document.querySelector(".mo-paths")`, "the flicks read");
  await wait(1600);
  await shot("13-flicks");
  assert.ok((await run(`document.querySelector(".mo-verdict h1").innerText`)).includes("past the target"), await run(`document.querySelector(".mo-verdict").innerText`));
  assert.equal(await run(`document.querySelectorAll(".mo-paths polyline").length`), 30);
  await click('[data-mo="use"]');
  await until(`!document.querySelector(".mo-stage[open]")`, "the flick test put away");
  await until(`document.querySelector("#coachToday .aim-skill").innerText.includes("Static Clicking")`, "a session built on the flick test");
  const told = (await view()).report.skills.find((s) => s.skill === "Static Clicking");
  assert.ok(told.fault === "overflick" || told.severity >= 0.7, JSON.stringify([told.fault, told.severity]));
  pass("The flick test watches the real pointer, and the coach can work from it");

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
      assert.equal(new Set(tops).size, 1, "every step of the session strip sits on one line: " + tops);
      // The buttons you need mid-session stay on screen in a small window, wherever it is scrolled.
      const size = win.getContentSize(), least = win.getMinimumSize();
      win.setMinimumSize(300, 300);
      for (const [w, h] of [[940, 560], [640, 620]]) {
        win.setContentSize(w, h); await wait(300);
        const off = await run(`(()=>{const s=document.querySelector(".scroll");s.scrollTop=0;return [...document.querySelectorAll('.aim-live [data-aim="launch"],.aim-live [data-aim="skip"],.aim-live [data-aim="finish"],.aim-live .aim-actions button')].filter(b=>{const r=b.getBoundingClientRect();return r.top<0||r.bottom>innerHeight}).map(b=>b.textContent)})()`);
        assert.deepEqual(off, [], "run controls on screen at " + w + "x" + h);
        await shot("live-" + w);
      }
      win.setContentSize(...size); win.setMinimumSize(...least); await wait(300); }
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
  await until(`!!document.querySelector(".aim-done .mo-now")`, "today on this year's orbit");
  assert.equal((await view()).orbit.now.days.at(-1).n, (await view()).orbit.now.today);
  await wait(900);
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
      if (s === "home") {
        assert.ok(await run(`document.querySelector('.aim-hero .aim-go').getBoundingClientRect().bottom <= innerHeight`), "session start is above the fold");
        assert.ok(await run(`document.querySelector('.nav').scrollWidth <= document.querySelector('.nav').clientWidth + 1`), "rail fits");
      }
      await shot(`w${w}-${s}`);
    }
  }
  pass("Nothing spills sideways at three window sizes");
}

process.env.APOGEE_STATS_DIR = stats;
for (const flag of ["--fresh"]) if (!process.argv.includes(flag)) process.argv.push(flag);
void hear().then(() => require(join(root, "dist", "app", "main.cjs")));
