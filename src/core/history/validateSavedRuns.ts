/** Checks the runs an account adds back to last year's recap. Run: npm run validate:saved-runs */

import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildYear, tellYear, type YearRun } from "../aim/year.ts";
import { downloadSavedRuns, SavedHistory, SHA_LENGTH, withSaved, type RunsClient, type SavedRun } from "./savedRuns.ts";

let failed = 0, passed = 0;
function check(what: string, ok: boolean, detail?: unknown): void {
  if (ok) { passed++; console.log(`  ok   ${what}`); } else { failed++; console.log(`  FAIL ${what}`, detail ?? ""); }
}

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const pad = (n: number) => String(n).padStart(2, "0");
/** A minute on a click scenario, ending at a local time. */
function row(n: number, at: Date, more: Partial<SavedRun> = {}): SavedRun {
  const began = new Date(at.getTime() - 60_000);
  return { id: `row-${n}`, scenario_name: "a wall", score: 1000 + n, played_at: at.toISOString(), csv_sha256: sha(`file ${n}`),
    challenge_start: `${pad(began.getHours())}:${pad(began.getMinutes())}:${pad(began.getSeconds())}.000`, kills: 100, hit_count: 110, miss_count: 20, verification_tier: "unverified", ...more };
}
const bare = ({ id, scenario_name, score, played_at, csv_sha256 }: SavedRun): SavedRun => ({ id, scenario_name, score, played_at, csv_sha256 });
const day = (n: number) => new Date(2026, 1, 1 + n, 20, 0, 0);
const rows = Array.from({ length: 200 }, (_, i) => row(i, day(i)));
const inFolder = (r: SavedRun, n: number): YearRun => ({ scenario: r.scenario_name, score: r.score, at: Date.parse(r.played_at), secs: 60, shots: 130, hits: 110, kills: 100, sound: true, sha: sha(`file ${n}`).slice(0, SHA_LENGTH) });
const folder = rows.slice(150).map((r, i) => inFolder(r, 150 + i));
const now = new Date(2027, 0, 1, 12).getTime();
const tell = (runs: YearRun[]) => tellYear(runs, 2026, buildYear(runs, 2026, now))!;

console.log("── one of each run ──");
const all = withSaved(folder, rows);
check("a run in both places is counted once", all.length === 200 && all.filter((r) => r.saved).length === 150, all.length);
check("and the folder's copy is the one kept", all.slice(150).every((r) => !r.saved && r.sha !== undefined));
check("a file rewritten since it was uploaded is still the same run", withSaved(folder.map((r) => ({ ...r, sha: "0".repeat(SHA_LENGTH) })), rows).length === 200);
check("so is one read after the clock's time zone changed", withSaved(folder.map((r) => ({ ...r, at: r.at + 3_600_000 })), rows).length === 200);
check("two scenarios that ended in the same second are two runs", withSaved(folder, [row(900, day(199), { scenario_name: "another" })]).length === 51);
check("they come out in order", all.every((r, i) => !i || all[i - 1].at <= r.at));

console.log("── what they add up to ──");
const full = tell(all);
check("the account's times and kills make whole totals", full.timed.all && full.seconds === 200 * 60 && full.kills === 200 * 100 && full.runs === 200 && full.saved === 150, full);
const part = tell(withSaved(folder, rows.map(bare)));
check("without them the totals are only the folder's, and say so", !part.timed.all && part.timed.runs === 50 && part.seconds === 50 * 60 && part.kills === 50 * 100 && part.runs === 200, part);
check("a missing time is unknown, never zero", withSaved([], [bare(rows[0])])[0].secs === null && withSaved([], [bare(rows[0])])[0].kills === undefined);
check("a start an hour out is unknown too", withSaved([], [row(1, day(1), { challenge_start: "18:59:00.000" })])[0].secs === null);
const thrown = tell(withSaved([], [...rows.slice(0, 60), row(60, day(60), { score: 99_999, verification_tier: "rejected" })]));
check("a rejected run was played and is not a best", thrown.runs === 61 && thrown.bests.runs === 59, thrown.bests);

