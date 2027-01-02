/**
 * Checks the aim coach: what it reads from a run, what it says about a player, and how a
 * session behaves while it is played.
 *
 * The players are made up with one habit each, so there is a right answer to check against:
 * a player built to fade has to be told they fade. With a stats folder as an argument (or
 * APOGEE_STATS_DIR) it also prints what the coach makes of that folder.
 *
 *   npx tsx src/core/aim/validateAim.ts [statsFolder]
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { appendRun, writeStatsFolder } from "../../../tools/fixtures/syntheticStats.ts";
import { AimService } from "../../app/aimService.ts";
import type { AimState } from "../../app/aimStore.ts";
import { buildYear, kindOf, orbitPoint, tellYear, type YearRun } from "./year.ts";
import { readFlicks, readInput, type FlickInput, type Sample } from "./flicks.ts";
import { loadSeason } from "../season/season.ts";
import { readStatsFolder } from "../stats/folderCache.ts";
import type { ParsedRun } from "../stats/parseStatsFile.ts";
import { buildReport, DAY, noteRun, positionOf, type CoachInput, type CoachRun, type CoachScenario } from "./coach.ts";
import { cmPer360, packMechanics, readMechanics, unpackMechanics, type Mechanics } from "./mechanics.ts";
import { applyRun, buildSession, buildWarmup, callShot, endSession, live, SESSION_LENGTHS, skipBlock, startSession, summarize, type Session } from "./plan.ts";
import { FAULTS, FEEL, isSkill, LENSES, PRINCIPLES, SKILLS, SOURCES, THEORY, type Skill } from "./theory.ts";

let failed = 0, passed = 0;
function check(what: string, ok: boolean, detail?: unknown): void {
  if (ok) passed++;
  else { failed++; console.error(`FAIL  ${what}${detail === undefined ? "" : `  ${JSON.stringify(detail)}`}`); }
}

const season = loadSeason();
const scenarios: CoachScenario[] = season.scenarios.filter((s) => isSkill(s.category)).map((s) => ({
  scenario: s.scenario, label: s.label ?? s.scenario, category: s.category as Skill, family: s.family ?? s.scenario,
  window: s.window ?? 0, focus: (s as { focus?: string }).focus ?? null, rankMaxes: s.rankMaxes,
}));
const NOW = new Date(2026, 11, 20, 18, 0).getTime();

// --- theory ------------------------------------------------------------------------------
const ids = new Set(SOURCES.map((s) => s.id));
const cited = [...Object.values(THEORY), ...Object.values(FAULTS), ...PRINCIPLES].flatMap((x) => x.sources);
check("every cited source exists", cited.every((id) => ids.has(id)), cited.filter((id) => !ids.has(id)));
check("every source is cited", [...ids].every((id) => cited.includes(id)), [...ids].filter((id) => !cited.includes(id)));
check("every source is a link", SOURCES.every((s) => s.url.startsWith("https://")));
check("every fault has drills that exist", Object.values(FAULTS).every((f) => f.lenses.length > 0 && f.lenses.every((l) => LENSES[l])));
check("every answer a player can give leads somewhere", Object.values(FEEL).flat().every((f) => FAULTS[f.key]));
check("the six skills are the season's six", SKILLS.every((s) => scenarios.filter((x) => x.category === s).length >= 16));

// --- mechanics ---------------------------------------------------------------------------
function parsed(gaps: number[], over: Partial<ParsedRun> = {}): ParsedRun {
  let t = 20 * 3600;
  const stamp = (s: number) => { s %= 86_400; return `${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor(s / 60) % 60).padStart(2, "0")}:${(s % 60).toFixed(3).padStart(6, "0")}`; };
  const killRows = [0, ...gaps].map((g, i) => ({ killNumber: i + 1, timestamp: stamp(t += g), ttk: 0.2 }));
  return { scenario: "x", score: 1, weapons: [{ shots: 100, hits: 93 }], killRows, raw: {}, sensScale: "cm/360", horizSens: 30, dpi: 800, fov: 103, ...over } as unknown as ParsedRun;
}
const even = readMechanics(parsed(Array(60).fill(0.5)));
check("an even run reads as even", even.acc === 0.93 && Math.abs(even.pace! - 2) < 0.01 && even.stall === 0 && Math.abs(even.fade!) < 0.06, even);
const fading = readMechanics(parsed([...Array(30).fill(0.4), ...Array(30).fill(0.6)]));
check("a run that slows reads as fading", fading.fade! < -0.2, fading);
const stalls = readMechanics(parsed(Array.from({ length: 60 }, (_, i) => (i % 6 === 0 ? 1.5 : 0.4))));
check("one gap in six being long reads as 1 in 6", Math.abs(stalls.stall! - 1 / 6) < 0.02, stalls);
const paused = readMechanics(parsed(Array(60).fill(0.5), { raw: { "Pause Count": "1" } }));
check("a paused run says nothing about pace", paused.pace === null && paused.acc === 0.93);
check("too few kills says nothing about pace", readMechanics(parsed(Array(8).fill(0.5))).pace === null);
const midnight = readMechanics({ ...parsed(Array(60).fill(0.5)), killRows: parsed(Array(60).fill(0.5)).killRows.map((k, i) => ({ ...k, timestamp: i < 30 ? `23:59:${(45 + i / 2).toFixed(3)}` : `00:00:${((i - 30) / 2).toFixed(3).padStart(6, "0")}` })) } as ParsedRun);
check("a run over midnight keeps its pace", Math.abs(midnight.pace! - 2) < 0.05, midnight);
const repeated = parsed(Array(40).fill(0.5));
repeated.killRows.splice(10, 0, { ...repeated.killRows[9] });
check("a penalty row is not a kill", readMechanics(repeated).pace === readMechanics(parsed(Array(40).fill(0.5))).pace);
check("mechanics survive the disk cache", JSON.stringify(unpackMechanics(packMechanics(stalls))) === JSON.stringify(stalls));
check("Overwatch 5 at 800 DPI is 34.6 cm", Math.abs(cmPer360("Overwatch", 5, 800)! - 34.6) < 0.1, cmPer360("Overwatch", 5, 800));
check("an unknown scale is not guessed", cmPer360("Some Game", 5, 800) === null);

// --- made-up players ---------------------------------------------------------------------
let seed = 7;
const rnd = () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const noise = (n: number) => (rnd() + rnd() + rnd() - 1.5) * n;
const M = (over: Partial<Mechanics> = {}): Mechanics => ({ acc: 0.92, pace: 2, stall: 0.04, fade: -0.02, rough: 0.5, ttk: 0.25, cm: 30, fov: 103, pauses: 0, ...over });
const KIND = (s: CoachScenario) => THEORY[s.category].kind;

/** Plays every skill for thirty days at `level` thresholds into `band`, with one skill's habits changed. */
function player(opts: { band?: number; met?: number; weak?: Skill; weakBy?: number; habit?: (s: CoachScenario, good: number) => Partial<Mechanics>; skills?: readonly Skill[]; cold?: number } = {}): CoachRun[] {
  const { band = 1, met = 3, skills = SKILLS } = opts;
  const runs: CoachRun[] = [];
  for (let d = 30; d >= 1; d--) {
    let t = NOW - d * DAY;
    let n = 0;
    for (const skill of [...skills.slice(d % skills.length), ...skills.slice(0, d % skills.length)]) {
      const pool = scenarios.filter((s) => s.category === skill && s.window === band).slice(0, 3);
      const s = pool[d % pool.length];
      for (let i = 0; i < 3; i++) {
        const good = noise(1);
        n++;
        const warm = opts.cold && n <= opts.cold ? 0.92 : 1;
        const at = s.rankMaxes[Math.max(0, met - 1 - (skill === opts.weak ? opts.weakBy ?? 2 : 0))];
        const tracking = KIND(s) === "tracking";
        const mech = M({ ...(tracking ? { pace: null, stall: null, fade: null, rough: null, ttk: null } : {}), acc: 0.92 + noise(0.005), ...opts.habit?.(s, good) });
        runs.push({ scenario: s.scenario, score: at * (1.0 + good * 0.03) * warm, at: (t += 90_000), mech });
      }
    }
  }
  return runs;
}
const input = (runs: CoachRun[], over: Partial<CoachInput> = {}): CoachInput =>
  ({ runs, scenarios, windowSize: season.windowSize ?? 4, reflections: [], sessions: [], now: NOW, ...over });
