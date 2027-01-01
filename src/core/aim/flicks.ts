/**
 * What the hand does between two targets.
 *
 * KovaaK's stats say whether a shot hit and never how the crosshair got there, so the
 * coach has always had to ask about overflicking and shaking. The flick test in the app
 * can watch: thirty targets, and the pointer's path to each. This reads those paths.
 *
 * A flick is one big movement and then corrections, and the seam between them is where
 * speed falls away or the hand turns back (the two-component model of aimed movement, from
 * Woodworth 1899 on). Where that first movement ends, past the target or short of it, is
 * the overflick or underflick. Distances are in target widths along the line from start to
 * target, so near and far targets can be compared.
 *
 * It is the desktop pointer, not the game: read the habit, not the numbers.
 */

import type { FaultKey } from "./theory.ts";
import { median } from "./mechanics.ts";

/** Milliseconds, then pixels. */
export type Sample = [t: number, x: number, y: number];
export interface FlickInput { from: [number, number]; to: [number, number]; r: number; misses: number; path: Sample[] }

export interface Flick {
  /** Where the first movement ended along the line, in target radii from the centre: + is past it. */
  landing: number;
  /** Movements after the first. */
  fixes: number;
  /** Milliseconds: until moving, the first movement, and everything after it. */
  react: number; move: number; settle: number;
  misses: number;
  right: boolean;
  /** The path turned so every flick starts at 0,0 and its target sits at 1,0. */
  line: [number, number][];
}

export interface FlickReading {
  n: number;
  over: number; short: number; on: number;
  landing: number; fixes: number; react: number; move: number; settle: number; total: number;
  /** Share of targets hit with the first click. */
  clean: number;
  left: number | null; right: number | null;
  fault: FaultKey;
  title: string; says: string; cue: string;
  flicks: Flick[];
}

export const MIN_FLICKS = 12;
const STEP = 8;

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && Math.abs(v) < 1e7;

/** The renderer's word for it, checked before anything is measured. */
export function readInput(raw: unknown): FlickInput[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 60).filter((f): f is FlickInput => !!f && [f.from, f.to].every((p) => Array.isArray(p) && p.length === 2 && p.every(finite)) &&
    finite(f.r) && f.r > 0 && finite(f.misses) && f.misses >= 0 && Array.isArray(f.path) && f.path.length <= 20_000 &&
    f.path.every((s: unknown) => Array.isArray(s) && s.length === 3 && s.every(finite)));
}

