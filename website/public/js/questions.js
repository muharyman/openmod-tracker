// SPDX-FileCopyrightText: openmod-tracker contributors
//
// SPDX-License-Identifier: MIT

// The questions that people come with. Each one has the numbers that answer it, and a sentence that follows from the data.
// The sentences read the same list as the charts, so a filter changes both.

import { esc, many, num, percent } from './ui.js';
import { BY } from './data.js';
import { AXES, mine, missing, placeIn, says, state, tools, topBy } from './list.js';
import { inYears } from './years.js';

/** What each chart shows: the name of its axis, and what the number means. */
export const MEANS = {
  stars: ['Stars', 'Stars on GitHub or GitLab. A star is a bookmark, so it shows how many people noticed a tool.'],
  downloads: ['Installs in the last month', 'Package installs from PyPI, conda-forge and JuliaHub. Servers that install a tool every night count too.'],
  forks: ['Forks', 'Copies that people made to change the code.'],
  dependents: ['Dependent repositories', 'Other repositories that build on the tool.'],
  carriers: ['Authors of half the commits', 'The fewest people who together wrote half of the commits of the past year. A higher number is safer.'],
  commits: ['Commits in the past year', 'Changes that people saved in the past year. Bots do not count.'],
  activity: ['Actions in 26 weeks', 'Commits, pull requests, issues, reviews and comments in the last 26 weeks.'],
  maintainers: ['Maintainers', 'People who recently looked after the tool.'],
  shared: ['Shared work, 0 to 100', 'Development distribution score (DDS). With 0, one person wrote every commit. A higher number is safer.'],
  security: ['Score, 0 to 10', 'OpenSSF Scorecard: habits such as reviews and updates, not mistakes in the code. Higher is better.'],
  contributors: ['Contributors', 'People who have written a commit since the start of the project.'],
  people: ['People in the past year', 'People who wrote a commit, an issue, a review or a comment in the past year.'],
  organisations: ['Organisations', 'Employers of the people who starred, forked or worked on the tool, as they write on their profile.'],
  countries: ['Countries', 'Countries of the people who starred, forked or worked on the tool, as they write on their profile.'],
  score: ['Score, 0 to 100', 'Your weighted score. Change the weights below the table.'],
};

const name = (p) => `<b>${esc(p.t.name)}</b>`;
const NOBODY = 'No tool in the list has this number.';

const popular = (more) => {
  const [a] = topBy('stars'), known = topBy('downloads'), [b] = known, all = known.reduce((n, { v }) => n + v, 0);
  if (!a) return NOBODY;
  if (!b) return `${name(a)} has the most stars (${num(a.v)}).`;
  const installs = `${num(b.v)} in the last month${more && b.v / all >= .3 ? `, ${percent(b.v / all)} of all installs` : ''}`;
  return a.t === b.t ? `${name(a)} has the most stars (${num(a.v)}) and the most installs (${installs}).` : `${name(a)} has the most stars (${num(a.v)}), and ${name(b)} the most installs (${installs}).`;
};

const maintained = (more) => {
  const some = tools().filter((t) => t.tracked), live = some.filter((t) => t.year.commits), known = topBy('carriers'), [a] = known, alone = known.filter(({ v }) => v === 1).length, [busy] = topBy('commits');
  if (!some.length) return NOBODY;
  const first = `<b>${live.length} of ${some.length}</b> tools had a commit in the past year.${a ? a.v > 1 ? ` ${name(a)} has the highest bus factor: ${a.v} people wrote half of its commits.` : ' In each of them, one person wrote half of the commits.' : ''}`;
  return more ? `${first}${a?.v > 1 ? ` In ${alone} tools, one person did.` : ''}${busy?.v ? ` ${name(busy)} had the most commits (${num(busy.v)}).` : ''}` : first;
};