const skillOf = (i: CoachInput, skill: Skill) => buildReport(i).skills.find((s) => s.skill === skill)!;
const S = "Static Clicking" as const;
const on = (skill: Skill, m: (good: number) => Partial<Mechanics>) => (s: CoachScenario, good: number) => (s.category === skill ? m(good) : {});

const empty = buildReport(input([]));
check("nobody is judged on nothing", empty.map && empty.focus === null && empty.skills.every((s) => s.level === null && s.fault === "new"));
const first = buildSession({ report: empty, runs: [], scenarios, minutes: 30, now: NOW });
check("a new player gets a look at all six, at Novice", first.kind === "map" && new Set(first.blocks.map((b) => b.skill)).size === 6 && first.blocks.every((b) => b.band === 0));

const steady = buildReport(input(player()));
check("levels land where the scores were put", steady.skills.every((s) => s.level! > 6.5 && s.level! < 8.8), steady.skills.map((s) => s.level));
check("a bad day is never above a good one", steady.skills.every((s) => s.floor! <= s.level!));
const weak = buildReport(input(player({ weak: "Reactive Tracking" })));
check("the weakest skill is the focus", weak.focus === "Reactive Tracking", weak.skills.map((s) => [s.skill, s.level, s.need]));

check("misses on static read as rushing", skillOf(input(player({ habit: on(S, () => ({ acc: 0.83 + noise(0.01) })) })), S).fault === "rushing");
const exact = skillOf(input(player({ habit: on(S, () => ({ acc: 0.97 + noise(0.005) })) })), S);
check("97% on static reads as room to go faster", exact.fault === "holding-back" && exact.gear === "faster", exact);
check("slowing down reads as fading", skillOf(input(player({ habit: on(S, () => ({ fade: -0.25 + noise(0.02) })) })), S).fault === "fading");
const waits = skillOf(input(player({ habit: on(S, (g) => ({ stall: 0.14 - g * 0.06 })) })), S);
check("long gaps read as stalling, and as what goes with score", waits.fault === "stalling" && waits.lever?.key === "stall" && waits.lever.r < 0, [waits.fault, waits.lever]);
check("slow kills read as slow to finish", skillOf(input(player({ habit: on("Evasive Switching", (g) => ({ ttk: 0.4 - g * 0.12 })) })), "Evasive Switching").fault === "slow-finish");
check("noise is not reported as a habit", steady.skills.filter((s) => s.lever).length <= 1, steady.skills.map((s) => s.lever));

