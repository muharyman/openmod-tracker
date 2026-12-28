// SPDX-FileCopyrightText: openmod-tracker contributors
//
// SPDX-License-Identifier: MIT

// What we measure, and how the ranking turns it into one score.

import { many, num, sum } from './ui.js';
import { TOOLS } from './data.js';

/**
 * The measures. `value` is null when we do not know it.
 * `log` marks measures where a few tools have far more than the rest, so charts need a logarithmic scale.
 */
export const MEASURES = {
  activity: { name: 'Recent work', says: 'What people did on the repository in the last 26 weeks', value: (t) => (t.tracked ? t.activity : null), text: (v) => many(v, 'action'), log: true, colour: 'var(--m-1)' },
  stars: { name: 'Stars', says: 'Stars on GitHub or GitLab', value: (t) => t.stars, text: (v) => many(v, 'star'), log: true, colour: 'var(--m-2)' },
  contributors: { name: 'Contributors', says: 'People who have written a commit', value: (t) => t.contributors, text: (v) => many(v, 'contributor'), log: true, colour: 'var(--m-3)' },
  downloads: { name: 'Installs', says: 'Package installs in the last month', value: (t) => t.downloads, text: (v) => many(v, 'install'), log: true, colour: 'var(--m-4)' },
  security: { name: 'Security', says: 'Score of the OpenSSF Scorecard, from 0 to 10', value: (t) => t.security, text: (v) => `${v.toFixed(1)} of 10`, colour: 'var(--m-5)' },
  shared: { name: 'Spread of work', says: 'How evenly the commits are spread over people (DDS)', value: (t) => t.shared, text: (v) => `${Math.round(v * 100)} of 100`, colour: 'var(--m-6)', extra: true },
  maintainers: { name: 'Maintainers', says: 'People who recently looked after the tool', value: (t) => t.maintainers, text: (v) => many(v, 'maintainer'), log: true, colour: 'var(--m-7)', extra: true },
  dependents: { name: 'Dependents', says: 'Other repositories that depend on the tool', value: (t) => t.dependents, text: (v) => many(v, 'dependent'), log: true, colour: 'var(--m-8)', extra: true },
  forks: { name: 'Forks', says: 'Copies that people made to change the code', value: (t) => t.forks, text: (v) => many(v, 'fork'), log: true, colour: 'var(--m-9)', extra: true },
};
export const KEYS = Object.keys(MEASURES);
export const written = (key, t) => { const v = MEASURES[key].value(t); return v == null ? 'No data' : MEASURES[key].text(v); };

/** Weights from 0 to 5, in the order of KEYS. */
export const PRESETS = {
  __proto__: null, // Words from the address are looked up here, so only our own names may match.
  balanced: { name: 'Balanced', says: 'A bit of everything, with most weight on recent work.', weights: [5, 3, 3, 2, 3, 0, 0, 0, 0] },
  safe: { name: 'Dependable', says: 'Secure, maintained, and not in the hands of one person.', weights: [3, 0, 3, 0, 5, 5, 4, 0, 0] },
  used: { name: 'Widely used', says: 'Many installs, dependents and forks.', weights: [0, 3, 0, 5, 0, 0, 0, 5, 3] },
  busy: { name: 'Most active', says: 'Where most of the work happens at the moment.', weights: [5, 0, 1, 0, 0, 0, 3, 0, 0] },
  equal: { name: 'Equal weights', says: 'The ranking of the previous version of this site: eight measures, all with the same weight.', weights: [0, 3, 3, 3, 3, 3, 3, 3, 3] },
};
export const WORDS = ['Off', 'Very low', 'Low', 'Medium', 'High', 'Very high'];

/**
 * Rank the tools on one measure, from 0 to 100. Tools with the same value share the average rank.
 * A tool without data gets 0, just like a tool without any recent work.
 */
const points = Object.fromEntries(KEYS.map((key) => {
  const value = (t) => { const v = MEASURES[key].value(t); return key === 'activity' && v === 0 ? null : v; };
  const sorted = TOOLS.map(value).filter((v) => v != null).sort((a, b) => a - b);
  const rank = (v) => (sorted.indexOf(v) + sorted.lastIndexOf(v)) / 2 + 1;
  const best = rank(sorted.at(-1));
  return [key, Object.fromEntries(TOOLS.map((t) => { const v = value(t); return [t.slug, v == null ? 0 : (rank(v) / best) * 100]; }))];
}));
export const pointsOf = (key, t) => points[key][t.slug];

/** The part each measure adds to the score of a tool. The parts add up to the score. */
export const parts = (t, weights) => { const all = sum(weights) || 1; return KEYS.map((key, i) => (pointsOf(key, t) * weights[i]) / all); };

/** All tools with their score and place, best first. */
export const rank = (weights, tools = TOOLS) => tools
  .map((t) => { const p = parts(t, weights); return { t, parts: p, score: sum(p) }; })
  .sort((a, b) => b.score - a.score || b.t.stars - a.t.stars)
  .map((row, i) => ({ ...row, place: i + 1 }));

/** Share of tools that this tool equals or beats, or null without data. */
export const beats = (key, t) => {
  const v = MEASURES[key].value(t);
  if (v == null) return null;
  const known = TOOLS.map(MEASURES[key].value).filter((x) => x != null);
  return known.filter((x) => x < v).length / (known.length - 1 || 1);
};
export const known = (key) => num(TOOLS.filter((t) => MEASURES[key].value(t) != null).length);
