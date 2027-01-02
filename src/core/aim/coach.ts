/**
 * Reads how somebody aims out of the runs they have already played.
 *
 * Three questions, in the order a player asks them: how good am I at each thing, what is
 * holding it back, and what should I work on today. Everything here is arithmetic over the
 * stats folder plus what the player said after recent sessions; theory.ts holds the words.
 *
 * Two rules about honesty:
 *
 *   - a run is only ever compared with the same player on the same scenario. Accuracy on a
 *     big target and accuracy on a dot are different quantities.
 *   - what goes with a good score is reported as going with it, not as causing it.
 *
 * Pure. Takes the clock as an argument.
 */

import { median, quantile, type Mechanics } from "./mechanics.ts";
import { FAULTS, SKILLS, THEORY, type FaultKey, type Skill } from "./theory.ts";

export const DAY = 86_400_000;

export interface CoachRun { scenario: string; score: number; at: number; mech: Mechanics }

export interface CoachScenario {
  scenario: string;
  label: string;
  category: Skill;
  family: string;
  window: number;
  focus: string | null;
  rankMaxes: number[];
}

export interface Reflection { at: number; skill: Skill; feel: FaultKey }

/** What the report needs to know about sessions already finished. */
export interface PastSession { at: number; skill: Skill; call: { said: number; got: number } | null }

export type Fit = "new" | "too-hard" | "right" | "too-easy";

export interface Reading {
  key: "acc" | "pace" | "stall" | "fade" | "ttk" | "rough" | "swing";
  label: string;
  /** Last runs. */
  usual: number;
  /** The best quarter of recent runs by score. */
  best: number;
  unit: "%" | "/s" | "s" | "ratio";
  better: "up" | "down";
}

export interface Lever { key: "acc" | "stall" | "fade" | "rough" | "ttk"; r: number; n: number; text: string }

export interface SkillReport {
  skill: Skill;
  runs: number;
  runs7: number;
  /** 0..16: band times four plus ranks cleared, averaged over the three best families. */
  level: number | null;
  /** The same, from an ordinary bad run on those families instead of the best one. */
  floor: number | null;
  /** Fewer than three families played, so the level will move a lot. */
  provisional: boolean;
  /** Last fortnight's scores over the six weeks before, as a ratio less one. */
  trend: number | null;
  /** Level at the end of each of the last twelve weeks, oldest first. */
  history: (number | null)[];
  lastPlayed: number | null;
  band: number;
  fit: Fit;
  fault: FaultKey;
  severity: number;
  /** "told" when it rests on what the player said rather than on a measurement. */
  faultFrom: "measured" | "told";
  gear: "faster" | "hold" | "slower" | null;
  readings: Reading[];
  lever: Lever | null;
  /** Recent runs on the scenario there is most evidence about, for the chart. */
  map: { scenario: string; label: string; points: { at: number; score: number; acc: number | null; pace: number | null }[] } | null;
  need: number;
}

export interface SessionCurve {
  buckets: { from: number; to: number; ratio: number; n: number }[];
  /** Runs before scores reach their usual level. */
  warm: number;
  /** Run number after which scores drop and stay down, if they do. */
  tires: number | null;
  measured: boolean;
  sittings: number;
}

export interface Readiness { state: "cold" | "warming" | "ready" | "tired"; runs: number; left: number }

export interface CoachReport {
  skills: SkillReport[];
  focus: Skill | null;
  /** Too little played across the six to compare them: the plan is a first look at each. */
  map: boolean;
  curve: SessionCurve;
  readiness: Readiness;
  /** Runs per local day, oldest first, today last. */
  days: { day: string; runs: number }[];
  calls: { n: number; bias: number; miss: number } | null;
  totalRuns: number;
}

export interface CoachInput {
  runs: CoachRun[];
  scenarios: CoachScenario[];
  windowSize: number;
  reflections: Reflection[];
  sessions: PastSession[];
  now: number;
}

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const nums = (values: (number | null)[]): number[] => values.filter((v): v is number => v !== null && Number.isFinite(v));
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

