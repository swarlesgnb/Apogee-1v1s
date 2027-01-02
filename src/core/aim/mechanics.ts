/**
 * How a run was played, read from the file KovaaK's already writes.
 *
 * A score says how well a run went and nothing about why. The same stats file holds the
 * time of every kill and the shots each one took, which is enough to separate a player who
 * is fast and careless from one who is exact and slow. This turns one parsed run into the
 * handful of numbers the coach reads.
 *
 * Only what the file can support. It has no cursor path, so an overflick, a shaky track and
 * a late reaction all look the same from here: lost time. Those are asked of the player
 * (theory.ts, FEEL) rather than guessed at.
 *
 * Pure, and small on purpose: one of these is kept for every run in the folder.
 */

import type { ParsedRun } from "../stats/parseStatsFile.ts";

export interface Mechanics {
  /** Hits over shots, 0..1. On held-fire scenarios this is time on target. */
  acc: number | null;
  /** Kills per second between the first kill and the last. */
  pace: number | null;
  /** Share of gaps between kills that ran over twice the usual gap, 0..1. */
  stall: number | null;
  /** Last third's pace against the first third's: -0.1 is 10% slower by the end. */
  fade: number | null;
  /** Middle half of the gaps over the middle gap. Lower is a steadier rhythm. */
  rough: number | null;
  /** Middle time from first hit to kill, in seconds. */
  ttk: number | null;
  /** Centimetres for a full turn, only where the file states it or it can be derived. */
  cm: number | null;
  fov: number | null;
  /** Times the run was paused. A paused run is not evidence of pace. */
  pauses: number;
}

/** Fewer kills than this and the gaps between them are an anecdote. */
export const MIN_KILLS_FOR_TIMING = 15;

export function median(values: number[]): number {
  if (values.length === 0) return NaN;
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function quantile(values: number[], q: number): number {
  if (values.length === 0) return NaN;
  const s = [...values].sort((a, b) => a - b);
  const at = (s.length - 1) * q;
  const lo = Math.floor(at);
  return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (at - lo);
}

/** "20:50:13.683" to seconds since midnight, or NaN. */
function clock(stamp: string): number {
  const m = /^(\d{1,2}):(\d{2}):(\d{2}(?:\.\d+)?)$/.exec(stamp.trim());
  return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] : NaN;
}

/** Degrees turned per count at sensitivity 1, for the scales whose yaw is published. */
const YAW: Record<string, number> = { valorant: 0.07, overwatch: 0.0066, source: 0.022, "cs:go": 0.022, csgo: 0.022, "apex legends": 0.022, quake: 0.022 };

export function cmPer360(scale: string | null, sens: number | null, dpi: number | null): number | null {
  if (!scale || !sens || sens <= 0) return null;
  const name = scale.trim().toLowerCase();
  if (/^cm\b/.test(name)) return sens >= 5 && sens <= 200 ? sens : null;
  const yaw = YAW[name];
  if (!yaw || !dpi || dpi < 100) return null;
  const cm = (360 / (yaw * sens * dpi)) * 2.54;
  return cm >= 5 && cm <= 200 ? Math.round(cm * 10) / 10 : null;
}

const round = (n: number, places = 4) => Number(n.toFixed(places));

export function readMechanics(run: ParsedRun): Mechanics {
  const shots = run.weapons.reduce((n, w) => n + (w.shots ?? 0), 0);
  const hits = run.weapons.reduce((n, w) => n + (w.hits ?? 0), 0);
  const pauses = Number(run.raw["Pause Count"]) || 0;
  const out: Mechanics = {
    acc: shots > 0 ? round(Math.min(1, hits / shots)) : null,
    pace: null, stall: null, fade: null, rough: null, ttk: null,
    cm: cmPer360(run.sensScale, run.horizSens, run.dpi),
    fov: run.fov,
    pauses,
  };

  // `Kill #` is a running counter: a penalty row repeats the number before it, so only
  // rows that advance it are kills.
  const times: number[] = [];
  const ttks: number[] = [];
  let counted = 0;
  let day = 0;
  for (const row of run.killRows) {
    if (row.killNumber <= counted) continue;
    counted = row.killNumber;
    let t = clock(row.timestamp);
    if (Number.isNaN(t)) continue;
    t += day;
    if (times.length > 0 && t < times[times.length - 1] - 43_200) {
      day += 86_400;
      t += 86_400;
    }
    times.push(t);
    if (row.ttk !== null && row.ttk > 0) ttks.push(row.ttk);
  }
  if (times.length < MIN_KILLS_FOR_TIMING || pauses > 0) return out;

  const first = times[0];
  const last = times[times.length - 1];
  const span = last - first;
  if (!(span > 5)) return out;

  const gaps = times.slice(1).map((t, i) => t - times[i]).filter((g) => g >= 0);
  const mid = median(gaps);
  out.pace = round((times.length - 1) / span);
  if (mid > 0) {
    out.stall = round(gaps.filter((g) => g > 2 * mid).length / gaps.length);
    out.rough = round((quantile(gaps, 0.75) - quantile(gaps, 0.25)) / mid);
  }
  const early = times.filter((t) => t > first && t <= first + span / 3).length;
  const late = times.filter((t) => t > last - span / 3).length;
  if (early >= 4) out.fade = round(late / early - 1);
  if (ttks.length >= MIN_KILLS_FOR_TIMING) out.ttk = round(median(ttks));
  return out;
}

/** Fixed order for the disk cache, so a run costs a short array and not nine key names. */
const KEYS = ["acc", "pace", "stall", "fade", "rough", "ttk", "cm", "fov", "pauses"] as const;
export type PackedMechanics = (number | null)[];
export const packMechanics = (m: Mechanics): PackedMechanics => KEYS.map((k) => m[k]);
export function unpackMechanics(p: PackedMechanics): Mechanics {
  return Object.fromEntries(KEYS.map((k, i) => [k, p[i] ?? (k === "pauses" ? 0 : null)])) as unknown as Mechanics;
}
