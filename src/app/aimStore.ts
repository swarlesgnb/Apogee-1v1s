/**
 * Keeps the coach's memory between launches: the session being played, the ones finished,
 * and what the player said about them.
 *
 * Plain JSON in the app's user-data folder, written the way ghostStore.ts writes: to a
 * temp file, then renamed, with the last good copy kept as `.bak`. Nothing in it leaves the
 * computer and nothing in it affects a rating.
 */

import { app } from "electron";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { SESSION_LENGTHS, type Minutes, type Session, type SessionResult } from "../core/aim/plan.ts";
import { FAULTS, isSkill, type FaultKey, type Skill } from "../core/aim/theory.ts";

export const RESULTS_KEPT = 60;
export const FLICKS_KEPT = 30;

export interface StoredFlicks {
  at: number; fault: FaultKey; title: string;
  over: number; short: number; fixes: number; total: number; clean: number;
  /** The player asked the coach to work on it. */
  used: boolean;
}

export interface StoredResult extends SessionResult { scenarios: string[] }

export interface AimState {
  version: 1;
  minutes: Minutes;
  /** A skill the player chose over the coach's pick. Cleared when a session is finished. */
  skill: Skill | null;
  session: Session | null;
  /** When the last run was fed in, so a restart picks up after it and never repeats one. */
  seen: number;
  /** Newest last. */
  results: StoredResult[];
  /** The finished session whose summary is still on screen. */
  showing: string | null;
  /** Flick tests taken, newest last. What was found, not the paths. */
  flicks: StoredFlicks[];
  /** The last year whose story the player has opened or put away. */
  storySeen: number;
}

export const emptyAimState = (): AimState => ({ version: 1, minutes: 30, skill: null, session: null, seen: 0, results: [], showing: null, flicks: [], storySeen: 0 });

const storePath = () => join(app.getPath("userData"), "aim.json");
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** Shape only, with anything unusable dropped on its own rather than taking the rest with it. */
function read(path: string): AimState | null {
  try {
    const v: unknown = JSON.parse(readFileSync(path, "utf8"));
    if (!isObject(v) || v.version !== 1 || !Array.isArray(v.results)) return null;
    const session = v.session as Session | null;
    const usable = isObject(session) && typeof session.id === "string" && Array.isArray(session.blocks) &&
      session.blocks.every((b) => isObject(b) && typeof b.scenario === "string" && Array.isArray(b.attempts));
    return {
      version: 1,
      minutes: SESSION_LENGTHS.includes(v.minutes as Minutes) ? (v.minutes as Minutes) : 30,
      skill: isSkill(v.skill) ? v.skill : null,
      session: usable ? session : null,
      seen: typeof v.seen === "number" ? v.seen : 0,
      results: (v.results as StoredResult[]).filter((r) => isObject(r) && typeof r.at === "number" &&
        Array.isArray(r.scenarios) && (r.skill === null || isSkill(r.skill)) && (r.feel === null || r.feel in FAULTS)).slice(-RESULTS_KEPT),
      showing: typeof v.showing === "string" ? v.showing : null,
      flicks: (Array.isArray(v.flicks) ? (v.flicks as StoredFlicks[]) : []).filter((f) => isObject(f) && typeof f.at === "number" && typeof f.title === "string" &&
        typeof f.fault === "string" && f.fault in FAULTS && [f.over, f.short, f.fixes, f.total, f.clean].every(Number.isFinite)).slice(-FLICKS_KEPT),
      storySeen: typeof v.storySeen === "number" ? v.storySeen : 0,
    };
  } catch {
    return null;
  }
}

export function loadAimState(): AimState {
  const path = storePath();
  return read(path) ?? read(`${path}.bak`) ?? emptyAimState();
}

export function saveAimState(state: AimState): void {
  const path = storePath();
  mkdirSync(dirname(path), { recursive: true });
  const temp = `${path}.tmp`;
  writeFileSync(temp, JSON.stringify({ ...state, results: state.results.slice(-RESULTS_KEPT) }));
  // Only a file that still reads is worth keeping as the good copy.
  if (existsSync(path) && read(path)) writeFileSync(`${path}.bak`, readFileSync(path));
  renameSync(temp, path);
}
