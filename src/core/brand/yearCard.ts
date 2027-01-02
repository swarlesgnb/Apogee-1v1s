/**
 * A year of aiming as one picture, for the share card.
 *
 * The same orbit the app draws (aim/year.ts): a point for every day played, set out from
 * the circle by how far above the player's own usual they aimed that day, and the farthest
 * one named. Same contract as the other cards: a pure function of its input, drawn with the
 * result card's own pieces.
 */

import { orbitPoint, type Year, type YearStory } from "../aim/year.ts";
import type { BrandPalette } from "./palette.ts";
import { dateLine, defs, lockup, registration, SHARE_CARD_SIZES, starfield, starInk, text, type ShareCardOptions } from "./shareCard.ts";

export interface YearCardInput {
  kind: "year";
  /** Empty when signed out: a picture that says "You" is about whoever is looking at it. */
  player: string;
  picture: Year;
  story: YearStory;
  playedAt: string | null;
}

/** The app's own four-point star, for the best day and nothing else. */
export const starPath = (x: number, y: number, r: number) => {
  const k = r * 0.24, f = (n: number) => n.toFixed(1);
  return `M${f(x)} ${f(y - r)}L${f(x + k)} ${f(y - k)}L${f(x + r)} ${f(y)}L${f(x + k)} ${f(y + k)}L${f(x)} ${f(y + r)}L${f(x - k)} ${f(y + k)}L${f(x - r)} ${f(y)}L${f(x - k)} ${f(y - k)}Z`;
};

function picture(p: BrandPalette, year: Year, x: number, y: number, size: number): string {
  const c = size / 2, R = size * 0.34, reach = size * 0.13, scale = size / 560;
  const top = Math.max(1, ...year.days.map((d) => d.runs));
  const out = [`<circle cx="${c}" cy="${c}" r="${R}" fill="none" stroke="${p.line}" stroke-opacity="${p.lineOpacity * 2.4}" stroke-width="${1.2 * scale}"/>`];
  for (let m = 0; m < 12; m++) {
    const a = -Math.PI / 2 + (m / 12) * Math.PI * 2, r = R - reach * 0.95;
    out.push(text("JFMAMJJASOND"[m], c + Math.cos(a + Math.PI / 12) * r, c + Math.sin(a + Math.PI / 12) * r + 4 * scale, { size: 12 * scale, fill: p.inkDim, family: "mono", anchor: "middle" }));
  }
  for (const d of year.days) {
    if (d.n === year.apogee?.n) continue;
    const [px, py] = orbitPoint(d, year.length, c, R, reach);
    out.push(`<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${((1.8 + 3.4 * Math.sqrt(d.runs / top)) * scale).toFixed(1)}" fill="${p.brand}" opacity="${d.form === null ? 0.45 : 0.9}"/>`);
  }
  if (year.apogee) {
    const [px, py] = orbitPoint(year.apogee, year.length, c, R, reach);
    out.push(`<line x1="${c}" y1="${c}" x2="${px.toFixed(1)}" y2="${py.toFixed(1)}" stroke="${p.ink}" stroke-opacity=".35" stroke-width="${scale}" stroke-dasharray="${2 * scale} ${5 * scale}"/>`);
    out.push(`<path d="${starPath(px, py, 15 * scale)}" fill="${p.ink}"/>`);
  }
  return `<g transform="translate(${x} ${y})">${out.join("")}</g>`;
}

const count = (n: number) => n.toLocaleString("en-US");

function facts(s: YearStory): [string, string][] {
  const out: [string, string][] = [[count(s.runs), "runs"]];
  // Hours only when they are the whole year's. A card goes to people who cannot ask what is missing.
  if (s.timed.all && s.seconds >= 3600) out.push([count(Math.round(s.seconds / 3600)), s.seconds < 5400 ? "hour" : "hours"]);
  out.push([count(s.days), s.days === 1 ? "day" : "days"]);
  if (out.length < 3 && s.streak >= 3) out.push([count(s.streak), "days in a row"]);
  return out;
}

export function yearHeadline(input: YearCardInput): string {
  return `${input.picture.year} in orbit`;
}

export function yearCardSvg(input: YearCardInput, o: ShareCardOptions): string {
  const p = o.palette, { width: w, height: h } = SHARE_CARD_SIZES[o.layout], s = input.story;
  const tall = o.layout === "portrait";
  const out = [defs(p, w, h, o.fontCss, w, 0)];
  const best = input.picture.apogee;
  const bestLine = best ? `+${(best.form! * 100).toFixed(1)}% on my usual, ${dateLine(best.day).replace(/ \d{4}$/, "")}` : "";
  const climb = s.climbs[0], climbLine = climb ? `${climb.label}, up ${(climb.gain * 100).toFixed(0)}%` : "";
  if (tall) {
    const C = w / 2;
    out.push(starfield(`year-${input.picture.year}-tall`, w, h, 90, starInk(p), [[60, 60, w - 120, h - 120]]), registration(w, h, 48, 34, p.ink, 0.35));
    out.push(lockup(p, 90, 160, 54), text(String(input.picture.year), w - 90, 160, { size: 54, fill: p.brand, weight: 600, anchor: "end" }));
    out.push(picture(p, input.picture, 70, 250, 940));
    if (input.player) out.push(text(input.player, C, 1290, { size: 64, fill: p.ink, weight: 600, anchor: "middle", tracking: -0.02, fit: 900 }));
    facts(s).forEach(([n, label], i, l) => {
      const x = C + (i - (l.length - 1) / 2) * 290;
      out.push(text(n, x, 1425, { size: 76, fill: p.brand, weight: 600, anchor: "middle", fit: 270 }), text(label, x, 1470, { size: 28, fill: p.inkMid, anchor: "middle", fit: 270 }));
    });
    if (best) out.push(text("My apogee", C, 1590, { size: 28, fill: p.inkDim, anchor: "middle" }), text(bestLine, C, 1640, { size: 42, fill: p.ink, anchor: "middle", fit: 900 }));
    if (climbLine) out.push(text("Biggest climb", C, 1735, { size: 28, fill: p.inkDim, anchor: "middle" }), text(climbLine, C, 1785, { size: 38, fill: p.ink, anchor: "middle", fit: 900, fitMin: 26 }));
  } else {
    const L = 72;
    out.push(starfield(`year-${input.picture.year}`, w, h, 70, starInk(p), [[40, 40, w - 80, h - 80]]), registration(w, h, 28, 22, p.ink, 0.35));
    out.push(lockup(p, L, 104, 34));
    out.push(picture(p, input.picture, 600, 38, 600));
    out.push(text(String(input.picture.year), L - 5, 262, { size: 142, fill: p.brand, weight: 600, tracking: -0.04 }));
    if (input.player) out.push(text(input.player, L, 312, { size: 30, fill: p.ink, weight: 500, fit: 520 }));
    facts(s).forEach(([n, label], i) => out.push(text(n, L + i * 176, 410, { size: 44, fill: p.ink, weight: 600, fit: 165 }), text(label, L + i * 176, 438, { size: 16, fill: p.inkMid, fit: 165 })));
    if (best) out.push(text("My apogee", L, 502, { size: 16, fill: p.inkDim }), text(bestLine, L, 530, { size: 23, fill: p.ink, fit: 520 }));
    if (climbLine) out.push(text("Biggest climb", L, 580, { size: 16, fill: p.inkDim }), text(climbLine, L, 608, { size: 23, fill: p.ink, fit: 520, fitMin: 16 }));
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${out.join("")}</svg>`;
}