const hard = player().concat(Array.from({ length: 14 }, (_, i) => {
  const s = scenarios.find((x) => x.category === S && x.window === 3)!;
  return { scenario: s.scenario, score: s.rankMaxes[0] * 0.5, at: NOW - 3_600_000 * (15 - i), mech: M() };
}));
const over = skillOf(input(hard), S);
check("Expert scores that hold no rank do not raise a level", Math.abs(over.level! - steady.skills[0].level!) < 0.6, over.level);
check("playing far too hard is called that", over.fault === "overmatched", over.fault);

const told = input(player(), { reflections: [{ at: NOW - DAY, skill: "Reactive Tracking", feel: "predicting" }] });
check("what the player says is used", skillOf(told, "Reactive Tracking").fault === "predicting" && skillOf(told, "Reactive Tracking").faultFrom === "told");
check("and wears off in a week", skillOf({ ...told, now: NOW + 8 * DAY }, "Reactive Tracking").fault !== "predicting");

const cold = buildReport(input(player({ cold: 4 }))).curve;
check("four cold runs a day are found", cold.measured && cold.warm === 4, cold);
const same = player({ cold: 3 }).map((r, i) => (i % 18 < 3 ? { ...r, scenario: "My warm-up" } : r));
check("always opening with one scenario is not read as needing no warm-up", buildReport(input(same)).curve.warm >= 3, buildReport(input(same)).curve);
check("no cold runs means a short warm-up", steady.curve.measured && steady.curve.warm <= 2, steady.curve);

const one = scenarios.find((s) => s.category === S && s.window === 1)!;
check("below the first rank on a harder board is no evidence", positionOf(one.rankMaxes[0] - 1, one) === null);
check("the first rank on Intermediate is level 5", positionOf(one.rankMaxes[0], one) === 5);

