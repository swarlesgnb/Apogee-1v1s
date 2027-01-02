/**
 * The aim coach in the app: reads the stats folder, keeps the session going as runs land,
 * and answers the Today, Your aim and Theory screens.
 *
 * Local only, like Ghost Mode: it needs a stats folder and nothing else, so it works signed
 * out and offline. The renderer sends the name of an action and never a scenario to open;
 * what KovaaK's is asked to launch always comes from the session held here.
 */

import type { ParsedRun } from "../core/stats/parseStatsFile.ts";
import { readMechanics } from "../core/aim/mechanics.ts";
import { buildReport, noteRun, type CoachReport, type CoachRun, type CoachScenario, type RunNote } from "../core/aim/coach.ts";
import {
  applyRun, buildSession, buildWarmup, callShot, endSession, live, SESSION_LENGTHS, skipBlock, startSession, summarize,
  type Minutes, type Session,
} from "../core/aim/plan.ts";
import { FAULTS, FEEL, isSkill, LENSES, PRINCIPLES, SKILLS, SOURCES, THEORY, type FaultKey, type Skill } from "../core/aim/theory.ts";
import { loadSeason } from "../core/season/season.ts";
import { readStatsFolder } from "../core/stats/folderCache.ts";
import { readFlicks, readInput, type FlickReading } from "../core/aim/flicks.ts";
import { buildYear, tellYear, type Year, type YearRun, type YearStory } from "../core/aim/year.ts";
import { runDurationSeconds } from "../core/stats/duration.ts";
import { withSaved, type SavedHistory } from "../core/history/savedRuns.ts";
import type { AimState, StoredFlicks, StoredResult } from "./aimStore.ts";

/** A session nobody has touched for this long is over. */
const ABANDONED_AFTER = 4 * 3_600_000;

interface Deps {
  statsDir: () => string | null;
  broadcast: (view: AimView) => void;
  launch: (scenario: string) => Promise<{ ok: boolean; error?: string }>;
  store: { load: () => AimState; save: (state: AimState) => void };
  now?: () => number;
  /** Runs the account still has and the stats folder may not, for last year's recap only. */
  saved?: Pick<SavedHistory, "stamp" | "runs">;
}

export interface AimView {
  connected: boolean;
  windows: string[];
  report: CoachReport;
  minutes: Minutes;
  skill: Skill | null;
  session: Session | null;
  /** The finished session whose summary is still up. */
  result: StoredResult | null;
  results: StoredResult[];
  lastRun: RunNote | null;
  orbit: { now: Year; last: Year | null };
  /** Last year, told. `fresh` while it is the start of a year and it has not been opened. */
  story: (YearStory & { fresh: boolean }) | null;
  flicks: StoredFlicks | null;
}

export class AimService {
  private state: AimState | null = null;
  /** Last year does not change, so it is read once per size of the folder. */
  private past: { key: string; picture: Year | null; story: YearStory | null } | null = null;
  constructor(private readonly deps: Deps) {}

  private get s(): AimState { return this.state ??= this.deps.store.load(); }
  private now(): number { return this.deps.now?.() ?? Date.now(); }
  private save(next: Partial<AimState>): void {
    this.state = { ...this.s, ...next };
    this.deps.store.save(this.state);
  }

  private season(): { scenarios: CoachScenario[]; windows: string[]; windowSize: number } {
    const season = loadSeason();
    return {
      windows: season.windows ?? [],
      windowSize: season.windowSize ?? 4,
      scenarios: season.scenarios.filter((x) => isSkill(x.category) && x.rankMaxes.length > 0).map((x) => ({
        scenario: x.scenario, label: x.label ?? x.scenario, category: x.category as Skill, family: x.family ?? x.scenario,
        window: x.window ?? 0, focus: (x as { focus?: string }).focus ?? null, rankMaxes: x.rankMaxes,
      })),
    };
  }

  /** Every run in the stats folder, whatever the scenario and whether or not Apogee was open. */
  private everyRun(): (YearRun & CoachRun)[] {
    const dir = this.deps.statsDir();
    if (!dir) return [];
    return readStatsFolder(dir)
      .filter(({ run }) => run.playedAt !== null)
      .map(({ run }) => ({
        scenario: run.scenario, score: run.score, at: run.playedAt!.getTime(), mech: run.mech, sound: run.coherent,
        secs: runDurationSeconds(run.challengeStart, run.playedAt), shots: run.shots, hits: run.hits, kills: run.kills, sha: run.sha,
      }))
      .sort((a, b) => a.at - b.at);
  }

  /** The ones the coach may judge by: a file that disagrees with itself is no evidence of how somebody aims. */
  private runs(every: (YearRun & CoachRun)[] = this.everyRun()): CoachRun[] {
    return every.filter((r) => r.sound !== false);
  }