export function localDay(at: number): string {
  const d = new Date(at);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Where a score sits on the 0..16 ladder, or null for a harder band's board with no rank on it. */
export function positionOf(score: number, s: CoachScenario, windowSize = 4): number | null {
  const met = s.rankMaxes.filter((t) => score >= t).length;
  if (met === 0) return s.window === 0 ? clamp(score / s.rankMaxes[0], 0, 0.99) : null;
  const held = s.rankMaxes[met - 1];
  const next = s.rankMaxes[met];
  const part = next === undefined ? 0 : clamp((score - held) / (next - held), 0, 0.99);
  return s.window * windowSize + met + part;
}

/** The band a level belongs in. Bands overlap by two ranks, so moving up is never a cliff. */
export const bandFor = (level: number | null, windowSize = 4): number =>
  level === null ? 0 : clamp(Math.floor(level / windowSize), 0, 3);

function spearman(x: number[], y: number[]): number {
  const rank = (v: number[]) => {
    const order = v.map((value, i) => ({ value, i })).sort((a, b) => a.value - b.value);
    const out = new Array<number>(v.length);
    for (let i = 0; i < order.length;) {
      let j = i;
      while (j + 1 < order.length && order[j + 1].value === order[i].value) j++;
      for (let k = i; k <= j; k++) out[order[k].i] = (i + j) / 2;
      i = j + 1;
    }
    return out;
  };
  const a = rank(x), b = rank(y);
  const ma = mean(a), mb = mean(b);
  let top = 0, da = 0, db = 0;
  for (let i = 0; i < a.length; i++) {
    top += (a[i] - ma) * (b[i] - mb);
    da += (a[i] - ma) ** 2;
    db += (b[i] - mb) ** 2;
  }
  return da > 0 && db > 0 ? top / Math.sqrt(da * db) : 0;
}

const LEVER_TEXT: Record<Lever["key"], [string, string]> = {
  // [when more of it goes with a better score, when less of it does]
  acc: ["Your best runs are your more accurate ones.", "Your best runs are the ones where you don’t sweat a few misses."],
  stall: ["Your best runs have a few longer pauses in them.", "Your best runs are the ones with the fewest pauses between targets."],
  fade: ["Your best runs are the ones where you hold your pace to the end.", "Your best runs start fast, even though they slow down."],
  rough: ["Your best runs are a bit messier than your usual ones.", "Your best runs have the steadiest rhythm."],
  ttk: ["Your best runs take a little longer on each target.", "Your best runs are the ones where you kill things fastest."],
};

/** Which habit travels with the score, pooled over scenarios but only ever compared within one. */
function leverOf(groups: CoachRun[][], kind: string): Lever | null {
  let found: Lever | null = null;
  for (const key of Object.keys(LEVER_TEXT) as Lever["key"][]) {
    // A one-shot kill has no time to finish it.
    if (key === "ttk" && kind !== "switching") continue;
    let n = 0, sum = 0;
    for (const runs of groups) {
      const use = runs.filter((r) => r.mech[key] !== null);
      if (use.length < 8) continue;
      sum += spearman(use.map((r) => r.mech[key] as number), use.map((r) => r.score)) * use.length;
      n += use.length;
    }
    if (n < 20) continue;
    const r = sum / n;
    // Two standard errors, and never less than .25: below that it is not worth acting on.
    if (Math.abs(r) < Math.max(0.25, 2 / Math.sqrt(n))) continue;
    if (!found || Math.abs(r) > Math.abs(found.r)) found = { key, r, n, text: LEVER_TEXT[key][r > 0 ? 0 : 1] };
  }
  return found;
}

const READINGS: Omit<Reading, "usual" | "best">[] = [
  { key: "acc", label: "Accuracy", unit: "%", better: "up" },
  { key: "pace", label: "Kills per second", unit: "/s", better: "up" },
  { key: "stall", label: "Long pauses between kills", unit: "%", better: "down" },
  { key: "fade", label: "Pace at the end vs the start", unit: "%", better: "up" },
  { key: "ttk", label: "Time to finish a kill", unit: "s", better: "down" },
];

function readingsOf(groups: CoachRun[][], kind: string): Reading[] {
  const out: Reading[] = [];
  for (const spec of READINGS) {
    if (spec.key === "ttk" && kind !== "switching") continue;
    if (kind === "tracking" && spec.key !== "acc") continue;
    const usual: number[] = [], best: number[] = [], weight: number[] = [];
    for (const runs of groups) {
      const have = runs.filter((r) => r.mech[spec.key as keyof Mechanics] !== null);
      if (have.length < 6) continue;
      const value = (r: CoachRun) => r.mech[spec.key as keyof Mechanics] as number;
      const top = [...have].sort((a, b) => b.score - a.score).slice(0, Math.max(3, Math.ceil(have.length / 4)));
      usual.push(median(have.slice(-10).map(value)));
      best.push(median(top.map(value)));
      weight.push(have.length);
    }
    const total = weight.reduce((a, b) => a + b, 0);
    if (!total) continue;
    const pool = (v: number[]) => v.reduce((a, x, i) => a + x * weight[i], 0) / total;
    out.push({ ...spec, usual: pool(usual), best: pool(best) });
  }
  // Swing is the same for every kind: how far apart two ordinary runs are.
  const swings = groups.filter((g) => g.length >= 6).map((g) => {
    const s = g.slice(-12).map((r) => r.score);
    return (quantile(s, 0.75) - quantile(s, 0.25)) / median(s);
  }).filter(Number.isFinite);
  if (swings.length) {
    const s = median(swings);
    out.push({ key: "swing", label: "Swing between runs", unit: "%", better: "down", usual: s, best: s });
  }
  return out;
}

function faultOf(kind: string, skill: Skill, readings: Reading[], fit: Fit, runs: number): { fault: FaultKey; severity: number } {
  if (runs < 6) return { fault: "new", severity: 0.4 };
  if (fit === "too-hard") return { fault: "overmatched", severity: 0.9 };
  const get = (k: Reading["key"]) => readings.find((r) => r.key === k);
  const found: { fault: FaultKey; severity: number }[] = [];
  const add = (fault: FaultKey, severity: number) => found.push({ fault, severity: clamp(severity, 0, 1) });

  const acc = get("acc"), stall = get("stall"), fade = get("fade"), ttk = get("ttk"), swing = get("swing");
  if (kind === "clicking" && acc) {
    // Static has a published target. A moving target has none, so the player's own best runs are it.
    if (skill === "Static Clicking" && acc.usual < 0.9) add("rushing", 0.45 + (0.9 - acc.usual) * 4);
    else if (skill !== "Static Clicking" && acc.best - acc.usual > 0.02) add("rushing", 0.35 + (acc.best - acc.usual) * 8);
    if (acc.usual >= 0.95) add("holding-back", 0.45 + (acc.usual - 0.95) * 4);
  }
  if (stall && stall.usual - stall.best > 0.015) add("stalling", 0.35 + (stall.usual - stall.best) * 8);
  if (fade && fade.usual < -0.08) add("fading", 0.3 + (-0.08 - fade.usual) * 3);
  if (ttk && ttk.best > 0 && ttk.usual / ttk.best > 1.06) add("slow-finish", 0.35 + (ttk.usual / ttk.best - 1.06) * 4);
  if (swing && swing.usual > 0.1) add("unsteady", 0.3 + (swing.usual - 0.1) * 3);
  if (fit === "too-easy") add("coasting", 0.5);
  found.sort((a, b) => b.severity - a.severity);
  return found[0] ?? { fault: "balanced", severity: 0.1 };
}

/** Sittings are split by three quiet hours: a hand that has rested that long starts cold. */
const COLD_AFTER = 3 * 3_600_000;
const BUCKETS: [number, number][] = [[1, 1], [2, 2], [3, 3], [4, 4], [5, 6], [7, 8], [9, 12], [13, 18], [19, 26], [27, 36], [37, 50], [51, 80]];

/** Every run against the same player's runs around it, so months of improvement cancel out. */
function ratios(runs: CoachRun[]): Map<CoachRun, number> {
  const out = new Map<CoachRun, number>();
  for (const list of byScenario(runs).values()) {
    if (list.length < 8) continue;
    list.forEach((run, i) => {
      const lo = clamp(i - 7, 0, Math.max(0, list.length - 15));
      const mid = median(list.slice(lo, lo + 15).map((r) => r.score));
      if (mid > 0) out.set(run, run.score / mid);
    });
  }
  return out;
}

export function sessionCurve(runs: CoachRun[], ratio = ratios(runs)): SessionCurve {
  const values = BUCKETS.map(() => [] as number[]);
  const placed: { run: CoachRun; ordinal: number }[] = [];
  const later = new Map<string, { later: number; all: number }>();
  let ordinal = 0, last = -Infinity, sittings = 0;
  for (const run of runs) {
    if (run.at - last > COLD_AFTER) { ordinal = 0; sittings++; }
    last = run.at;
    ordinal++;
    placed.push({ run, ordinal });
    const seen = later.get(run.scenario) ?? { later: 0, all: 0 };
    later.set(run.scenario, { later: seen.later + Number(ordinal > 6), all: seen.all + 1 });
  }
  for (const { run, ordinal: at } of placed) {
    const value = ratio.get(run);
    // Somebody who always opens with the same scenario has only ever played it cold, so its
    // usual score is its cold score and it cannot show a warm-up. Left out, not read as none.
    const seen = later.get(run.scenario)!;
    if (value === undefined || seen.later / seen.all < 0.4) continue;
    const bucket = BUCKETS.findIndex(([from, to]) => at >= from && at <= to);
    if (bucket >= 0) values[bucket].push(value);
  }
  const buckets = BUCKETS.map(([from, to], i) => ({ from, to, n: values[i].length, ratio: values[i].length ? median(values[i]) : NaN }))
    .filter((b) => b.n >= 10);
  const measured = buckets.length >= 5 && buckets[0].from === 1 && sittings >= 10;
  if (!measured) return { buckets, warm: 3, tires: null, measured, sittings };

  const settled = median(buckets.filter((b) => b.from >= 5 && b.from <= 26).map((b) => b.ratio));
  const at = buckets.findIndex((b) => b.ratio >= settled - 0.01);
  const warm = clamp(at <= 0 ? 1 : buckets[at].from - 1, 1, 6);
  let tires: number | null = null;
  for (let i = buckets.length - 1; i > 0 && buckets[i].from > 8 && buckets[i].ratio < settled - 0.015; i--) tires = buckets[i].from;
  return { buckets, warm, tires, measured, sittings };
}

function readinessOf(runs: CoachRun[], curve: SessionCurve, ratio: Map<CoachRun, number>, now: number): Readiness {
  const sitting: CoachRun[] = [];
  let edge = now;
  for (let i = runs.length - 1; i >= 0 && edge - runs[i].at < 45 * 60_000; i--) {
    sitting.push(runs[i]);
    edge = runs[i].at;
  }
  const n = sitting.length;
  const left = Math.max(0, curve.warm - n);
  if (n === 0) return { state: "cold", runs: 0, left };
  if (left > 0) return { state: "warming", runs: n, left };
  const recent = nums(sitting.slice(0, 6).map((r) => ratio.get(r) ?? null));
  const tired = n >= Math.max(15, curve.tires ?? 30) && recent.length >= 4 && median(recent) < 0.97;
  return { state: tired ? "tired" : "ready", runs: n, left: 0 };
}

export function byScenario<T extends { scenario: string }>(runs: T[]): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const run of runs) {
    const list = out.get(run.scenario);
    if (list) list.push(run);
    else out.set(run.scenario, [run]);
  }
  return out;
}