// --- sessions ----------------------------------------------------------------------------
const mine = player({ weak: S, habit: on(S, () => ({ acc: 0.84 + noise(0.01) })) });
const report = buildReport(input(mine));
for (const minutes of SESSION_LENGTHS) {
  const s = buildSession({ report, runs: mine, scenarios, minutes, now: NOW });
  const runs = s.blocks.reduce((n, b) => n + b.maxRuns, 0);
  check(`${minutes} minutes is about ${minutes} minutes`, Math.abs((runs * 80) / 60 - minutes) <= 4, runs);
  check(`${minutes} minutes: warm up, focus, mix, call`, [...new Set(s.blocks.map((b) => b.phase).filter((p) => p !== "rest"))].join() === "warmup,focus,mix,call", s.blocks.map((b) => b.phase));
  const mix = s.blocks.filter((b) => b.phase === "mix");
  check(`${minutes} minutes: the mix never repeats a skill back to back`, mix.every((b, i) => i === 0 || b.skill !== mix[i - 1].skill) && mix.every((b) => b.skill !== s.skill));
  check(`${minutes} minutes: every scenario is in the season`, s.blocks.every((b) => b.phase === "rest" || scenarios.some((x) => x.scenario === b.scenario)));
}

const play = (s: Session, b: NonNullable<ReturnType<typeof live>>, good: boolean, at: number): CoachRun => {
  const t = b.target ?? b.usual ?? 1;
  const v = b.better === "up" ? t * (good ? 1.03 : 0.9) : t * (good ? 0.9 : 1.2);
  const over: Partial<Mechanics> = b.metric === "score" || b.metric === "done" || b.metric === "call" ? {} : { [b.metric]: v };
  return { scenario: b.scenario, score: b.metric === "score" ? v : b.metric === "call" ? t : 1000, at, mech: M(over) };
};
function playThrough(good: boolean): Session {
  let s = startSession(buildSession({ report, runs: mine, scenarios, minutes: 30, now: NOW }), NOW);
  for (let i = 0; i < 200 && s.endedAt === null; i++) {
    const b = live(s)!;
    if (b.phase === "rest") { s = skipBlock(s, NOW + i * 1000); continue; }
    if (b.phase === "call" && b.call === null) s = callShot(s, 1234);
    s = applyRun(s, play(s, live(s)!, good, NOW + i * 1000), NOW + i * 1000);
  }
  return s;
}
const won = playThrough(true), lost = playThrough(false);
check("a good session ends, with every goal held", won.endedAt !== null && summarize(won, mine).held === summarize(won, mine).goals, summarize(won, mine));
check("a bad session ends too, and no block runs on", lost.endedAt !== null && lost.blocks.every((b) => b.attempts.length <= b.maxRuns));
check("two misses bring the bar down", lost.blocks.some((b) => b.moved === "down"));
check("clearing it first time raises it", won.blocks.some((b) => b.moved === "up"));
check("clearing goals early makes the session shorter", summarize(won, mine).runs < summarize(lost, mine).runs);

let s = startSession(buildSession({ report, runs: mine, scenarios, minutes: 15, now: NOW }), NOW);
const before = s;
s = applyRun(s, { scenario: "something else", score: 1, at: NOW, mech: M() }, NOW);
check("another scenario does not count", s.at === before.at && s.stray === "something else" && s.blocks.every((b) => !b.attempts.length));
const run = play(s, live(s)!, true, NOW + 1);
const after = applyRun(s, run, NOW + 1);
check("the same run is never counted twice", applyRun({ ...after, at: s.at, blocks: after.blocks.map((b, i) => (i === s.at ? { ...b, status: "live" } : b)) }, run, NOW + 2).blocks[s.at].attempts.length === 1);
while (live(s)!.phase !== "call") s = skipBlock(s, NOW);
const shot = live(s)!;
check("a called shot needs the call first", applyRun(s, { scenario: shot.scenario, score: 1000, at: NOW + 5, mech: M() }, NOW + 5).endedAt === null);
s = callShot(s, 1000);
const near = applyRun(s, { scenario: shot.scenario, score: 965, at: NOW + 6, mech: M() }, NOW + 6);
const far = applyRun(s, { scenario: shot.scenario, score: 1100, at: NOW + 6, mech: M() }, NOW + 6);
check("3.5% off is a good call and 10% over is not, even though it is a better score", near.blocks.at(-1)!.held && !far.blocks.at(-1)!.held);
check("nonsense calls are refused", callShot(s, NaN) === s && callShot(s, -5) === s);
check("ending early keeps what was played", endSession(after, NOW + 9).endedAt === NOW + 9 && endSession(after, NOW + 9).blocks[0].status === "done");
const pre = buildWarmup({ report, runs: mine, scenarios, now: NOW, skill: "Precise Tracking" });
check("a pre-match warm-up is short, easy and on the right skill", pre.blocks.length >= 2 && pre.blocks.length <= 4 && pre.blocks.every((b) => b.skill === "Precise Tracking" && b.metric === "done"));
const unseen = scenarios.find((x) => !mine.some((r) => r.scenario === x.scenario))!;
let fresh: Session = { ...startSession(pre, NOW), at: 0, blocks: [{ ...pre.blocks[0], scenario: unseen.scenario, metric: "acc", target: null, usual: null, passes: 1, maxRuns: 3, status: "live" }] };
fresh = applyRun(fresh, { scenario: unseen.scenario, score: 1, at: NOW + 1, mech: M({ acc: 0.8 }) }, NOW + 1);
check("a first run on something new sets the target rather than failing it", fresh.blocks[0].attempts[0].pass === null && fresh.blocks[0].target! > 0.8);

