/**
 * A year of aiming as one orbit.
 *
 * Every day played is a point on it. How far out the point sits is how far above the
 * player's own usual they aimed that day, so the best day of the year is the farthest point
 * of the orbit, which is what "apogee" means. Against themselves only: a day on an easy
 * scenario is no farther out than a day on a hard one.
 *
 * `buildYear` is the picture and is cheap. `tellYear` is the story of a finished year and
 * leaves out anything there are too few runs to say.
 */

import { byScenario, levelFrom, localDay, type CoachRun, type CoachScenario } from "./coach.ts";
import { median } from "./mechanics.ts";
import { SKILLS, type Skill } from "./theory.ts";

/** Runs with a known usual a day needs before it has a distance. */
const RATED_RUNS = 5;
/** And before it can be the best day of the year, which one lucky scenario should not decide. */
const APOGEE_RUNS = 8;
/** Runs in a year before there is a story in it. */
export const STORY_RUNS = 50;

export interface YearDay {
  /** 1 to 366. */
  n: number;
  day: string;
  runs: number;
  /** Median score against the usual around it, as a ratio less one. Null with too little to go on. */
  form: number | null;
}

export interface Year {
  year: number;
  /** Days in it: 365 or 366. */
  length: number;
  /** Today's number if the year is still going, or null. */
  today: number | null;
  days: YearDay[];
  runs: number;
  apogee: YearDay | null;
}

export interface YearStory {
  year: number;
  runs: number;
  days: number;
  scenarios: number;
  /** Most days in a row. */
  streak: number;
  /** Runs in each month, January first. */
  months: number[];
  /** The two hours most runs start in, and their share, when it is a real habit. */
  hours: { from: number; share: number } | null;
  most: { label: string; runs: number }[];
  climb: { label: string; from: number; to: number; gain: number; runs: number } | null;
  /** Level in each skill when the year had enough to read, and at its end. */
  shape: { since: number; from: (number | null)[]; to: (number | null)[]; skills: Skill[]; grew: Skill | null } | null;
  apogee: (YearDay & { label: string }) | null;
}

const dayNumber = (d: Date) => Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 1)) / 86_400_000) + 1;
const inYear = (runs: CoachRun[], year: number) => runs.filter((r) => new Date(r.at).getFullYear() === year);

/**
 * How each run compares with the same scenario on the days around it. Never with its own
 * day: twelve great runs in one evening would be their own usual, and the day would vanish.
 */
function againstOtherDays(all: CoachRun[], year: number): Map<CoachRun, number> {
  const out = new Map<CoachRun, number>();
  for (const list of byScenario(all).values()) {
    for (let i = 0; i < list.length;) {
      const day = localDay(list[i].at);
      let j = i;
      while (j < list.length && localDay(list[j].at) === day) j++;
      if (new Date(list[i].at).getFullYear() === year) {
        const near = [...list.slice(Math.max(0, i - 12), i), ...list.slice(j, j + 12)].map((r) => r.score);
        const mid = near.length >= 6 ? median(near) : 0;
        if (mid > 0) for (let k = i; k < j; k++) out.set(list[k], list[k].score / mid);
      }
      i = j;
    }
  }
  return out;
}

export function buildYear(all: CoachRun[], year: number, now: number): Year {
  const ratio = againstOtherDays(all, year);
  const length = new Date(year, 1, 29).getMonth() === 1 ? 366 : 365;
  const byDay = new Map<string, CoachRun[]>();
  const runs = inYear(all, year);
  for (const r of runs) {
    const key = localDay(r.at);
    const list = byDay.get(key);
    if (list) list.push(r); else byDay.set(key, [r]);
  }
  let apogee: YearDay | null = null;
  const days = [...byDay].map(([day, list]): YearDay => {
    const rated = list.map((r) => ratio.get(r)).filter((v): v is number => v !== undefined);
    const at: YearDay = { n: dayNumber(new Date(list[0].at)), day, runs: list.length, form: rated.length >= RATED_RUNS ? median(rated) - 1 : null };
    if (at.form !== null && at.form > 0 && rated.length >= APOGEE_RUNS && at.form > (apogee?.form ?? 0)) apogee = at;
    return at;
  }).sort((a, b) => a.n - b.n);
  const today = new Date(now);
  return { year, length, today: today.getFullYear() === year ? dayNumber(today) : null, days, runs: runs.length, apogee };
}

