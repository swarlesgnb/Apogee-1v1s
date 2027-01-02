/**
 * Turns the coach's report into a session, and runs it.
 *
 * The shape is always the same: warm up, work on one thing, mix it with everything else,
 * then one called shot. What goes in it comes from the player's own runs, and the targets
 * move while they play: miss twice and the bar comes down, clear it first time and it goes
 * up. docs/aim-theory.md has the reasons and how good each one is.
 *
 * Pure. A session is plain data that survives a restart, and every step returns a new one.
 */

import { median } from "./mechanics.ts";
import { bandFor, byScenario, type CoachReport, type CoachRun, type CoachScenario } from "./coach.ts";
import { FAULTS, LENSES, SKILLS, THEORY, type FaultKey, type LensKey, type Metric, type Skill } from "./theory.ts";

export const SESSION_LENGTHS = [15, 30, 45, 60] as const;
export type Minutes = (typeof SESSION_LENGTHS)[number];
/** A minute in the run, and the rest finding the next one. */
export const SECONDS_PER_RUN = 80;
export const CALL_MARGIN = 0.04;

export type Phase = "warmup" | "focus" | "mix" | "call" | "rest";

export interface Attempt { at: number; score: number; value: number | null; pass: boolean | null }

export interface Block {
  id: string;
  phase: Phase;
  scenario: string;
  label: string;
  skill: Skill | null;
  band: number;
  lens: LensKey;
  cue: string;
  metric: Metric;
  /** What to reach. Null until a first run sets it, or when the block has nothing to reach. */
  target: number | null;
  /** What the player usually does, for showing where the target came from. */
  usual: number | null;
  better: "up" | "down";
  passes: number;
  maxRuns: number;
  attempts: Attempt[];
  status: "todo" | "live" | "done" | "skipped";
  held: boolean;
  call: number | null;
  /** How the target last moved, so the screen can say so. */
  moved: "up" | "down" | null;
}

export interface Session {
  id: string;
  kind: "full" | "warmup" | "map";
  createdAt: number;
  startedAt: number | null;
  endedAt: number | null;
  minutes: number;
  skill: Skill | null;
  fault: FaultKey | null;
  why: string;
  blocks: Block[];
  at: number;
  /** The last run that landed while a different scenario was up. */
  stray: string | null;
}

export interface SessionResult {
  id: string;
  kind: Session["kind"];
  at: number;
  minutes: number;
  runs: number;
  skill: Skill | null;
  fault: FaultKey | null;
  goals: number;
  held: number;
  bests: number;
  /** The drilled habit's first reading against its last. */
  moved: { metric: Metric; from: number; to: number } | null;
  call: { said: number; got: number } | null;
  feel: FaultKey | null;
}

interface Build {
  report: CoachReport;
  runs: CoachRun[];
  scenarios: CoachScenario[];
  minutes: Minutes;
  now: number;
  /** Overrides the coach's choice of what to work on. */
  skill?: Skill | null;
  /** Scenarios used by the last couple of sessions, which step back in the queue. */
  recent?: string[];
}

const metricValue = (run: CoachRun, metric: Metric): number | null =>
  metric === "score" || metric === "call" ? run.score : metric === "done" ? null : run.mech[metric];

/** Stable for a day and different on the next, so ties do not always fall the same way. */
function shuffleKey(name: string, seed: number): number {
  let h = seed | 0;
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619);
  return ((h ^ (h >>> 13)) >>> 0) / 2 ** 32;
}

function goalFor(lens: LensKey, scenario: string, history: Map<string, CoachRun[]>): Pick<Block, "metric" | "target" | "usual" | "better"> {
  let metric = LENSES[lens].metric;
  const runs = (history.get(scenario) ?? []).slice(-12);
  const better: Block["better"] = metric === "stall" || metric === "ttk" ? "down" : "up";
  if (metric === "done" || metric === "call") return { metric, target: null, usual: null, better };
  const read = runs.map((r) => metricValue(r, metric)).filter((v): v is number => v !== null);
  // Enough runs, none of which carry this number: the scenario cannot be judged on it.
  if (runs.length >= 3 && read.length < 3) {
    metric = "score";
    const scores = runs.map((r) => r.score);
    return { metric, usual: median(scores), target: scoreGoal(scores), better: "up" };
  }
  if (read.length < 3) return { metric, target: null, usual: null, better };
  const usual = median(read);
  return { metric, usual, target: metric === "score" ? (lens === "mix" ? usual : scoreGoal(read)) : stretch(metric, usual), better };
}

