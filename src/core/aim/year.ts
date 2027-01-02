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
 *
 * Both read the whole KovaaK's stats folder, and last year's adds what the account still has
 * and the folder has lost (history/savedRuns.ts). Nothing here asks whether a scenario is in an
 * Apogee season or whether Apogee was open at the time: a year of aim training is every run
 * in it, and most of them are on somebody else's scenarios.
 */

import { byScenario, localDay, type CoachRun } from "./coach.ts";
import { median } from "./mechanics.ts";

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

/** A run as the year reads it: the coach's, and what it added up to where that is known. */
export interface YearRun extends Omit<CoachRun, "mech"> {
  /** Seconds played, or null when nothing says. */
  secs?: number | null;
  shots?: number;
  hits?: number;
  kills?: number;
  /** False when the file disagrees with itself. It was still played, but its score proves nothing. */
  sound?: boolean;
  /** Off the account: the stats folder no longer has it. */
  saved?: boolean;
  /** The start of its file's hash, for a run that is in the folder. */
  sha?: string;
}

export type Kind = "clicking" | "tracking" | "switching";
export const KINDS: Kind[] = ["clicking", "tracking", "switching"];

export interface YearStory {
  year: number;
  runs: number;
  days: number;
  scenarios: number;
  /** How many of the runs came off the account. */
  saved: number;
  /** The first run there is, when it is some way into this year: nothing before it can be counted. */
  from: string | null;
  /** Time inside runs, and targets killed, over the runs that say. */
  seconds: number;
  kills: number;
  /** How many say, and whether that is near enough all of them for the two above to stand for the year. */
  timed: { runs: number; all: boolean };
  /** Most days in a row. */
  streak: number;
  /** Runs in each month, January first. */
  months: number[];
  /** The two hours most runs start in, and their share, when it is a real habit. */
  hours: { from: number; share: number } | null;
  /** The day with the most runs. */
  biggest: { day: string; runs: number };
  /** Share of the time in each kind of aiming, and how far scores on it moved. Most first. */
  kinds: { kind: Kind; seconds: number; share: number; scenarios: number; gain: number | null }[];
  most: { label: string; runs: number }[];
  /** Runs that beat every earlier run on the same scenario. `wall` is the year in order, one digit for every `per` runs: 0 for none, up to 9 for all. */
  bests: { runs: number; per: number; wall: string };
  climbs: { label: string; from: number; to: number; gain: number; runs: number }[];
  apogee: (YearDay & { label: string }) | null;
}

const dayNumber = (d: Date) => Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 1)) / 86_400_000) + 1;
const inYear = (runs: YearRun[], year: number) => runs.filter((r) => new Date(r.at).getFullYear() === year);
const sound = (runs: YearRun[]) => runs.filter((r) => r.sound !== false);

/**
 * What a scenario trains, read from how it is played. No list could name it: KovaaK's has
 * tens of thousands of scenarios, and the one shipped here knew a third of a real year's runs.
 *
 * A click kills in a hit or a few. Held fire is told apart by the time on target a kill
 * takes: switching targets die in about half a second and tracking ones last for several,
 * or never die at all. Checked against the 157 scenarios in a real folder: switching ran
 * 0.2 to 0.6 seconds and tracking 3.3 and up, with nothing between.
 */
export function kindOf(every: YearRun[]): Kind | null {
  const runs = every.filter((r) => r.hits !== undefined);
  const sum = (f: (r: YearRun) => number | null | undefined) => runs.reduce((n, r) => n + (f(r) ?? 0), 0);
  const shots = sum((r) => r.shots), hits = sum((r) => r.hits), kills = sum((r) => r.kills), secs = sum((r) => r.secs);
  if (hits <= 0) return null;
  // Nothing died. Held fire runs to hundreds of shots a minute; a few clicks say nothing.
  if (kills <= 0) return shots / runs.length >= 300 ? "tracking" : null;
  const each = hits / kills;
  if (each < 5) return "clicking";
  const held = secs > 0 && shots > 0 ? each * (secs / shots) : each / 100;
  return held < 1.3 ? "switching" : "tracking";
}

/**
 * How each run compares with the same scenario on the days around it. Never with its own
 * day: twelve great runs in one evening would be their own usual, and the day would vanish.
 */
