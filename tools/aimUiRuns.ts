/**
 * Plays KovaaK's for tools/aimUi.cjs: writes a player's stats folder, then one more run
 * for each line it is sent, `scenario<TAB>skill`.
 *
 *   npx tsx tools/aimUiRuns.ts <folder>
 */
import { createInterface } from "node:readline";

import { appendRun, writeStatsFolder } from "./fixtures/syntheticStats.ts";

const dir = process.argv[2];
// Ends yesterday, so the session under test starts cold.
writeStatsFolder(dir, { runs: 900, seed: 5, end: new Date(Date.now() - 20 * 3_600_000), seasonDays: 30, seasonShare: 0.9, skillStart: 0.2, skillEnd: 0.36, runsPerDay: 32, playRate: 0.9, librarySize: 8, clean: true });
// And some of last year, so there is a year to look back on whatever today's date is.
writeStatsFolder(dir, { runs: 260, seed: 6, end: new Date(new Date().getFullYear() - 1, 9, 20, 21), seasonDays: 30, seasonShare: 0.9, skillStart: 0.12, skillEnd: 0.2, runsPerDay: 18, playRate: 0.6, librarySize: 4 });
console.log("ready");
let seed = 100;
createInterface({ input: process.stdin }).on("line", (line) => {
  const [scenario, skill] = line.split("\t");
  const run = appendRun(dir, { scenario, skill: Number(skill), seed: seed++, at: new Date() });
  console.log(`ran\t${run.scenario}\t${run.score}`);
});
