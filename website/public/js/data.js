// SPDX-FileCopyrightText: openmod-tracker contributors
//
// SPDX-License-Identifier: MIT

// The data and what it means: the tools, the measures, the ranking, the security checks, and the answers that follow from the numbers.
// The files are written by website/build_data.py, which also explains each value.

import { day, esc, list, many, month, num, percent, round, sum, versus } from './ui.js';
import { read, WORK } from './history.js';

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

export { WORK };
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

const files = {};
/** The long history of one tool: everything that happened on its repository, its users, security checks, related tools. */
export const details = (t) => (files[t.slug] ??= load(`data/tool-${t.slug}.json`)
  .then((d) => ({ ...d, history: d.history && read(d.history) }))
  .catch((error) => { delete files[t.slug]; throw error; }));

let map;
/** Outlines of the continents, and the name and position of each country. */
export const world = () => (map ??= load('assets/world.json'));

// ================================================================== The measures and the ranking

// What we measure, and how the ranking turns it into one score.

/**
 * The measures. `value` is null when we do not know it.
 * `log` marks measures where a few tools have far more than the rest, so charts need a logarithmic scale.
 */
export const MEASURES = {
  activity: { name: 'Recent work', says: 'What people did on the repository in the last 26 weeks', value: (t) => (t.tracked ? t.activity : null), text: (v) => many(v, 'action'), log: true, colour: 'var(--s-1)' },
  stars: { name: 'Stars', says: 'Stars on GitHub or GitLab', value: (t) => t.stars, text: (v) => many(v, 'star'), log: true, colour: 'var(--s-2)' },
  contributors: { name: 'Contributors', says: 'People who have written a commit', value: (t) => t.contributors, text: (v) => many(v, 'contributor'), log: true, colour: 'var(--s-3)' },
  downloads: { name: 'Installs', says: 'Package installs in the last month', value: (t) => t.downloads, text: (v) => many(v, 'install'), log: true, colour: 'var(--s-4)' },
  security: { name: 'Security', says: 'Score of the OpenSSF Scorecard, from 0 to 10', value: (t) => t.security, text: (v) => `${v.toFixed(1)} of 10`, colour: 'var(--s-5)' },
  shared: { name: 'Shared work', says: 'How evenly the commits are spread over people (DDS)', value: (t) => t.shared, text: (v) => `${Math.round(v * 100)} of 100`, colour: 'var(--s-6)', extra: true },
  maintainers: { name: 'Maintainers', says: 'People who recently looked after the tool', value: (t) => t.maintainers, text: (v) => many(v, 'maintainer'), log: true, colour: 'var(--s-7)', extra: true },
  dependents: { name: 'Dependents', says: 'Other repositories that depend on the tool', value: (t) => t.dependents, text: (v) => many(v, 'dependent'), log: true, colour: 'var(--s-8)', extra: true },
  forks: { name: 'Forks', says: 'Copies that people made to change the code', value: (t) => t.forks, text: (v) => many(v, 'fork'), log: true, colour: 'var(--s-9)', extra: true },
};
export const KEYS = Object.keys(MEASURES);

/** More numbers about a tool. They are facts for the charts and tables, and the ranking does not use them. */
export const FACTS = {
  carriers: { name: 'Bus factor', says: 'The fewest people who together wrote half of the commits of the past year', value: (t) => (t.tracked && t.year.commits ? t.carriers : null), text: (v) => `Bus factor ${v}`, whole: true },
  commits: { name: 'Commits', says: 'Commits in the past year', value: (t) => (t.tracked ? t.year.commits : null), text: (v) => many(v, 'commit'), log: true },
  people: { name: 'Active people', says: 'People who worked on the repository in the past year', value: (t) => (t.tracked ? t.people : null), text: (v) => many(v, 'active person', 'active people'), log: true },
  organisations: { name: 'Organisations', says: 'Employers that the people around the tool name on their profile', value: (t) => t.organisations, text: (v) => many(v, 'organisation'), log: true },
  countries: { name: 'Countries', says: 'Countries that the people around the tool name on their profile', value: (t) => t.countries, text: (v) => many(v, 'country', 'countries'), log: true },
};
/** Every number about a tool, whether it counts for the score or not. */
export const ALL = { ...MEASURES, ...FACTS };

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
const parts = (t, weights) => { const all = sum(weights) || 1; return KEYS.map((key, i) => (pointsOf(key, t) * weights[i]) / all); };

/** All tools with their score and place, best first. */
export const rank = (weights, tools = TOOLS) => tools
  .map((t) => { const p = parts(t, weights); return { t, parts: p, score: sum(p) }; })
  .sort((a, b) => b.score - a.score || b.t.stars - a.t.stars)
  .map((row, i) => ({ ...row, place: i + 1 }));