function againstOtherDays(all: YearRun[], year: number): Map<YearRun, number> {
  const out = new Map<YearRun, number>();
  for (const list of byScenario(sound(all)).values()) {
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

export function buildYear(all: YearRun[], year: number, now: number): Year {
  const ratio = againstOtherDays(all, year);
  const length = new Date(year, 1, 29).getMonth() === 1 ? 366 : 365;
  const byDay = new Map<string, YearRun[]>();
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

/** Runs a square of the wall can stand for before there are more squares than a screen holds. */
const WALL = 1400;

/** Which of the year's runs beat everything before them on the same scenario. */
function beatOwnBest(all: YearRun[], runs: YearRun[]): boolean[] {
  const best = new Map<string, number>(), beat = new Set<YearRun>();
  for (const r of sound(all)) {
    const was = best.get(r.scenario);
    if (was !== undefined && r.score > was) beat.add(r);
    if (was === undefined || r.score > was) best.set(r.scenario, r.score);
  }
  return runs.map((r) => beat.has(r));
}

/** How far a kind of aiming moved: the middle scenario's last third against its first. */
function gainOver(lists: YearRun[][]): number | null {
  const gains: number[] = [];
  for (const all of lists) {
    const list = sound(all);
    if (list.length < 12 || list[list.length - 1].at - list[0].at < 7 * 86_400_000) continue;
    const third = Math.floor(list.length / 3);
    const was = median(list.slice(0, third).map((r) => r.score)), is = median(list.slice(-third).map((r) => r.score));
    if (was > 0) gains.push(is / was - 1);
  }
  return gains.length >= 3 ? median(gains) : null;
}

export function tellYear(everything: YearRun[], year: number, picture: Year): YearStory | null {
  const all = [...everything].sort((a, b) => a.at - b.at);
  const runs = inYear(all, year);
  if (runs.length < STORY_RUNS || picture.days.length < 5) return null;
  const by = byScenario(runs);
  const seconds = (list: YearRun[]) => list.reduce((n, r) => n + (r.secs ?? 0), 0);

  let streak = 0, row = 0, last = -1;
  for (const d of picture.days) { row = d.n === last + 1 ? row + 1 : 1; last = d.n; streak = Math.max(streak, row); }

  const months = Array<number>(12).fill(0);
  const clock = Array<number>(24).fill(0);
  for (const r of runs) { const d = new Date(r.at); months[d.getMonth()]++; clock[d.getHours()]++; }
  const pairs = clock.map((n, h) => n + clock[(h + 1) % 24]);
  const from = pairs.indexOf(Math.max(...pairs));
  const share = pairs[from] / runs.length;
  const big = picture.days.reduce((a, b) => (b.runs > a.runs ? b : a));

  const sorted = new Map<Kind, YearRun[][]>();
  for (const list of by.values()) {
    const kind = kindOf(list);
    if (kind) sorted.set(kind, [...(sorted.get(kind) ?? []), list]);
  }
  const timed = [...sorted.values()].reduce((n, lists) => n + seconds(lists.flat()), 0);
  const kinds = timed > 0 ? [...sorted].map(([kind, lists]) => {
    const secs = seconds(lists.flat());
    return { kind, seconds: secs, share: secs / timed, scenarios: lists.length, gain: gainOver(lists) };
  }).sort((a, b) => b.seconds - a.seconds) : [];

  const climbs: YearStory["climbs"] = [];
  for (const [scenario, every] of by) {
    const list = sound(every);
    // Enough runs, over enough days, that the first eight and the last eight are not one evening.
    if (list.length < 24 || list[list.length - 1].at - list[0].at < 14 * 86_400_000) continue;
    const was = median(list.slice(0, 8).map((r) => r.score)), is = median(list.slice(-8).map((r) => r.score));
    if (was > 0 && is / was - 1 >= 0.02) climbs.push({ label: scenario, from: was, to: is, gain: is / was - 1, runs: list.length });
  }
  climbs.sort((a, b) => b.gain - a.gain);

  const beat = beatOwnBest(all, runs), per = Math.ceil(runs.length / WALL);
  let wall = "";
  for (let i = 0; i < beat.length; i += per) {
    const some = beat.slice(i, i + per);
    wall += Math.ceil((some.filter(Boolean).length / some.length) * 9);
  }

  const best = picture.apogee;
  const bestDay = best && byScenario(runs.filter((r) => localDay(r.at) === best.day));
  const bestOn = bestDay && [...bestDay].sort((a, b) => b[1].length - a[1].length)[0][0];
  const first = new Date(all[0].at), known = runs.filter((r) => r.secs != null).length;
  return {
    year, runs: runs.length, days: picture.days.length, scenarios: by.size, streak, months,
    from: first.getFullYear() === year && dayNumber(first) > 31 ? localDay(all[0].at) : null,
    saved: runs.filter((r) => r.saved).length, timed: { runs: known, all: known >= runs.length * 0.98 },
    seconds: Math.round(seconds(runs)), kills: runs.reduce((n, r) => n + (r.kills ?? 0), 0),
    hours: share >= 0.25 ? { from, share } : null,
    biggest: { day: big.day, runs: big.runs }, kinds,
    most: [...by].map(([s, l]) => ({ label: s, runs: l.length })).sort((a, b) => b.runs - a.runs).slice(0, 5),
    bests: { runs: beat.filter(Boolean).length, per, wall },
    climbs: climbs.slice(0, 3), apogee: best && bestOn ? { ...best, label: bestOn } : null,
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