export function readFlick(f: FlickInput): Flick | null {
  const dx = f.to[0] - f.from[0], dy = f.to[1] - f.from[1], D = Math.hypot(dx, dy);
  const raw = f.path.filter((s, i) => i === 0 || s[0] > f.path[i - 1][0]);
  if (D < f.r * 2 || raw.length < 5) return null;
  const t0 = raw[0][0], end = raw[raw.length - 1][0];
  if (end - t0 < 40 || end - t0 > 4000) return null;

  // Even steps, so a fast mouse and a slow one are read alike.
  const along: number[] = [], across: number[] = [];
  let k = 0;
  for (let t = t0; t <= end; t += STEP) {
    while (k < raw.length - 2 && raw[k + 1][0] < t) k++;
    const a = raw[k], b = raw[k + 1], u = Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0])));
    const x = a[1] + (b[1] - a[1]) * u - f.from[0], y = a[2] + (b[2] - a[2]) * u - f.from[1];
    along.push((x * dx + y * dy) / D);
    across.push((x * -dy + y * dx) / D);
  }
  const smooth = (v: number[]) => v.map((_, i) => { const w = v.slice(Math.max(0, i - 2), i + 3); return w.reduce((p, q) => p + q, 0) / w.length; });
  const sx = smooth(along), sy = smooth(across);
  const vel = sx.slice(1).map((v, i) => v - sx[i]);
  const speed = sx.slice(1).map((v, i) => Math.hypot(v - sx[i], sy[i + 1] - sy[i]));
  const top = Math.max(...speed), peak = speed.indexOf(top);
  if (!(top > 0)) return null;

  let start = peak;
  while (start > 0 && speed[start - 1] > top * 0.05) start--;
  // The first movement is over when the hand turns back, all but stops, or speeds up again.
  let stop = speed.length - 1;
  for (let i = peak + 1; i < speed.length; i++) {
    const again = speed[i] < top * 0.3 && speed[Math.min(speed.length - 1, i + 3)] > speed[i] * 1.5 + top * 0.02;
    if (vel[i] <= 0 || speed[i] < top * 0.08 || again) { stop = i; break; }
  }
  let fixes = 0, moving = false;
  for (let i = stop + 1; i < speed.length; i++) {
    if (!moving && speed[i] > top * 0.06) { moving = true; fixes++; }
    else if (moving && (speed[i] < top * 0.03 || vel[i] * vel[i - 1] < 0 && Math.abs(vel[i]) > top * 0.01)) moving = false;
  }
  const every = Math.max(1, Math.ceil(along.length / 60));
  return {
    landing: (sx[stop] - D) / f.r, fixes,
    react: start * STEP, move: (stop - start) * STEP, settle: (speed.length - stop) * STEP,
    misses: f.misses, right: dx > 0,
    line: along.map((v, i): [number, number] => [v / D, across[i] / D]).filter((_, i) => i % every === 0 || i === along.length - 1),
  };
}

export function readFlicks(input: FlickInput[]): FlickReading | null {
  const flicks = input.map(readFlick).filter((f): f is Flick => f !== null);
  const n = flicks.length;
  if (n < MIN_FLICKS) return null;
  const mid = (of: (f: Flick) => number, list = flicks) => median(list.map(of));
  const over = flicks.filter((f) => f.landing > 1).length / n, short = flicks.filter((f) => f.landing < -1).length / n;
  const on = 1 - over - short;
  const fixes = mid((f) => f.fixes), settle = mid((f) => f.settle), move = mid((f) => f.move), react = mid((f) => f.react);
  const clean = flicks.filter((f) => f.misses === 0).length / n;
  const side = (right: boolean) => { const l = flicks.filter((f) => f.right === right); return l.length >= 5 ? mid((f) => f.landing, l) : null; };

  const pct = (v: number) => `${Math.round(v * 100)}%`;
  let fault: FaultKey, title: string, says: string, cue: string;
  if (clean < 0.8) {
    fault = "rushing"; title = "You click before you arrive";
    says = `${pct(1 - clean)} of targets took more than one click. Your hand was still moving when you fired.`; cue = "Arrive, then click. In that order.";
  } else if (over >= 0.35 && over > short) {
    fault = "overflick"; title = "You flick past the target";
    says = `${pct(over)} of your flicks went past it, so you had to stop, turn around and come back.`; cue = "Land just short, then ease on.";
  } else if (fixes >= 3) {
    fault = "shaky"; title = "You need too many little fixes";
    says = `You usually made ${Math.round(fixes)} small corrections after the first movement. One is plenty.`; cue = "One big move, one small fix, click.";
  } else if (settle > 260 && settle > move) {
    fault = "doubt"; title = "You wait to be sure";
    says = `You got there in ${Math.round(move)} ms, then took another ${Math.round(settle)} ms to click.`; cue = "First good moment, click.";
  } else {
    fault = "balanced"; title = "One move, one fix, click";
    says = short > over ? "You land just short and ease on. That’s the shape good flicks have." : "Most of your flicks land on the target the first time.";
    cue = "Keep that shape and go a little faster.";
  }
  return { n, over, short, on, landing: mid((f) => f.landing), fixes, react, move, settle, total: react + move + settle, clean, left: side(false), right: side(true), fault, title, says, cue, flicks };
}