/** Share of tools that this tool beats, or null without data. */
export const beats = (key, t) => {
  const v = ALL[key].value(t);
  if (v == null) return null;
  const known = TOOLS.map(ALL[key].value).filter((x) => x != null);
  return known.filter((x) => x < v).length / (known.length - 1 || 1);
};
/** The place of a tool among all tools with this number, as { place, of }, or null without data. */
export const placeOf = (key, t, tools = TOOLS) => {
  const v = ALL[key].value(t);
  if (v == null) return null;
  const known = tools.map(ALL[key].value).filter((x) => x != null);
  return { place: known.filter((x) => x > v).length + 1, of: known.length };
};

// ================================================================== The security checks

// The security checks of the OpenSSF Scorecard in plain words. `risk` is the level that OpenSSF gives each check:
// the higher it is, the more the check counts in the score.
// Source: https://github.com/ossf/scorecard/blob/main/docs/checks.md

export const CHECKS = {
  'Dangerous-Workflow': { name: 'Automatic workflows have no known traps', short: 'Safe workflows', risk: 'Critical' },
  'Branch-Protection': { name: 'The main branch is protected', short: 'Protected branch', risk: 'High' },
  'Code-Review': { name: 'Somebody else reads each change', short: 'Changes reviewed', risk: 'High' },
  Maintained: { name: 'People worked on it in the last 90 days', short: 'Recent work', risk: 'High' },
  Vulnerabilities: { name: 'No known vulnerability is open', short: 'No open vulnerability', risk: 'High' },
  'Dependency-Update-Tool': { name: 'A bot proposes updates of what it builds on', short: 'Update bot', risk: 'High' },
  'Token-Permissions': { name: 'Workflows get no more rights than they need', short: 'Few workflow rights', risk: 'High' },
  'Binary-Artifacts': { name: 'No compiled files among the code', short: 'No compiled files', risk: 'High' },
  'Signed-Releases': { name: 'Releases are signed', short: 'Signed releases', risk: 'High' },
  'Security-Policy': { name: 'It says how to report a security problem', short: 'Security policy', risk: 'Medium' },
  SAST: { name: 'A scanner searches the code for mistakes', short: 'Code scanner', risk: 'Medium' },
  'Pinned-Dependencies': { name: 'Builds use exact versions', short: 'Exact versions', risk: 'Medium' },
  Packaging: { name: 'It is published as a package', short: 'Published package', risk: 'Medium' },
  Fuzzing: { name: 'It is tested with random input', short: 'Random input tests', risk: 'Medium' },
  'CI-Tests': { name: 'Tests run before changes are merged', short: 'Tests before merging', risk: 'Low' },
  Contributors: { name: 'People from several organisations take part', short: 'Several organisations', risk: 'Low' },
  License: { name: 'It has a licence', short: 'Licence', risk: 'Low' },
  'CII-Best-Practices': { name: 'It earned the OpenSSF best practices badge', short: 'Best practices badge', risk: 'Low' },
};

/** How much a check counts in the score, in words. */
export const WEIGHTS = { Critical: 'Counts most', High: 'Counts a lot', Medium: 'Counts some', Low: 'Counts a little' };

export const checkUrl = (check) => `https://github.com/ossf/scorecard/blob/main/docs/checks.md#${check.toLowerCase()}`;

// ================================================================== The answers

// The six things people want to know about a tool, each with a verdict that follows from its numbers.
// The profile and the comparison share them, so they never disagree.

const LINES = { PyPI: (name) => `pip install ${name}`, conda: (name) => `conda install -c conda-forge ${name}`, JuliaHub: (name) => `using Pkg; Pkg.add("${name}")` };
const otherIndex = (url) => ({ 'crates.io': 'crates.io', 'pkg.go.dev': 'Go packages' })[new URL(url).host] ?? 'Maven Central';

/** The package indexes that have a tool. There is a command only if somebody checked that the package belongs to the tool. */
export const commands = ({ packages, install }) => Object.entries(packages).map(([index, url]) => (
  { name: index === 'conda' ? 'conda-forge' : index === 'Other' ? otherIndex(url) : index, url, line: install[index] && LINES[index]?.(install[index]) }));

/** "0.8 days" in words that people use. */
export const days = (v) => (v < 1 / 24 ? 'less than an hour' : v < 1 ? many(Math.round(v * 24), 'hour') : v < 60 ? many(round(v, v < 10 ? 1 : 0), 'day').replace(/^\S+/, round(v, v < 10 ? 1 : 0)) : many(Math.round(v / 30.4), 'month'));

