/**
 * What the coach's screens show in the shared preview: a made-up player, read by the real
 * engine, so nobody's own runs are in a page that gets passed around. The same player
 * every time, so the preview only changes when the app does.
 */

import { AimService } from "../src/app/aimService.ts";
import { buildReport, DAY, noteRun, type CoachRun, type CoachScenario } from "../src/core/aim/coach.ts";
import { buildSession } from "../src/core/aim/plan.ts";
import { readFlicks, type FlickInput, type Sample } from "../src/core/aim/flicks.ts";
import { buildYear, tellYear, type YearRun } from "../src/core/aim/year.ts";
import type { Mechanics } from "../src/core/aim/mechanics.ts";
import { isSkill, SKILLS, THEORY, type Skill } from "../src/core/aim/theory.ts";
import { loadSeason } from "../src/core/season/season.ts";

/** Ranks cleared on the ladder by this player, skill by skill. */
const LEVEL: Record<Skill, number> = {
  "Static Clicking": 5, "Dynamic Clicking": 7, "Precise Tracking": 9,
  "Reactive Tracking": 7, "Speed Switching": 8, "Evasive Switching": 6,
};

/** Thirty flicks by a hand that tends to go past, for the flick test's example. */
function sampleFlicks(rnd: () => number): FlickInput[] {
  return Array.from({ length: 30 }, (_, i) => {
    const way = i % 2 ? 1 : -1, D = 180 + rnd() * 380, bend = (rnd() - 0.5) * 50, land = 1.035 + (rnd() - 0.45) * 0.13, path: Sample[] = [];
    let t = 1000;
    const move = (a: number, b: number, from: number, to: number, ms: number) => {
      for (let k = 0; k <= ms; k += 4) { const u = k / ms, s = 10 * u ** 3 - 15 * u ** 4 + 6 * u ** 5; path.push([t + k, way * D * (a + (b - a) * s), from + (to - from) * s + Math.sin(u * Math.PI) * (a === 0 && b > 0 ? bend : 0)]); }
      t += ms + 4;
    };
    const off = (rnd() - 0.5) * 30;
    move(0, 0, 0, 0, 150); move(0, land, 0, off, 190 + rnd() * 60); move(land, 1 + (rnd() - 0.5) * 0.02, off, 0, 100); move(1, 1, 0, 0, 40);
    return { from: [0, 0], to: [way * D, 0], r: 17, misses: rnd() < 0.08 ? 1 : 0, path };
  });
}

export function aimView() {
  const season = loadSeason();
  const now = new Date(2027, 0, 1, 19, 0).getTime();
  const scenarios: CoachScenario[] = season.scenarios.filter((s) => isSkill(s.category)).map((s) => ({
    scenario: s.scenario, label: s.label ?? s.scenario, category: s.category as Skill, family: s.family ?? s.scenario,
    window: s.window ?? 0, focus: null, rankMaxes: s.rankMaxes,
  }));
  let seed = 20261;
  const rnd = () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const wobble = () => rnd() + rnd() + rnd() - 1.5;
  const runs: (YearRun & CoachRun)[] = [];
  for (let d = 340; d >= 1; d--) {
    // A break in the summer, and keener towards the end, the way a year goes.
    if (rnd() < (d > 80 ? (d > 150 && d < 185 ? 1 : 0.5) : 0.3)) continue;
    let t = now - d * DAY;
    const length = 14 + Math.floor(rnd() * 26);
    const turn = Math.floor(rnd() * 6), mood = 1 + wobble() * 0.045;
    for (let i = 0; i < length; i++) {
      const skill = SKILLS[(turn + Math.floor(i / 3)) % 6];
      const level = LEVEL[skill] - Math.min(2, d / 40) - Math.max(0, d - 80) / 130;
      const band = Math.min(3, Math.floor(Math.max(0, level) / 4));
      const pool = scenarios.filter((s) => s.category === skill && s.window === band);
      const s = pool[(d + Math.floor(i / 3)) % Math.min(4, pool.length)];
      const day = wobble();
      const cold = i < 4 ? 0.95 + i * 0.012 : 1;
      const rank = Math.min(s.rankMaxes.length - 1, Math.max(0, Math.floor(level - band * 4) - 1));
      const tracking = THEORY[skill].kind === "tracking";
      const pace = 2.1 + Math.min(d, 80) / -400 + day * 0.12;
      const mech: Mechanics = {
        acc: tracking ? 0.52 + day * 0.03 : skill === "Static Clicking" ? 0.872 - (pace - 2.1) * 0.16 + wobble() * 0.02 : 0.925 + wobble() * 0.012,
        pace: tracking ? null : pace, stall: tracking ? null : Math.max(0, 0.05 - day * 0.02), fade: tracking ? null : -0.05 + wobble() * 0.04,
        rough: tracking ? null : 0.5, ttk: skill.endsWith("Switching") ? 0.3 - day * 0.02 : null, cm: 32, fov: 103, pauses: 0,
      };
      // What the recap adds up, in the amounts a minute of each kind comes to.
      const switching = skill.endsWith("Switching"), shots = tracking || switching ? 5900 : 130, hits = Math.round(shots * (tracking ? 0.52 : switching ? 0.45 : 0.9));
      runs.push({ secs: 60, shots, hits, kills: tracking ? 0 : switching ? Math.round(hits / 24) : hits, scenario: s.scenario, score: Math.round(s.rankMaxes[rank] * (1 + day * 0.045) * cold * mood), at: (t += 80_000), mech });
    }
  }
  const report = buildReport({ runs, scenarios, windowSize: season.windowSize ?? 4, reflections: [], now,
    sessions: [1040, 1010, 985].map((said, i) => ({ at: now - (i + 6) * DAY, skill: "Precise Tracking" as const, call: { said, got: 1000 } })) });
  const last = runs[runs.length - 1];
  const last26 = buildYear(runs, 2026, now), story = tellYear(runs, 2026, last26);
  const words = new AimService({ statsDir: () => null, broadcast: () => {}, launch: async () => ({ ok: false }),
    store: { load: () => { throw new Error("the preview keeps nothing"); }, save: () => {} } });
  return {
    theory: words.theory(),
    flicks: readFlicks(sampleFlicks(rnd)),
    view: {
      connected: true, windows: season.windows ?? [], report, minutes: 30, skill: null,
      session: buildSession({ report, runs, scenarios, minutes: 30, now }), result: null, results: [], flicks: null,
      orbit: { now: buildYear(runs, 2027, now), last: last26 }, story: story && { ...story, fresh: true },
      lastRun: noteRun(last, runs, scenarios.find((s) => s.scenario === last.scenario)),
    },
  };
}