/** A threshold, not a best: a little under what they have shown they can do. */
const scoreGoal = (scores: number[]) => Math.max(median(scores), Math.max(...scores) * 0.94);

/** One step past a usual value, in the direction that is better. */
function stretch(metric: Metric, from: number): number {
  switch (metric) {
    case "acc": return Math.min(Math.max(0.95, from), from + Math.max(0.01, (1 - from) * 0.15));
    case "pace": return from * 1.05;
    case "stall": return Math.max(0, from * 0.8);
    case "fade": return from < 0 ? from * 0.6 : from;
    case "ttk": return from * 0.95;
    default: return from * 1.02;
  }
}

export function buildSession(b: Build): Session {
  const history = byScenario([...b.runs].sort((x, y) => x.at - y.at));
  const seed = Math.floor(b.now / 86_400_000);
  const recent = new Set(b.recent ?? []);
  const reportOf = (skill: Skill) => b.report.skills.find((s) => s.skill === skill)!;
  let n = 0;

  const block = (phase: Phase, s: CoachScenario, lens: LensKey, cue: string, passes: number, maxRuns: number): Block => ({
    id: `b${++n}`, phase, scenario: s.scenario, label: s.label, skill: s.category, band: s.window, lens, cue,
    ...goalFor(lens, s.scenario, history), passes, maxRuns, attempts: [], status: "todo", held: false, call: null, moved: null,
  });
  const rest = (): Block => ({
    id: `b${++n}`, phase: "rest", scenario: "", label: "Hands off the mouse", skill: null, band: 0, lens: "free", metric: "done",
    cue: "Shake your hand out and look at something far away for a bit.", target: null, usual: null, better: "up",
    passes: 0, maxRuns: 0, attempts: [], status: "todo", held: false, call: null, moved: null,
  });

  /** Scenarios of one skill at one band, the most useful first. */
  const pick = (skill: Skill, band: number): CoachScenario[] => b.scenarios
    .filter((s) => s.category === skill && s.window === band)
    .map((s) => {
      const runs = history.get(s.scenario) ?? [];
      // Known but not worn out: enough runs to have a usual score, and not last session's.
      const familiar = runs.length >= 3 ? 0.35 : runs.length ? 0.2 : 0;
      return { s, rank: familiar - (recent.has(s.scenario) ? 0.6 : 0) + shuffleKey(s.scenario, seed) * 0.5 };
    })
    .sort((x, y) => y.rank - x.rank).map((x) => x.s);
  const sibling = (s: CoachScenario, band: number) =>
    b.scenarios.find((o) => o.category === s.category && o.family === s.family && o.window === band);

  const total = Math.max(6, Math.round((b.minutes * 60) / SECONDS_PER_RUN));
  const base = { id: `s${b.now.toString(36)}`, createdAt: b.now, startedAt: null, endedAt: null, minutes: b.minutes, at: 0, stray: null };

  if (b.report.map && !b.skill) {
    // Nobody can be told what to work on from nothing. One easy scenario per skill, a few
    // runs each, is what Voltaic asks for first too.
    const each = b.minutes <= 15 ? 2 : 3;
    const blocks = SKILLS.flatMap((skill) => {
      const s = pick(skill, bandFor(reportOf(skill).level))[0];
      return s ? [block("focus", s, "free", THEORY[skill].cues[0], 0, each)] : [];
    });
    return { ...base, kind: "map", skill: null, fault: "new", why: "A few runs of everything, so there’s something to go on.", blocks };
  }

  const skill = b.skill ?? b.report.focus ?? SKILLS[0];
  const own = reportOf(skill);
  const fault = FAULTS[own.fault];
  const blocks: Block[] = [];

  // Already warm from playing: one easy run is enough to change gear.
  const warm = Math.min(b.report.readiness.state === "cold" ? b.report.curve.warm : Math.max(1, b.report.readiness.left), b.minutes <= 15 ? 3 : 6);
  const easy = pick(skill, Math.max(0, own.band - 1));
  for (let i = 0; i < warm && easy.length; i++) {
    blocks.push(block("warmup", easy[i % Math.min(easy.length, 3)], "free", "Nice and loose. None of this counts yet.", 0, 1));
  }

  const left = total - warm - 1;
  const mixRuns = Math.max(2, Math.round(left * 0.3));
  let focusRuns = left - mixRuns;
  const drills = pick(skill, own.band);
  const wanted = b.minutes <= 15 ? 1 : b.minutes <= 30 ? 2 : 3;
  const used: CoachScenario[] = [];
  for (let i = 0; i < wanted && i < drills.length; i++) {
    const s = drills[i];
    const share = Math.round(focusRuns / (wanted - i));
    focusRuns -= share;
    used.push(s);
    const easier = fault.easier && own.band > 0 ? sibling(s, own.band - 1) : undefined;
    const settle = Math.max(2, Math.round(share * 0.35));
    const drill = Math.max(2, share - settle);
    if (i > 0 && b.minutes >= 30) blocks.push(rest());
    const [lens, after] = fault.lenses;
    if (after && easier) {
      const first = Math.max(2, Math.floor(drill / 2));
      blocks.push(block("focus", easier, lens, fault.cue, Math.min(2, first), first));
      if (drill - first >= 2) blocks.push(block("focus", s, lens, fault.cue, Math.min(2, drill - first), drill - first));
      blocks.push(block("focus", s, after, fault.cue, 1, settle));
    } else if (after) {
      blocks.push(block("focus", s, lens, fault.cue, Math.min(2, drill), drill));
      blocks.push(block("focus", s, after, fault.cue, 1, settle));
    } else blocks.push(block("focus", s, lens, fault.cue, 2, share));
  }

  // One run each, never the same skill twice running, the neediest first.
  const others = b.report.skills.filter((s) => s.skill !== skill).sort((x, y) => y.need - x.need);
  for (let i = 0; i < mixRuns; i++) {
    const o = others[i % others.length];
    const pool = pick(o.skill, o.band).filter((s) => !blocks.some((x) => x.scenario === s.scenario));
    if (pool[0]) blocks.push(block("mix", pool[0], "mix", THEORY[o.skill].cues[i % 3], 1, 1));
  }
  const last = used[0];
  if (last) blocks.push(block("call", last, "call", "Type your number, then go.", 1, 1));

  return { ...base, kind: "full", skill, fault: own.fault, why: fault.means, blocks };
}