const community = (more) => {
  const [a] = topBy('contributors'), [b] = topBy('organisations'), [c] = topBy('countries'), [d] = topBy('people');
  if (!b) return NOBODY;
  if (!more) return `${a ? `${name(a)} has the most contributors (${num(a.v)})${a.t === b.t ? ' and' : `, and ${name(b)}`}` : `${name(b)} has`} the most organisations (${num(b.v)})${c?.t === b.t ? ` and countries (${num(c.v)})` : ''}.`;
  const broad = `the people around ${a?.t === b.t ? 'it' : name(b)} work for ${num(b.v)} organisations${c?.t === b.t ? ` in ${num(c.v)} countries` : ''}, more than for any other tool`;
  const first = a ? `${name(a)} has the most contributors (${num(a.v)}). ${broad[0].toUpperCase()}${broad.slice(1)}.` : `${broad[0].toUpperCase()}${broad.slice(1)}.`;
  return d?.v ? `${first} In the past year, most people worked on ${d.t === a?.t ? 'the same tool' : name(d)} (${num(d.v)}).` : first;
};

/**
 * The questions, in the order of the page. `short` is the title of the card on top, `title` that of the section and `nav`
 * its name in the list of sections. `tabs` are the numbers to choose from, and `pair` the two that belong together. Design D
 * shows only the name, with `about` below it.
 */
export const QUESTIONS = {
  popular: { nav: 'Popularity', about: 'How many people noticed a tool, and how many use it.', short: 'Which tools are most popular?', title: 'Which tools are most popular in the community?', tabs: ['stars', 'downloads', 'forks', 'dependents'], pair: { x: 'stars', y: 'downloads' }, answer: popular },
  maintained: { nav: 'Maintenance', about: 'How much work goes into a tool, and on how many people it rests.', short: 'Which are maintained, with a high bus factor?', title: 'Which tools are actively maintained and developed, and have a high bus factor?', tabs: ['carriers', 'commits', 'activity', 'maintainers', 'shared', 'security'], pair: { x: 'commits', y: 'carriers' }, answer: maintained },
  community: { nav: 'Community', about: 'How many people and organisations stand behind a tool, and from how many countries.', short: 'Which have the broadest community?', title: 'Which tools have the strongest and broadest community support?', tabs: ['contributors', 'people', 'organisations', 'countries'], pair: { x: 'contributors', y: 'organisations' }, answer: community },
};
export const YEARS = { nav: 'Per year', about: 'All tools together, year by year.', short: 'How does the ecosystem develop per year?', title: 'How do the key numbers develop per year, for all tools together?', answer: inYears };

/** Where the highlighted tool stands on some numbers, as one line. Empty if no tool is highlighted. */
export const standing = (keys) => {
  if (!state.mine) return '';
  const t = mine();
  if (!t) return `<b>${esc(BY[state.mine].name)}</b> is not in the list because of the filters.`;
  const line = keys.map((k) => { const at = placeIn(k, t); return at ? `${says(k, t).replace(/^Bus/, 'bus')} (place ${at.place} of ${at.of})` : `${AXES[k].name.toLowerCase()}: ${missing(k, t)}`; });
  return `<b>${esc(t.name)}</b>: ${line.join(', ')}.`;
};

/** The tools that stand highest on two numbers together: in the order of their average place. */
export const onBoth = ({ x, y }, n) => {
  const place = (k) => { const all = topBy(k); return Object.fromEntries(all.map(({ t, v }) => [t.slug, all.filter((p) => p.v > v).length + 1])); }, a = place(x), b = place(y);
  return tools().filter((t) => a[t.slug] && b[t.slug]).map((t) => ({ t, at: (a[t.slug] + b[t.slug]) / 2 })).sort((p, q) => p.at - q.at || q.t.stars - p.t.stars).slice(0, n).map(({ t }) => t);
};

export const howMany = (some, all) => `${some < all ? `The first ${some} of ${many(all, 'tool')}` : `All ${many(all, 'tool')}`} with this number`;