// --- one run -----------------------------------------------------------------------------
const base = Array.from({ length: 12 }, (_, i): CoachRun => ({ scenario: one.scenario, score: 1000 + i, at: NOW - DAY + i, mech: M() }));
check("fast and careless is said", /paid for it in misses/.test(noteRun({ scenario: one.scenario, score: 980, at: NOW, mech: M({ acc: 0.85, pace: 2.3 }) }, base, one).line));
check("a best is said", noteRun({ scenario: one.scenario, score: 1100, at: NOW, mech: M() }, base, one).line.startsWith("New best."));
check("a first run is not compared with anything", noteRun({ scenario: one.scenario, score: 1100, at: NOW, mech: M() }, [], one).vsUsual === null);

// --- the app's side, across a restart ----------------------------------------------------
{
  const folder = mkdtempSync(join(tmpdir(), "apogee-aim-"));
  let clock = Date.now();
  const start = clock;
  writeStatsFolder(folder, { runs: 200, seed: 3, end: new Date(start - 30 * 3_600_000), seasonShare: 1 });
  let disk: AimState = { version: 1, minutes: 15, skill: null, session: null, seen: 0, results: [], showing: null, flicks: [], storySeen: 0 };
  const launched: string[] = [];
  const open = () => new AimService({
    statsDir: () => folder, broadcast: () => {}, launch: async (s) => { launched.push(s); return { ok: true }; },
    store: { load: () => structuredClone(disk), save: (x) => { disk = structuredClone(x); } }, now: () => clock,
  });
  let app = open();
  check("looking at the plan does not start or save one", app.view().session !== null && disk.session === null);
  await app.action({ type: "start" });
  const first = live(disk.session)!;
  check("starting opens the first scenario", launched.at(-1) === first.scenario);
  clock += 90_000;
  appendRun(folder, { scenario: first.scenario, at: new Date(clock), seed: 1 });
  // A file is left alone until it has been quiet for a moment (stats/folderCache.ts).
  await new Promise((r) => setTimeout(r, 500));
  clock += 5_000;
  app = open();
  app.view();
  check("a run played while Apogee was closed is counted once it opens", disk.session!.blocks[0].attempts.length === 1 && disk.session!.at === 1, disk.session!.blocks[0].attempts);
  app.view();
  check("and only once", disk.session!.blocks.reduce((n, b) => n + b.attempts.length, 0) === 1);
  clock += 5 * 3_600_000;
  app.view();
  check("a session left for hours ends where the playing stopped", disk.session === null && disk.results.length === 1 && disk.results[0].at < clock - 4 * 3_600_000);
  await app.action({ type: "start" });
  await app.action({ type: "end" });
  check("a session ended before any run leaves no record", disk.session === null && disk.results.length === 1);
  check("an unknown action changes nothing", (await app.action({ type: "launch", scenario: "calc.exe" })).error === undefined && !launched.includes("calc.exe"));
  rmSync(folder, { recursive: true });
}