/** Two or three easy runs of one skill, before a match. */
export function buildWarmup(b: Omit<Build, "minutes">): Session {
  const s = buildSession({ ...b, minutes: 15, report: { ...b.report, map: false } });
  const runs = Math.max(2, Math.min(4, b.report.readiness.left));
  const warm = s.blocks.filter((x) => x.phase === "warmup");
  const blocks = Array.from({ length: runs }, (_, i) => ({ ...warm[i % warm.length], id: `b${i + 1}`, attempts: [] }));
  return { ...s, kind: "warmup", minutes: Math.ceil((runs * SECONDS_PER_RUN) / 60), why: "A few easy runs so round one isn’t your warm-up.", fault: null, blocks };
}

export const live = (s: Session | null): Block | null => (s && s.startedAt !== null && s.endedAt === null ? s.blocks[s.at] ?? null : null);

function advance(s: Session, now: number, status: "done" | "skipped"): Session {
  const blocks = s.blocks.map((b, i) => (i === s.at ? { ...b, status } : i === s.at + 1 ? { ...b, status: "live" as const } : b));
  const at = s.at + 1;
  return { ...s, blocks, at, stray: null, endedAt: at >= blocks.length ? now : null };
}

export function startSession(s: Session, now: number): Session {
  if (s.startedAt !== null) return s;
  return { ...s, startedAt: now, blocks: s.blocks.map((b, i) => (i === 0 ? { ...b, status: "live" } : b)) };
}

export function skipBlock(s: Session, now: number): Session {
  const b = live(s);
  return b ? advance(s, now, b.phase === "rest" || b.attempts.length ? "done" : "skipped") : s;
}

export function callShot(s: Session, score: number): Session {
  const b = live(s);
  if (!b || b.phase !== "call" || !(score > 0) || !Number.isFinite(score)) return s;
  return { ...s, blocks: s.blocks.map((x) => (x === b ? { ...x, call: score, target: score } : x)) };
}

