/**
 * What the coach's screens show in the shared preview: a made-up player, read by the real
 * engine, so nobody's own runs are in a page that gets passed around. The same player
 * every time, so the preview only changes when the app does.
 */

import { AimService } from "../src/app/aimService.ts";
import { buildReport, DAY, noteRun, type CoachRun, type CoachScenario } from "../src/core/aim/coach.ts";
import { buildSession } from "../src/core/aim/plan.ts";
import type { Mechanics } from "../src/core/aim/mechanics.ts";
import { isSkill, SKILLS, THEORY, type Skill } from "../src/core/aim/theory.ts";
import { loadSeason } from "../src/core/season/season.ts";

/** Ranks cleared on the ladder by this player, skill by skill. */
const LEVEL: Record<Skill, number> = {
  "Static Clicking": 5, "Dynamic Clicking": 7, "Precise Tracking": 9,
  "Reactive Tracking": 7, "Speed Switching": 8, "Evasive Switching": 6,
};

export function aimView() {
  const season = loadSeason();
  const now = new Date(2026, 11, 30, 19, 0).getTime();
  const scenarios: CoachScenario[] = season.scenarios.filter((s) => isSkill(s.category)).map((s) => ({
    scenario: s.scenario, label: s.label ?? s.scenario, category: s.category as Skill, family: s.family ?? s.scenario,
    window: s.window ?? 0, focus: null, rankMaxes: s.rankMaxes,
  }));
  let seed = 20261;
  const rnd = () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const wobble = () => rnd() + rnd() + rnd() - 1.5;
  const runs: CoachRun[] = [];
  for (let d = 80; d >= 1; d--) {
    if (rnd() < 0.3) continue;
    let t = now - d * DAY;
    const length = 14 + Math.floor(rnd() * 26);
    const turn = Math.floor(rnd() * 6);
    for (let i = 0; i < length; i++) {
      const skill = SKILLS[(turn + Math.floor(i / 3)) % 6];
      const level = LEVEL[skill] - d / 40;
      const band = Math.min(3, Math.floor(level / 4));
      const pool = scenarios.filter((s) => s.category === skill && s.window === band);
      const s = pool[(d + Math.floor(i / 3)) % Math.min(4, pool.length)];
      const day = wobble();
      const cold = i < 4 ? 0.95 + i * 0.012 : 1;
      const rank = Math.min(s.rankMaxes.length - 1, Math.max(0, Math.floor(level - band * 4) - 1));
      const tracking = THEORY[skill].kind === "tracking";
      const pace = 2.1 + d / -400 + day * 0.12;
      const mech: Mechanics = {
        acc: tracking ? 0.52 + day * 0.03 : skill === "Static Clicking" ? 0.872 - (pace - 2.1) * 0.16 + wobble() * 0.02 : 0.925 + wobble() * 0.012,
        pace: tracking ? null : pace, stall: tracking ? null : Math.max(0, 0.05 - day * 0.02), fade: tracking ? null : -0.05 + wobble() * 0.04,
        rough: tracking ? null : 0.5, ttk: skill.endsWith("Switching") ? 0.3 - day * 0.02 : null, cm: 32, fov: 103, pauses: 0,
      };
      runs.push({ scenario: s.scenario, score: Math.round(s.rankMaxes[rank] * (1 + day * 0.045) * cold), at: (t += 80_000), mech });
    }
  }
  const report = buildReport({ runs, scenarios, windowSize: season.windowSize ?? 4, reflections: [], now,
    sessions: [1040, 1010, 985].map((said, i) => ({ at: now - (i + 6) * DAY, skill: "Precise Tracking" as const, call: { said, got: 1000 } })) });
  const last = runs[runs.length - 1];
  const words = new AimService({ statsDir: () => null, broadcast: () => {}, launch: async () => ({ ok: false }),
    store: { load: () => { throw new Error("the preview keeps nothing"); }, save: () => {} } });
  return {
    theory: words.theory(),
    view: {
      connected: true, windows: season.windows ?? [], report, minutes: 30, skill: null,
      session: buildSession({ report, runs, scenarios, minutes: 30, now }), result: null, results: [],
      lastRun: noteRun(last, runs, scenarios.find((s) => s.scenario === last.scenario)),
    },
  };
}