// --- a year as an orbit ------------------------------------------------------------------
{
  const pool = scenarios.filter((s) => s.category === S && s.window === 0);
  const at = (m: number, d: number, i: number) => new Date(2026, m, d, 20, i * 2).getTime();
  const runs: CoachRun[] = [];
  for (let m = 0; m < 12; m++) for (let d = 1; d <= 10; d++) for (let i = 0; i < 12; i++)
    runs.push({ scenario: pool[0].scenario, score: (800 + m * 20) * (m === 4 && d === 7 ? 1.08 : 1 + ((i * 7 + d) % 5 - 2) * 0.01), at: at(m, d, i), mech: M() });
  const now = new Date(2027, 0, 1, 12).getTime();
  const y = buildYear(runs, 2026, now), t = tellYear(runs, 2026, y)!;
  check("the orbit has a point for each day played", y.days.length === 120 && y.length === 365 && y.today === null);
  check("its apogee is the day furthest above the player's own usual", y.apogee?.day === "2026-05-07", y.apogee);
  check("a day late in a good year is not an apogee only because the scores are higher", Math.abs(y.days[y.days.length - 2].form!) < 0.03);
  check("the story counts days in a row, months and the climb", t.streak === 10 && t.months.every((n) => n === 120) && Math.abs(t.climbs[0].gain - 0.27) < 0.05, t);
  check("the time of day is only told when it is a habit", t.hours?.from === 19 || t.hours?.from === 20, t.hours);
  check("too little play has no story", tellYear(runs.slice(0, 30), 2026, buildYear(runs.slice(0, 30), 2026, now)) === null);
  // The recap is the whole folder: other people's scenarios, and files the coach will not judge by.
  const minute = (scenario: string, shots: number, hits: number, kills: number, n: number, score = (i: number) => 1000 + i): YearRun[] =>
    Array.from({ length: n }, (_, i) => ({ scenario, score: score(i), at: new Date(2026, 9, 1 + i, 21).getTime(), mech: M(), secs: 60, shots, hits, kills }));
  const click = minute("somebody else's wall", 130, 118, 118, 20), track = minute("somebody else's strafes", 5900, 3100, 0, 30), swap = minute("somebody else's bots", 5900, 2600, 110, 10);
  check("a scenario no list knows is sorted by how it is played", kindOf(click) === "clicking" && kindOf(track) === "tracking" && kindOf(swap) === "switching");
  check("a bot that takes seconds to kill is tracking, and three clicks a target is still clicking", kindOf(minute("air", 5900, 860, 3, 1)) === "tracking" && kindOf(minute("blink", 82, 69, 23, 1)) === "clicking");
  check("a run with nothing hit is not sorted", kindOf(minute("afk", 40, 0, 0, 1)) === null);
  const odd = { ...click[19], at: click[19].at + 60_000, score: 99_999, sound: false };
  const mixed = [...click, ...track, ...swap, odd], w = tellYear(mixed, 2026, buildYear(mixed, 2026, now))!;
  check("the recap counts every run in the folder, in a season or not", w.runs === 61 && w.scenarios === 3 && w.seconds === 61 * 60 && w.kills === 118 * 21 + 110 * 10, w);
  check("and splits the time by kind, most first", w.kinds.map((k) => k.kind).join() === "tracking,clicking,switching" && Math.abs(w.kinds.reduce((n, k) => n + k.share, 0) - 1) < 1e-9, w.kinds);
  check("a best is beating yourself: never the first run, never a file that disagrees with itself", w.bests.runs === 19 + 29 + 9 && w.bests.per === 1 && w.bests.wall.length === 61, w.bests);
  check("a folder that starts late says so", w.from === "2026-10-01" && t.from === null);
  const many = Array.from({ length: 5000 }, (_, i): YearRun => ({ ...click[0], score: i, at: new Date(2026, 0, 1 + (i % 300), 20, 0, i % 3600).getTime() }));
  check("a huge year still fits on the wall", tellYear(many, 2026, buildYear(many, 2026, now))!.bests.wall.length <= 1400);
  const next = buildYear(runs, 2027, now);
  check("a new year starts empty, on its first day", next.today === 1 && next.days.length === 0 && next.apogee === null);
  check("a leap year has its extra day", buildYear([], 2028, now).length === 366);
  const [x0, y0] = orbitPoint({ n: 1, form: 0 }, 365, 100, 50, 20);
  check("the first of January is at the top", Math.abs(x0 - 100) < 1e-9 && Math.abs(y0 - 50) < 1e-9);
}

