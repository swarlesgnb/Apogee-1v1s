/**
 * The runs a player's account remembers and their stats folder may not.
 *
 * A reinstall, a new PC or a tidy-up empties the KovaaK's stats folder, and the year recap
 * used to start wherever the folder did. Every run that was ever uploaded is still on the
 * account, so the recap adds those back. Only the recap: nothing here becomes a file, a
 * playable run, or something the coach judges by.
 *
 * The copy on disk is one file per account, and is never read for a different one.
 */

import { mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { YearRun } from "../aim/year.ts";
import { runDurationSeconds } from "../stats/duration.ts";

/** A row of `runs`, as the account keeps it. Copies made by older builds stop at the hash. */
export interface SavedRun {
  id: string;
  scenario_name: string;
  score: number;
  played_at: string;
  csv_sha256: string;
  challenge_start?: string | null;
  kills?: number | null;
  hit_count?: number | null;
  miss_count?: number | null;
  verification_tier?: string | null;
}

const COLUMNS = "id,scenario_name,score,played_at,csv_sha256,challenge_start,kills,hit_count,miss_count,verification_tier";
const PAGE = 1000;
const ACCOUNT = /^[a-f0-9-]{36}$/i;
/** How much of a file's hash the folder cache keeps. Plenty to tell one player's runs apart. */
export const SHA_LENGTH = 16;

const count = (v: unknown) => v === undefined || v === null || Number.isFinite(v);

function readable(rows: unknown): rows is SavedRun[] {
  return Array.isArray(rows) && rows.every((r) => r && typeof r.id === "string" &&
    typeof r.scenario_name === "string" && r.scenario_name !== "" && Number.isFinite(r.score) &&
    typeof r.played_at === "string" && Number.isFinite(Date.parse(r.played_at)) &&
    typeof r.csv_sha256 === "string" && /^[a-f0-9]{64}$/.test(r.csv_sha256) &&
    count(r.kills) && count(r.hit_count) && count(r.miss_count));
}

/** Longer than any scenario, and shorter than the hour a change of time zone puts on one. */
const LONGEST_RUN = 3_000;

function asYearRun(r: SavedRun): YearRun {
  const played = new Date(r.played_at);
  const secs = runDurationSeconds(r.challenge_start ?? null, played);
  const fired = r.hit_count ?? null;
  return {
    scenario: r.scenario_name, score: r.score, at: played.getTime(), saved: true,
    sound: r.verification_tier !== "rejected",
    secs: secs !== null && secs <= LONGEST_RUN ? secs : null,
    ...(r.kills != null ? { kills: r.kills } : {}),
    ...(fired !== null ? { hits: fired, shots: fired + (r.miss_count ?? 0) } : {}),
  };
}

/**
 * The folder's runs and the account's, each run once.
 *
 * The same run is the same file, so its hash settles it. The scenario and the second it
 * ended settle it too, for a file something has rewritten since it was uploaded.
 */
export function withSaved(folder: YearRun[], saved: SavedRun[]): YearRun[] {
  const when = (scenario: string, at: number) => `${Math.floor(at / 1000)} ${scenario}`;
  const files = new Set(folder.map((r) => r.sha)), seen = new Set(folder.map((r) => when(r.scenario, r.at)));
  const out = [...folder];
  for (const row of saved) {
    const run = asYearRun(row), key = when(run.scenario, run.at);
    if (files.has(row.csv_sha256.slice(0, SHA_LENGTH)) || seen.has(key)) continue;
    seen.add(key);
    out.push(run);
  }
  return out.sort((a, b) => a.at - b.at);
}

/** As much of the Supabase client as this needs, so a test can stand in for it. */
interface Query extends PromiseLike<{ data: unknown; error: { message: string } | null }> {
  eq(column: string, value: string): Query;
  lt(column: string, value: string): Query;
  gt(column: string, value: string): Query;
  order(column: string): Query;
  limit(n: number): Query;
}
export interface RunsClient { from(table: "runs"): { select(columns: string): unknown } }

/**
 * Every run on the account from before a moment. All of them or an error: half a year
 * would be shown as the whole of it.
 *
 * Paged by hash because unique (player_id, csv_sha256) is an index. Paging by id timed out
 * on the real table.
 */
export async function downloadSavedRuns(client: RunsClient, playerId: string, before: Date): Promise<SavedRun[]> {
  const out: SavedRun[] = [];
  for (let after = ""; ;) {
    let query = (client.from("runs").select(COLUMNS) as Query)
      .eq("player_id", playerId).lt("played_at", before.toISOString()).order("csv_sha256").limit(PAGE);
    if (after) query = query.gt("csv_sha256", after);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    if (!readable(data)) throw new Error("the saved runs came back unreadable");
    if (!data.length) return out;
    const last = data[data.length - 1].csv_sha256;
    if (last <= after) throw new Error("the saved runs stopped advancing");
    out.push(...data);
    after = last;
  }
}

interface Copy { savedAt: number; full: boolean; runs: SavedRun[] }

export class SavedHistory {
  private copies = new Map<string, Copy | null>();
  private writes = 0;
  constructor(private readonly dir: string, private readonly player: () => string | null) {}

  private path(id: string): string {
    if (!ACCOUNT.test(id)) throw new Error("not an account id");
    return join(this.dir, `${id}.json`);
  }

  private copy(id: string): Copy | null {
    const held = this.copies.get(id);
    if (held !== undefined) return held;
    let copy: Copy | null = null;
    try {
      const d = JSON.parse(readFileSync(this.path(id), "utf8"));
      if (d.version === 1 && d.playerId === id && readable(d.runs)) copy = { savedAt: Date.parse(d.savedAt) || 0, full: d.full === true, runs: d.runs };
    } catch { /* No copy yet, or one that cannot be read: either way there is nothing to add. */ }
    this.copies.set(id, copy);
    return copy;
  }

  /** Changes whenever `runs` would answer differently for the same folder. */
  stamp(): string { return `${this.player() ?? ""}:${this.writes}`; }

  /**
   * The signed-in account's runs. Signed out, a copy counts only when it shares runs with
   * this folder, which makes it the same player's and not whoever used the PC before.
   */
  runs(folder: YearRun[]): SavedRun[] {
    const me = this.player();
    if (me) return this.copy(me)?.runs ?? [];
    let ids: string[];
    try { ids = readdirSync(this.dir).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5)).filter((id) => ACCOUNT.test(id)); } catch { return []; }
    const files = new Set(folder.map((r) => r.sha));
    let best: SavedRun[] = [], most = 0;
    for (const id of ids) {
      const runs = this.copy(id)?.runs ?? [];
      const shared = runs.reduce((n, r) => n + (files.has(r.csv_sha256.slice(0, SHA_LENGTH)) ? 1 : 0), 0);
      if (shared > most) { best = runs; most = shared; }
    }
    return best;
  }

  /** Whether this account's copy already has everything from before `end`. */
  covers(id: string, end: Date): boolean {
    const copy = this.copy(id);
    return copy !== null && copy.full && copy.savedAt >= end.getTime();
  }

  save(id: string, runs: SavedRun[], now = new Date()): void {
    const path = this.path(id);
    this.copies.set(id, { savedAt: now.getTime(), full: true, runs });
    this.writes++;
    mkdirSync(this.dir, { recursive: true });
    writeFileSync(`${path}.tmp`, JSON.stringify({ version: 1, playerId: id, savedAt: now.toISOString(), full: true, runs }));
    renameSync(`${path}.tmp`, path);
  }
}
