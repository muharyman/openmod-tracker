// SPDX-FileCopyrightText: openmod-tracker contributors
//
// SPDX-License-Identifier: MIT

// Reads the data files and gives every page the same names, labels and derived values.
// The files are written by website/build_data.py, which also explains each value.

import { list, sum } from './ui.js';

const load = async (path) => {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path} answered with status ${response.status}`);
  return response.json();
};

export const site = await load('data/site.json');
export const { ecosystem, installMonths } = site;

// Words from the address are looked up in the next lists. Without a prototype, only our own names match.
export const TASKS = {
  __proto__: null,
  'capacity-expansion': { name: 'Capacity expansion', asks: 'Which plants, storage and lines should we build, and when?' },
  'production-cost': { name: 'Production cost', asks: 'How do we run the system hour by hour at the lowest cost?' },
  'power-flow': { name: 'Power flow', asks: 'What flows over each line, and do the voltages hold?' },
  'resource-adequacy': { name: 'Resource adequacy', asks: 'Is there enough supply on the worst days?' },
};

export const FAMILIES = {
  __proto__: null,
  py: { name: 'Python' },
  jl: { name: 'Julia' },
  etc: { name: 'Other languages' },
  gm: { name: 'GAMS and MATLAB' },
  na: { name: 'Not detected' },
};
const FAMILY_OF = { Python: 'py', Julia: 'jl', GAMS: 'gm', MATLAB: 'gm' };

export const LICENCE_GROUPS = {
  __proto__: null,
  permissive: { name: 'Permissive', says: 'Use it in almost any way, also in closed products.' },
  copyleft: { name: 'Copyleft', says: 'If you share a changed version, share its source code too.' },
  other: { name: 'Other terms', says: 'The licence is not a standard one. Read it before you build on the tool.' },
  none: { name: 'No licence found', says: 'Without a licence you have no right to use the code. Ask the authors.' },
};

const LICENCE_NAMES = {
  mit: 'MIT', other: 'Custom licence', 'apache-2.0': 'Apache 2.0', 'bsd-2-clause': 'BSD 2-Clause', 'bsd-3-clause': 'BSD 3-Clause', 'bsd-3-clause-clear': 'BSD 3-Clause Clear',
  'gpl-2.0': 'GPL 2.0', 'gpl-3.0': 'GPL 3.0', 'gpl-3.0+': 'GPL 3.0 or later', 'agpl-3.0': 'AGPL 3.0', 'lgpl-2.1': 'LGPL 2.1', 'lgpl-3.0': 'LGPL 3.0', 'mpl-2.0': 'MPL 2.0', 'eupl-1.2': 'EUPL 1.2', 'epl-2.0': 'EPL 2.0', 'cc0-1.0': 'CC0 1.0', 'cc-by-4.0': 'CC BY 4.0',
};
export const licenceName = (t) => (t.licence ? LICENCE_NAMES[t.licence] ?? t.licence.toUpperCase() : 'No licence found');

export const WORK = ['commits', 'pulls', 'issues', 'comments', 'reviews'];
const work = (period) => sum(WORK.map((k) => period[k]));

/** The address of a web page, or null. People write some of these themselves, so none may be anything else, such as a script. */
const web = (address) => { try { return /^https?:$/.test(new URL(address).protocol) ? address : null; } catch { return null; } };

/** Tools by number of stars, most first. */
export const TOOLS = site.tools.map((t) => {
  const lights = Array.from({ length: 26 }, (_, i) => t.weeks[2 * i] + t.weeks[2 * i + 1]);
  const year = work(t.year);
  const before = work(t.before);
  return {
    ...t,
    repo: web(t.repo),
    docs: web(t.docs),
    home: web(t.home),
    packages: Object.fromEntries(Object.entries(t.packages).filter(([, address]) => web(address))),
    family: t.language ? FAMILY_OF[t.language] ?? 'etc' : 'na',
    lights, // Work per two weeks, oldest first. One window each.
    lit: lights.filter(Boolean).length,
    work: year,
    workBefore: before,
    activity: sum(t.weeks.slice(26)), // The last 26 weeks, as in the original ranking.
    growing: year >= 200 && year >= 2 * before,
    search: `${t.name} ${t.owner} ${t.language ?? ''} ${t.tasks.map((k) => TASKS[k]?.name).join(' ')}`.toLowerCase(),
  };
});
export const BY = Object.setPrototypeOf(Object.fromEntries(TOOLS.map((t) => [t.slug, t])), null);

/** Say what a tool is, also when its repository has no description. */
export const about = (t) => t.about ?? `${t.language ? `A tool written in ${t.language}` : 'A tool'} by ${t.owner}, public since ${t.created.slice(0, 4)}${t.tasks.length ? ` and used for ${list(t.tasks.map((k) => TASKS[k].name.toLowerCase()))}` : ''}. Its repository has no description.`;

/** Tools that match what someone typed, names that start with it first. */
export const findTools = (text, limit = 8) => {
  const q = text.trim().toLowerCase();
  if (!q) return [];
  const rank = (t) => { const n = t.name.toLowerCase(); return n === q ? 0 : n.startsWith(q) ? 1 : n.includes(q) ? 2 : 3; };
  return TOOLS.filter((t) => t.search.includes(q)).sort((a, b) => rank(a) - rank(b)).slice(0, limit);
};

const parts = {};
/** The long history of one tool: work per month, people, security checks, related tools. */
export const details = async (t) => {
  parts[t.part] ??= load(`data/details-${t.part}.json`).catch((error) => { delete parts[t.part]; throw error; });
  return (await parts[t.part])[t.slug];
};

let map;
/** Outlines of the continents, and the name and position of each country. */
export const world = () => (map ??= load('assets/world.json'));