/** More than most, as a sentence about one measure. Empty without data. */
export const standing = (key, t) => {
  const share = beats(key, t);
  return share == null ? '' : share === 1 ? 'No tool has more.' : share < .005 ? 'No tool has less.' : `Higher than ${percent(share)} of the tools.`;
};

const alive = (t) => {
  if (!t.tracked) return ['Unknown', `We cannot follow the work on this repository. Its last change was on ${day(t.updated)}.`];
  if (t.archived) return ['Archived', `The owners closed the repository, so nobody repairs it. The last change was on ${day(t.updated)}. You can still read and copy the code.`];
  if (!t.work) return ['No work in the past year', `${t.workBefore ? `The year before had ${many(t.workBefore, 'action')}. ` : ''}The last change was on ${day(t.updated)}. The tool may be finished and still useful, but do not count on support.`];
  const verdict = t.lit >= 24 ? 'All year round' : t.lit >= 8 ? 'On and off' : 'Little work';
  return [verdict, `${many(t.work, 'action')}${t.people ? ` by ${many(t.people, 'person', 'people')}` : ''} in the past year, ${versus(t.work, t.workBefore)}.${t.release ? ` The last release came out on ${day(t.release)}.` : ''}`];
};

const used = (t) => {
  const last = t.downloads ?? t.installs?.at(-1) ?? null, share = beats('downloads', t);
  const built = t.dependents ? ` ${many(t.dependents, 'other repository builds', 'other repositories build')} on it.` : '';
  const copies = `${many(t.forks, 'fork')} so far.`;
  if (last == null) return ['Not counted', `It is in no package index that we know of, so nobody counts its installs. ${copies}${built}`];
  if (!last) return ['Not counted', `Its package index reports no installs, and some never do. ${copies}${built}`];
  return [share == null ? 'Some installs' : share >= .75 ? 'Many installs' : share >= .35 ? 'Some installs' : 'Few installs', `${many(last, 'install')} in ${t.downloads == null ? month(installMonths.at(-1)) : 'the last month'}.${built} ${copies}`];
};

const carried = (t) => {
  const { commits } = t.year, few = commits < 10 ? ' With so few commits, this says little.' : '';
  if (!t.tracked) return ['Unknown', 'We cannot follow the work on this repository.'];
  if (!commits) return ['No commits', t.contributors ? `${many(t.contributors, 'person has', 'people have')} written commits since the start, but nobody did in the past year.` : 'Nobody wrote a commit in the past year.'];
  if (t.carriers == null) return ['Unknown', 'Most commits of the past year carry no name that we can count.'];
  const all = `the ${num(commits)} commits of the past year`;
  if (t.carriers === 1) return ['Rests on one person', `One person wrote ${percent(t.topShare)} of ${commits === 1 ? 'the only commit of the past year' : all}.${few || ' If that person stops, most of the work may stop too.'}`];
  return [`Rests on ${t.carriers} people`, `It takes ${t.carriers} people to reach half of ${all}. The busiest wrote ${percent(t.topShare)}.${few}`];
};

const secure = (t) => (t.security == null
  ? ['Not judged', 'The Scorecard has not looked at this repository.']
  : [`${t.security.toFixed(1)} of 10`, standing('security', t)]);

const free = (t) => [licenceName(t), `${LICENCE_GROUPS[t.licenceGroup].says}${/^(agpl|eupl)/.test(t.licence) ? ' This also counts when people use it over a network.' : ''}${t.paid ? ` The code is written in ${t.language}, and running that takes a paid licence in most cases.` : ''}`];

const begin = (t) => {
  const way = commands(t);
  return [way.length ? list(way.map((c) => c.name)) : 'From the source', `${way.length ? '' : 'We know of no package, so you download the code and set it up yourself. '}${t.docs ? 'It has documentation; we do not judge how good it is.' : 'We found no documentation.'}`];
};

/** Each of them has a name, a short verdict and the reason for it. `key` names the measure that shows its place, `note` holds for every tool. */
export const ANSWERS = {
  alive: { name: 'Activity', key: 'activity', about: alive },
  used: { name: 'Use', key: 'downloads', about: used, note: 'Installs also count computers that install a tool again and again.' },
  carried: { name: 'Bus factor', key: 'carriers', about: carried },
  secure: { name: 'Security', key: 'security', about: secure, note: 'The OpenSSF Scorecard looks at habits, such as reviews and updates. It does not look for mistakes in the code.' },
  free: { name: 'Licence', about: free },
  begin: { name: 'Install', about: begin },
};

/** Links that belong to a tool. */
export const links = (t) => [t.repo && ['Repository', t.repo], t.docs && ['Documentation', t.docs], t.home && t.home !== t.docs && ['Website', t.home]].filter(Boolean).map(([name, url]) => ({ name, url: esc(url) }));