export function endSession(s: Session, now: number): Session {
  if (s.endedAt !== null) return s;
  return { ...s, endedAt: now, blocks: s.blocks.map((b, i) => (i >= s.at && b.status !== "done" ? { ...b, status: b.attempts.length ? "done" : "skipped" } : b)) };
}

const passes = (b: Block, value: number, target: number): boolean =>
  b.metric === "call" ? Math.abs(value - target) <= target * CALL_MARGIN
    // Compared as shown: 94.96% reads as 95.0% and must not fail a 95% target.
    : b.better === "up" ? value >= target - Math.abs(target) * 1e-3 : value <= target + Math.abs(target) * 1e-3;

/** Feeds one finished run in. Returns the same object when the run was not for this session. */
export function applyRun(s: Session, run: CoachRun, now: number): Session {
  let b = live(s);
  if (!b) return s;
  if (b.phase === "rest" && s.blocks[s.at + 1]?.scenario === run.scenario) {
    s = advance(s, now, "done");
    b = live(s)!;
  }
  if (b.scenario !== run.scenario) return b.phase === "rest" ? s : { ...s, stray: run.scenario };
  if (b.attempts.some((a) => a.at === run.at)) return s;
  // A called shot with no call is only a run. The number has to come first.
  if (b.phase === "call" && b.call === null) return { ...s, stray: run.scenario };

  const value = metricValue(run, b.metric);
  let { target, usual, moved } = b;
  let pass: boolean | null = null;
  if (value !== null && b.metric !== "done") {
    if (target === null) {
      // First look at a scenario: this run is the yardstick, and the next one is the try.
      usual = value;
      target = b.metric === "score" ? value : stretch(b.metric, value);
      if (b.maxRuns === 1) pass = true;
    } else pass = passes(b, value, target);
  }
  const attempts = [...b.attempts, { at: run.at, score: run.score, value, pass }];
  const wins = attempts.filter((a) => a.pass).length;
  const held = b.passes > 0 && wins >= b.passes;
  const done = held || attempts.length >= b.maxRuns;

  if (!done && target !== null && usual !== null && b.metric !== "call" && pass !== null) {
    const tail = attempts.slice(-2);
    if (tail.length === 2 && tail.every((a) => a.pass === false) && moved !== "down") {
      // Halfway back to ordinary, or to what they are managing today if that is lower.
      const today = median(tail.map((a) => a.value!));
      const floor = b.better === "up" ? Math.min(usual, today) : Math.max(usual, today);
      target = (target + floor) / 2;
      moved = "down";
    } else if (pass && attempts.length === 1 && b.passes > 1) {
      target = b.metric === "score" ? target * 1.01 : stretch(b.metric, target);
      moved = "up";
    }
  }
  const blocks = s.blocks.map((x) => (x === b ? { ...x, attempts, target, usual, moved, held } : x));
  const next = { ...s, blocks, stray: null };
  return done ? advance(next, now, "done") : next;
}

export function summarize(s: Session, before: CoachRun[]): SessionResult {
  const played = s.blocks.filter((b) => b.attempts.length);
  const goals = played.filter((b) => b.passes > 0 && b.phase !== "call");
  const bests = new Set<string>();
  const was = byScenario(before.filter((r) => r.at < (s.startedAt ?? 0)));
  for (const b of played) {
    const old = was.get(b.scenario);
    if (old?.length && Math.max(...b.attempts.map((a) => a.score)) > Math.max(...old.map((r) => r.score))) bests.add(b.scenario);
  }
  const drill = s.blocks.find((b) => b.phase === "focus" && b.usual !== null && b.metric !== "score" && b.attempts.filter((a) => a.value !== null).length >= 2);
  const call = s.blocks.find((b) => b.phase === "call" && b.call !== null && b.attempts.length);
  return {
    id: s.id, kind: s.kind, at: s.endedAt ?? s.createdAt,
    minutes: Math.round(((s.endedAt ?? 0) - (s.startedAt ?? s.endedAt ?? 0)) / 60_000),
    runs: played.reduce((n, b) => n + b.attempts.length, 0),
    skill: s.skill, fault: s.fault,
    goals: goals.length, held: goals.filter((b) => b.held).length, bests: bests.size,
    moved: drill ? { metric: drill.metric, from: drill.usual!, to: median(drill.attempts.map((a) => a.value).filter((v): v is number => v !== null)) } : null,
    call: call ? { said: call.call!, got: call.attempts[0].score } : null,
    feel: null,
  };
}