export function levelFrom(scenarios: CoachScenario[], scoreOf: (s: CoachScenario) => number | null, size: number): { level: number | null; rows: CoachScenario[] } {
  const family = new Map<string, { s: CoachScenario; at: number }>();
  for (const s of scenarios) {
    const score = scoreOf(s);
    const at = score === null ? null : positionOf(score, s, size);
    if (at !== null && at > (family.get(s.family)?.at ?? -1)) family.set(s.family, { s, at });
  }
  const top = [...family.values()].sort((a, b) => b.at - a.at).slice(0, 3);
  return { level: top.length ? mean(top.map((t) => t.at)) : null, rows: top.map((t) => t.s) };
}

export function buildReport(input: CoachInput): CoachReport {
  const { now, windowSize } = input;
  const runs = [...input.runs].filter((r) => r.at <= now + DAY).sort((a, b) => a.at - b.at);
  const grouped = byScenario(runs);
  const ratio = ratios(runs);
  const curve = sessionCurve(runs, ratio);

  const skills = SKILLS.map((skill): SkillReport => {
    const kind = THEORY[skill].kind;
    const pool = input.scenarios.filter((s) => s.category === skill);
    const played = pool.filter((s) => grouped.has(s.scenario));
    const all = played.flatMap((s) => grouped.get(s.scenario)!).sort((a, b) => a.at - b.at);
    const bestBy = (until: number) => (s: CoachScenario) => {
      const scores = (grouped.get(s.scenario) ?? []).filter((r) => r.at <= until).map((r) => r.score);
      return scores.length ? Math.max(...scores) : null;
    };
    const { level, rows } = levelFrom(pool, bestBy(Infinity), windowSize);
    // The bad day, on the same boards the good day was measured on. A bad run on a harder
    // board can hold no rank at all there, which still means the bottom of that board.
    const floor = rows.length ? mean(rows.map((s) => {
      const low = quantile(grouped.get(s.scenario)!.slice(-8).map((r) => r.score), 0.2);
      return positionOf(low, s, windowSize) ?? s.window * windowSize;
    })) : null;
    const band = bandFor(level, windowSize);

    const recent = all.filter((r) => now - r.at < 45 * DAY);
    const use = recent.length >= 6 ? recent : all.slice(-30);
    const groups = [...byScenario(use).values()].map((g) => g.slice(-40));
    const readings = readingsOf(groups, kind);

    // What they have been playing lately against what they can do.
    const windowBy = new Map(pool.map((s) => [s.scenario, s]));
    const lately = use.slice(-12).map((r) => windowBy.get(r.scenario)!);
    let fit: Fit = "new";
    if (lately.length >= 4) {
      const unranked = use.slice(-12).filter((r, i) => lately[i].window > 0 && r.score < lately[i].rankMaxes[0]).length;
      const usualBand = median(lately.map((s) => s.window));
      fit = unranked / lately.length > 0.6 && (level === null || usualBand > band) ? "too-hard" : usualBand <= band - 1 ? "too-easy" : "right";
    }

    let { fault, severity } = faultOf(kind, skill, readings, fit, all.length);
    let faultFrom: SkillReport["faultFrom"] = "measured";
    const said = input.reflections.filter((r) => r.skill === skill && now - r.at < 7 * DAY).sort((a, b) => b.at - a.at)[0];
    if (said && said.feel !== "balanced") {
      const weight = 0.75 - (now - said.at) / (7 * DAY) * 0.35;
      if (said.feel === fault) severity = clamp(severity + 0.2, 0, 1);
      else if (weight > severity) { fault = said.feel; severity = weight; faultFrom = "told"; }
    }

    const shifts = played.map((s) => {
      const list = grouped.get(s.scenario)!;
      const fresh = list.filter((r) => now - r.at < 14 * DAY).map((r) => r.score);
      const older = list.filter((r) => now - r.at >= 14 * DAY && now - r.at < 56 * DAY).map((r) => r.score);
      return fresh.length >= 3 && older.length >= 3 ? median(fresh) / median(older) - 1 : null;
    });
    const moved = nums(shifts);

    const acc = readings.find((r) => r.key === "acc");
    const gear = kind !== "clicking" || !acc ? null
      : acc.usual >= 0.95 ? "faster"
      : fault === "rushing" ? "slower" : "hold";

    const richest = [...groups].sort((a, b) => b.length - a.length)[0];
    const lastPlayed = all.length ? all[all.length - 1].at : null;
    return {
      skill, runs: all.length, runs7: all.filter((r) => now - r.at < 7 * DAY).length,
      level, floor: floor === null || level === null ? null : Math.min(floor, level),
      provisional: rows.length < 3,
      trend: moved.length ? median(moved) : null,
      history: Array.from({ length: 12 }, (_, i) => levelFrom(played, bestBy(now - (11 - i) * 7 * DAY), windowSize).level),
      lastPlayed, band, fit, fault, severity, faultFrom, gear, readings,
      lever: kind === "tracking" ? null : leverOf(groups, kind),
      map: richest && richest.length >= 5 ? {
        scenario: richest[0].scenario,
        label: windowBy.get(richest[0].scenario)!.label,
        points: richest.map((r) => ({ at: r.at, score: r.score, acc: r.mech.acc, pace: r.mech.pace })),
      } : null,
      need: 0,
    };
  });

  const known = skills.filter((s) => s.level !== null);
  const top = known.length ? Math.max(...known.map((s) => s.level!)) : 0;
  const sessions = [...input.sessions].sort((a, b) => b.at - a.at);
  for (const s of skills) {
    const gap = s.level === null ? 0.6 : clamp((top - s.level) / 4, 0, 1);
    const stale = s.lastPlayed === null ? 1 : clamp((now - s.lastPlayed) / (14 * DAY), 0, 1);
    // A skill worked on yesterday gives way to one that was not, unless it is far behind.
    const again = sessions.slice(0, 2).filter((p) => p.skill === s.skill && now - p.at < 4 * DAY).length * 0.3;
    s.need = gap + s.severity * 0.6 + stale * 0.3 - again;
  }
  const map = skills.filter((s) => s.runs >= 2).length < 4;
  const focus = map ? null : [...skills].sort((a, b) => b.need - a.need)[0].skill;

  const perDay = new Map<string, number>();
  for (const r of runs) if (now - r.at < 16 * DAY) perDay.set(localDay(r.at), (perDay.get(localDay(r.at)) ?? 0) + 1);
  const today = new Date(now);
  const days = Array.from({ length: 14 }, (_, i) => {
    const day = localDay(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 13 + i, 12).getTime());
    return { day, runs: perDay.get(day) ?? 0 };
  });

  const calls = sessions.map((s) => s.call).filter((c): c is { said: number; got: number } => !!c && c.got > 0).slice(0, 10)
    .map((c) => c.said / c.got - 1);
  return {
    skills, focus, map, curve, readiness: readinessOf(runs, curve, ratio, now), days,
    calls: calls.length ? { n: calls.length, bias: mean(calls), miss: mean(calls.map(Math.abs)) } : null,
    totalRuns: runs.length,
  };
}