console.log("── the download ──");
/** Answers like the real table: one player's rows, in hash order, a page at a time. */
function server(table: (SavedRun & { player_id: string })[], breakAt = Infinity): { client: RunsClient; calls: () => number } {
  let calls = 0;
  const select = () => {
    let out = [...table], n = Infinity;
    const q: any = {
      eq: (c: string, v: string) => { out = out.filter((r: any) => r[c] === v); return q; },
      lt: (c: string, v: string) => { out = out.filter((r: any) => r[c] < v); return q; },
      gt: (c: string, v: string) => { out = out.filter((r: any) => r[c] > v); return q; },
      order: (c: string) => { out.sort((a: any, b: any) => (a[c] < b[c] ? -1 : 1)); return q; },
      limit: (v: number) => { n = v; return q; },
      then: (ok: any, no: any) => Promise.resolve(++calls >= breakAt ? { data: null, error: { message: "timed out" } } : { data: out.slice(0, n), error: null }).then(ok, no),
    };
    return q;
  };
  return { client: { from: () => ({ select }) }, calls: () => calls };
}
const me = "11111111-1111-4111-8111-111111111111", other = "22222222-2222-4222-8222-222222222222";
const thisYear = new Date(2027, 0, 1);
const many = Array.from({ length: 2300 }, (_, i) => ({ ...row(i, new Date(day(0).getTime() + i * 90_000)), player_id: me }));
const table = [...many, { ...row(9000, new Date(2027, 0, 2)), player_id: me }, { ...row(9001, day(3)), player_id: other }];
const got = await downloadSavedRuns(server(table).client, me, thisYear);
check("every page arrives, and only this player's runs from before this year", got.length === 2300 && new Set(got.map((r) => r.id)).size === 2300, got.length);
check("a page that fails fails the lot", await downloadSavedRuns(server(table, 3).client, me, thisYear).then(() => false, () => true));
check("so does a row that makes no sense", await downloadSavedRuns(server([{ ...many[0], score: NaN }]).client, me, thisYear).then(() => false, () => true));

console.log("── the copy on disk ──");
const dir = mkdtempSync(join(tmpdir(), "apogee-saved-"));
try {
  let player: string | null = me;
  const store = new SavedHistory(dir, () => player);
  check("no copy is no runs", store.runs(folder).length === 0 && !store.covers(me, thisYear));
  const stamp = store.stamp();
  store.save(me, rows, new Date(2027, 0, 1, 9));
  check("a saved copy is read back, here and after a restart", store.runs(folder).length === 200 && new SavedHistory(dir, () => me).runs(folder).length === 200);
  check("and moves the stamp", store.stamp() !== stamp);
  check("a copy made this year covers last year", new SavedHistory(dir, () => me).covers(me, thisYear));
  player = other;
  check("another account never sees it", store.runs(folder).length === 0);
  player = null;
  check("signed out, it counts for the folder it shares runs with", store.runs(folder).length === 200);
  check("and for no other", store.runs(folder.map((r) => ({ ...r, sha: "f".repeat(SHA_LENGTH) }))).length === 0);
  const old = join(dir, `${other}.json`);
  writeFileSync(old, JSON.stringify({ version: 1, playerId: other, savedAt: "2026-11-20T00:00:00Z", runs: rows.map(bare) }));
  const later = new SavedHistory(dir, () => other);
  check("a copy from an older build is used, and fetched again", later.runs(folder).length === 200 && !later.covers(other, thisYear));
  writeFileSync(old, "{");
  check("a broken copy is no copy", new SavedHistory(dir, () => other).runs(folder).length === 0);
  check("only an account id names a file", (() => { try { store.save("../evil", []); return false; } catch { return true; } })());
} finally {
  rmSync(dir, { recursive: true, force: true });
}

console.log(`\nsaved runs: ${passed} checks passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