  private report(runs: CoachRun[], season = this.season()): CoachReport {
    const results = this.s.results;
    return buildReport({
      runs, scenarios: season.scenarios, windowSize: season.windowSize, now: this.now(),
      reflections: [
        ...results.filter((r) => r.feel && r.skill).map((r) => ({ at: r.at, skill: r.skill!, feel: r.feel! })),
        // A flick on a desktop is closest to static clicking, so that is all it speaks for.
        ...this.s.flicks.filter((f) => f.used).map((f) => ({ at: f.at, skill: "Static Clicking" as const, feel: f.fault })),
      ],
      sessions: results.filter((r) => r.skill).map((r) => ({ at: r.at, skill: r.skill!, call: r.call })),
    });
  }

  /** Runs played while Apogee was closed still count, in the order they were played. */
  private catchUp(runs: CoachRun[]): void {
    const s = this.s.session;
    if (!s || s.startedAt === null) return;
    const from = Math.max(this.s.seen, s.startedAt - 1000);
    for (const run of runs) if (run.at > from) this.feed(run, runs);
    const open = this.s.session;
    if (!open || open.endedAt !== null) return;
    const last = Math.max(open.startedAt!, ...open.blocks.flatMap((b) => b.attempts.map((a) => a.at)));
    if (this.now() - last > ABANDONED_AFTER) this.finish(endSession(open, last), runs);
  }

  private feed(run: CoachRun, runs: CoachRun[]): void {
    const s = this.s.session;
    if (!s || s.startedAt === null || s.endedAt !== null || run.at < s.startedAt - 1000) return;
    const next = applyRun(s, run, this.now());
    this.save({ session: next, seen: Math.max(this.s.seen, run.at) });
    if (next.endedAt !== null) this.finish(next, runs);
  }

  private finish(s: Session, runs: CoachRun[]): void {
    const result = summarize(s, runs);
    // Ended before anything was played: there is nothing to sum up.
    if (result.runs === 0) return this.save({ session: null });
    const scenarios = [...new Set(s.blocks.filter((b) => b.attempts.length).map((b) => b.scenario))];
    this.save({ session: null, skill: null, results: [...this.s.results, { ...result, scenarios }], showing: s.kind === "warmup" ? null : s.id });
  }

  /** The folder's year, and whatever the account still has that the folder does not. */
  private lastYear(folder: YearRun[]) {
    const now = this.now(), year = new Date(now).getFullYear() - 1;
    const count = folder.filter((r) => new Date(r.at).getFullYear() <= year).length;
    const key = `${year}:${count}:${this.deps.saved?.stamp() ?? ""}`;
    if (this.past?.key !== key) {
      const runs = this.deps.saved ? withSaved(folder, this.deps.saved.runs(folder)) : folder;
      const picture = runs.length ? buildYear(runs, year, now) : null;
      this.past = { key, picture: picture?.runs ? picture : null, story: picture ? tellYear(runs, year, picture) : null };
    }
    return this.past;
  }

  /** What the year's share card is drawn from, or null with too little played. */
  yearRecord(): { picture: Year; story: YearStory } | null {
    const { picture, story } = this.lastYear(this.everyRun());
    return picture && story ? { picture, story } : null;
  }

  view(extra?: CoachRun): AimView {
    let every = this.everyRun();
    if (extra && !every.some((r) => r.at === extra.at && r.scenario === extra.scenario)) every = [...every, extra].sort((a, b) => a.at - b.at);
    const runs = this.runs(every);
    this.catchUp(runs);
    const season = this.season();
    const report = this.report(runs, season);
    const last = runs[runs.length - 1];
    const { minutes, skill, results, showing } = this.s;
    let session = this.s.session;
    if (!session && runs.length) {
      // Not saved: a plan nobody has started follows the report as it changes.
      session = this.plan(runs, report, season.scenarios);
    }
    const past = this.lastYear(every);
    const today = new Date(this.now());
    return {
      orbit: { now: buildYear(every, today.getFullYear(), this.now()), last: past.picture },
      story: past.story ? { ...past.story, fresh: today.getMonth() < 2 && this.s.storySeen < past.story.year } : null,
      flicks: this.s.flicks[this.s.flicks.length - 1] ?? null,
      connected: this.deps.statsDir() !== null,
      windows: season.windows, report, minutes, skill, session,
      result: results.find((r) => r.id === showing) ?? null,
      results: results.slice(-20),
      lastRun: last ? noteRun(last, runs, season.scenarios.find((s) => s.scenario === last.scenario)) : null,
    };
  }

  /** The words, which never change while the app is open. */
  theory() {
    return { skills: THEORY, order: SKILLS, lenses: LENSES, faults: FAULTS, feel: FEEL, principles: PRINCIPLES, sources: SOURCES };
  }

