import { canStartTrial, preparationReady, savedCheckpoints, trialSteps } from "./engine.ts";
import type { ExpeditionDefinition, ExpeditionState, JourneyView } from "./types.ts";

export const journeys = [
  { title: "Checkpoints save", description: "Clear the targets one at a time. Whatever you clear stays cleared.", rules: "Miss a target? Just go again. Your checkpoints stay if you stop, switch planets or restart the app." },
  { title: "Warm-up first", description: "One short warm-up opens a three-round trial.", rules: "Any one warm-up (Score attack, Steady set or Mixed circuit) opens the trial. Hit all three targets in order. A miss ends the attempt, but the warm-up stays done." },
  { title: "One retry if you want it", description: "Go straight into the trial, or do a warm-up first and every attempt here gets one retry.", rules: "One warm-up here gives every attempt one retry. A second miss ends the attempt. Clear it without the retry and there’s a separate trophy." },
  { title: "No retries", description: "Every trial’s open from the start. Go in any order.", rules: "Hit every target in order with no misses. Planets you clear stay cleared." },
];

export function journeyView(state: ExpeditionState | null, def: ExpeditionDefinition, band = state?.band ?? 0, id = state?.selected ?? def.destinations[0].id): JourneyView {
  const destinations = Object.fromEntries([...def.destinations.map(d => d.id), "final"].map(destination => [destination, {
    ready: state ? canStartTrial(state, def, destination, band) : destination !== "final" && band !== 1,
    preparationReady: state ? preparationReady(state, def, destination, band) : false,
    checkpoints: state ? savedCheckpoints(state, destination, band, destination === "final" ? undefined : trialSteps(def, destination, band)).length : 0,
  }]));
  const cleared = def.destinations.filter(d => state?.rewards[`${d.id}:${band}:clear`]).length;
  const active = state?.trials.find(t => t.status === "active" && t.band === band);
  const next = active?.destination ?? def.destinations.find(d => !state?.rewards[`${d.id}:${band}:clear`])?.id ?? "final";
  return { ...journeys[band], ...destinations[id], cleared, next, destinations };
}