export function tellYear(all: CoachRun[], year: number, scenarios: CoachScenario[], windowSize: number, picture: Year): YearStory | null {
  const runs = inYear(all, year).sort((a, b) => a.at - b.at);
  if (runs.length < STORY_RUNS || picture.days.length < 5) return null;
  const known = new Map(scenarios.map((s) => [s.scenario, s]));
  const grouped = byScenario(runs);

  let streak = 0, row = 0, last = -1;
  for (const d of picture.days) { row = d.n === last + 1 ? row + 1 : 1; last = d.n; streak = Math.max(streak, row); }

  const months = Array<number>(12).fill(0);
  const clock = Array<number>(24).fill(0);
  for (const r of runs) { const d = new Date(r.at); months[d.getMonth()]++; clock[d.getHours()]++; }
  const pairs = clock.map((n, h) => n + clock[(h + 1) % 24]);
  const from = pairs.indexOf(Math.max(...pairs));
  const share = pairs[from] / runs.length;

  let climb: YearStory["climb"] = null;
  for (const [scenario, list] of grouped) {
    // Enough runs, over enough days, that the first eight and the last eight are not one evening.
    if (list.length < 24 || list[list.length - 1].at - list[0].at < 14 * 86_400_000) continue;
    const was = median(list.slice(0, 8).map((r) => r.score)), is = median(list.slice(-8).map((r) => r.score));
    if (!(was > 0) || is / was - 1 < 0.02) continue;
    if (!climb || is / was - 1 > climb.gain) climb = { label: scenario, from: was, to: is, gain: is / was - 1, runs: list.length };
  }

  // The first month-end at which at least four skills have a level, against the year's end.
  const levels = (until: number) => SKILLS.map((skill) => levelFrom(scenarios.filter((s) => s.category === skill), (s) => {
    const scores = (upTo.get(s.scenario) ?? []).filter((r) => r.at < until).map((r) => r.score);
    return scores.length ? Math.max(...scores) : null;
  }, windowSize).level);
  const upTo = byScenario(all.filter((r) => known.has(r.scenario)));
  let shape: YearStory["shape"] = null;
  const end = levels(new Date(year + 1, 0, 1).getTime());
  for (let m = 0; m < 11 && !shape; m++) {
    const then = levels(new Date(year, m + 1, 1).getTime());
    if (then.filter((v) => v !== null).length < 4) continue;
    let grew: Skill | null = null, most = 0.25;
    then.forEach((v, i) => { const up = v === null || end[i] === null ? 0 : end[i]! - v; if (up > most) { most = up; grew = SKILLS[i]; } });
    if (grew) shape = { since: m, from: then, to: end, skills: [...SKILLS], grew };
    else break;
  }

  const best = picture.apogee;
  const bestDay = best && byScenario(runs.filter((r) => localDay(r.at) === best.day));
  const bestOn = bestDay && [...bestDay].sort((a, b) => b[1].length - a[1].length)[0][0];
  return {
    year, runs: runs.length, days: picture.days.length, scenarios: grouped.size, streak, months,
    hours: share >= 0.25 ? { from, share } : null,
    most: [...grouped].map(([s, l]) => ({ label: s, runs: l.length })).sort((a, b) => b.runs - a.runs).slice(0, 3),
    climb, shape, apogee: best && bestOn ? { ...best, label: bestOn } : null,
  };
}

/**
 * Where a day sits on a drawn orbit. Shared by the app and the share card, so they are one
 * picture. Angles start at the top and run clockwise; `form` of 12 percent is the edge.
 */
export function orbitPoint(d: { n: number; form: number | null }, length: number, c: number, radius: number, reach: number): [number, number] {
  const a = -Math.PI / 2 + ((d.n - 1) / length) * Math.PI * 2;
  const r = radius + Math.max(-0.6, Math.min(1, (d.form ?? 0) / 0.12)) * reach;
  return [c + Math.cos(a) * r, c + Math.sin(a) * r];
}