  private plan(runs: CoachRun[], report: CoachReport, scenarios: CoachScenario[]): Session {
    return buildSession({
      runs, report, scenarios, minutes: this.s.minutes, skill: this.s.skill, now: this.now(),
      recent: this.s.results.slice(-2).flatMap((r) => r.scenarios),
    });
  }

  onRun(run: ParsedRun): void {
    if (!run.playedAt) return;
    const mine: CoachRun = { scenario: run.scenario, score: run.score, at: run.playedAt.getTime(), mech: readMechanics(run) };
    this.deps.broadcast(this.view(mine));
  }

  /** What was different about each round of a match, against the player's own usual. */
  debrief(rounds: unknown): { notes: (RunNote | null)[] } {
    if (!Array.isArray(rounds)) return { notes: [] };
    const runs = this.runs();
    const { scenarios } = this.season();
    return {
      notes: rounds.slice(0, 10).map((r: { scenario?: unknown; score?: unknown } | null) => {
        const score = Number(r?.score);
        // The stats file rounds a score and the settlement may not, so match to a point.
        const run = [...runs].reverse().find((x) => x.scenario === r?.scenario && Math.abs(x.score - score) <= 1);
        return run ? noteRun(run, runs, scenarios.find((s) => s.scenario === run.scenario)) : null;
      }),
    };
  }

  async action(raw: unknown): Promise<{ view: AimView; error?: string; flicks?: FlickReading }> {
    const a = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    const s = this.s.session;
    const now = this.now();
    let error: string | undefined;
    let flicks: FlickReading | undefined;
    const open = async () => {
      const b = live(this.s.session);
      if (!b || !b.scenario) return;
      const r = await this.deps.launch(b.scenario);
      if (!r.ok) error = r.error ?? "KovaaK's could not be opened. Your session is still here.";
    };
    switch (a.type) {
      case "plan":
        if (s) break;
        this.save({
          minutes: SESSION_LENGTHS.includes(a.minutes as Minutes) ? (a.minutes as Minutes) : this.s.minutes,
          skill: a.skill === null ? null : isSkill(a.skill) ? a.skill : this.s.skill,
        });
        break;
      case "start": {
        if (!s) {
          const runs = this.runs();
          const season = this.season();
          this.save({ session: startSession(this.plan(runs, this.report(runs, season), season.scenarios), now), seen: now - 1000, showing: null });
        }
        await open();
        break;
      }
      case "warmup": {
        if (s) { error = "You already have a session open. Finish or end it first."; break; }
        const runs = this.runs();
        const season = this.season();
        const plan = buildWarmup({ runs, report: this.report(runs, season), scenarios: season.scenarios, now, skill: isSkill(a.skill) ? a.skill : null });
        this.save({ session: startSession(plan, now), seen: now - 1000, showing: null });
        await open();
        break;
      }
      case "launch": await open(); break;
      case "call":
        if (s) this.save({ session: callShot(s, Number(a.score)) });
        if (live(this.s.session)?.call === null) error = "Type the score you expect, as a number.";
        else await open();
        break;
      case "skip": {
        if (!s) break;
        const next = skipBlock(s, now);
        this.save({ session: next });
        if (next.endedAt !== null) this.finish(next, this.runs());
        break;
      }
      case "end": if (s) this.finish(endSession(s, now), this.runs()); break;
      case "reflect":
        if (typeof a.feel === "string" && a.feel in FAULTS) {
          const feel = a.feel as FaultKey;
          this.save({ results: this.s.results.map((r) => (r.id === this.s.showing ? { ...r, feel } : r)) });
        }
        break;
      case "flicks": {
        flicks = readFlicks(readInput(a.flicks)) ?? undefined;
        if (!flicks) { error = "That was too short to read. Try again, and go for every target."; break; }
        const { fault, title, over, short, fixes, total, clean } = flicks;
        this.save({ flicks: [...this.s.flicks, { at: now, fault, title, over, short, fixes, total, clean, used: false }] });
        break;
      }
      case "flicks-use":
        // Said about the last test only, and never into a session already being played.
        if (!s && this.s.flicks.length) this.save({ skill: "Static Clicking", flicks: this.s.flicks.map((f, i, l) => (i === l.length - 1 ? { ...f, used: true } : f)) });
        break;
      case "story-seen": this.save({ storySeen: new Date(now).getFullYear() - 1 }); break;
      case "dismiss": this.save({ showing: null }); break;
      default: error = "unknown action";
    }
    const view = this.view();
    this.deps.broadcast(view);
    return { view, ...(error ? { error } : {}), ...(flicks ? { flicks } : {}) };
  }
}