// --- flicks ------------------------------------------------------------------------------
{
  /** A hand that lands `land` of the way, waits, then fixes in `steps` and clicks. */
  const hand = (land: number, steps: number, wait: number, misses = 0, back = -0.5) => Array.from({ length: 20 }, (_, i): FlickInput => {
    const right = i % 2 ? 1 : -1, D = 400, path: Sample[] = [];
    let t = 1000;
    const move = (a: number, b: number, ms: number) => { for (let k = 0; k <= ms; k += 4) { const u = k / ms; path.push([t + k, right * D * (a + (b - a) * (10 * u ** 3 - 15 * u ** 4 + 6 * u ** 5)), 0]); } t += ms + 4; };
    move(0, 0, 160); move(0, land, 200);
    for (let s = 0; s < steps; s++) { const a = s === 0 ? land : 1 + (land - 1) * back ** s, b = s === steps - 1 ? 1 : 1 + (land - 1) * back ** (s + 1); move(a, b, 90); }
    move(1, 1, wait);
    return { from: [0, 0], to: [right * D, 0], r: 20, misses, path };
  });
  const says = (i: FlickInput[]) => readFlicks(i)!;
  const over = says(hand(1.2, 1, 40)), short = says(hand(0.92, 1, 40)), shaky = says(hand(1.045, 4, 30, 0, -0.85)), doubt = says(hand(1, 0, 420)), rush = says(hand(0.97, 1, 20, 1));
  check("going past the target reads as overflicking", over.fault === "overflick" && over.over === 1, over.landing);
  check("and how far past is measured in target widths", Math.abs(over.landing - 4) < 0.6, over.landing);
  check("landing just short reads as good", short.fault === "balanced" && short.short === 1 && short.fixes === 1, [short.landing, short.fixes]);
  check("a string of small fixes reads as shaky", shaky.fault === "shaky", [shaky.fixes, shaky.fault]);
  check("sitting on the target reads as doubt", doubt.fault === "doubt", [doubt.settle, doubt.move]);
  check("missed clicks come before everything else", rush.fault === "rushing");
  check("paths are turned to one line, ending on the target", over.flicks.every((f) => Math.abs(f.line[f.line.length - 1][0] - 1) < 0.02));
  check("too few flicks are not read", readFlicks(hand(1, 1, 40).slice(0, 8)) === null);
  check("nonsense from the screen is dropped", readInput([{ from: [0, 0], to: ["a", 1], r: 1, misses: 0, path: [] }, null, 4, { from: [0, 0], to: [1, 1], r: 9, misses: 0, path: [[0, NaN, 0]] }]).length === 0);
}

// --- a real folder -----------------------------------------------------------------------
const dir = process.argv[2] ?? process.env.APOGEE_STATS_DIR;
if (dir) {
  const runs = readStatsFolder(dir).filter((f) => f.run.playedAt).map(({ run: r }) => ({ scenario: r.scenario, score: r.score, at: r.playedAt!.getTime(), mech: r.mech }));
  const now = Math.max(...runs.map((r) => r.at)) + 60_000;
  const t = performance.now();
  const r = buildReport(input(runs, { now }));
  console.log(`\n${runs.length} runs read in ${Math.round(performance.now() - t)}ms. Focus: ${r.focus ?? "first look"}. Warm after ${r.curve.warm}${r.curve.measured ? "" : " (assumed)"}, tires ${r.curve.tires ?? "never"}, ${r.readiness.state}.`);
  for (const k of r.skills) console.log(`  ${k.skill.padEnd(18)} level ${k.level?.toFixed(1) ?? "-"} floor ${k.floor?.toFixed(1) ?? "-"} ${k.fit.padEnd(9)} ${k.fault.padEnd(12)} ${k.severity.toFixed(2)} ${k.lever?.text ?? ""}`);
  const plan = buildSession({ report: r, runs, scenarios, minutes: 30, now });
  for (const b of plan.blocks) console.log(`  ${b.phase.padEnd(7)} ${b.label.padEnd(28)} ${LENSES[b.lens].name.padEnd(16)} ${b.metric} ${b.target === null ? "" : b.target.toFixed(3)} x${b.maxRuns}`);
}

console.log(`\naim: ${passed} checks passed, ${failed} failed`);
if (failed) process.exit(1);