export interface RunNote {
  scenario: string;
  label: string;
  skill: Skill | null;
  score: number;
  at: number;
  /** Score against the usual one before it, as a ratio less one. Null with no history. */
  vsUsual: number | null;
  best: boolean;
  facts: { label: string; value: number; usual: number; unit: Reading["unit"]; good: boolean }[];
  /** One sentence: what was different about this run. */
  line: string;
}

/** What was different about one run, against the same player's last dozen on that scenario. */
export function noteRun(run: CoachRun, before: CoachRun[], scenario: CoachScenario | undefined): RunNote {
  const base = { scenario: run.scenario, label: scenario?.label ?? run.scenario, skill: scenario?.category ?? null, score: run.score, at: run.at };
  const past = before.filter((r) => r.scenario === run.scenario && r.at < run.at);
  if (past.length < 3) {
    return { ...base, vsUsual: null, best: false, facts: [], line: past.length ? "Not enough runs here to know what’s normal for you yet." : "First run on this one." };
  }
  const usual = past.slice(-12);
  const mid = median(usual.map((r) => r.score));
  const vsUsual = mid > 0 ? run.score / mid - 1 : null;
  const best = run.score > Math.max(...past.map((r) => r.score));
  const kind = scenario ? THEORY[scenario.category].kind : null;
  const facts: RunNote["facts"] = [];
  const shift: { key: string; size: number; good: boolean }[] = [];
  // Roughly how much each one moves between two ordinary runs, so they can be compared.
  const STEP: Record<string, number> = { acc: 0.02, pace: 0.05, stall: 0.03, fade: 0.08, ttk: 0.05 };
  for (const spec of READINGS) {
    if (spec.key === "ttk" && kind !== "switching") continue;
    if (kind === "tracking" && spec.key !== "acc") continue;
    const value = run.mech[spec.key as keyof Mechanics];
    const was = nums(usual.map((r) => r.mech[spec.key as keyof Mechanics]));
    if (value === null || was.length < 3) continue;
    const u = median(was);
    const moved = spec.key === "pace" || spec.key === "ttk" ? (u > 0 ? value / u - 1 : 0) : value - u;
    const good = spec.better === "up" ? moved >= 0 : moved <= 0;
    facts.push({ label: spec.label, value, usual: u, unit: spec.unit, good });
    shift.push({ key: spec.key, size: Math.abs(moved) / STEP[spec.key], good });
  }
  const at = (key: string) => shift.find((s) => s.key === key && s.size >= 1);
  const acc = at("acc"), pace = at("pace");
  const SAY: Record<string, [string, string]> = {
    acc: kind === "tracking" ? ["You stayed on the target more than usual.", "You were off the target more than usual."] : ["You missed less than usual.", "You missed more than usual."],
    pace: ["You were faster than usual.", "You were slower than usual."],
    stall: ["You went straight from target to target.", "You paused between targets more than usual."],
    fade: ["You kept your pace to the end.", "You slowed down near the end."],
    ttk: ["You finished kills quickly.", "You took longer to finish kills."],
  };
  let line: string;
  if (acc && pace && acc.good !== pace.good) line = pace.good ? "Faster than usual, but you paid for it in misses." : "Cleaner than usual, but slower.";
  else {
    // Prefer the habit that points the same way as the score: that is the one that explains it.
    const way = (vsUsual ?? 0) >= 0;
    const pick = [...shift].filter((s) => s.size >= 1).sort((a, b) => Number(b.good === way) - Number(a.good === way) || b.size - a.size)[0];
    line = pick ? SAY[pick.key][pick.good ? 0 : 1] : "Pretty normal run for you.";
  }
  if (best) line = `New best. ${line}`;
  return { ...base, vsUsual, best, facts, line };
}

