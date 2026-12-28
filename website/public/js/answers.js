// SPDX-FileCopyrightText: openmod-tracker contributors
//
// SPDX-License-Identifier: MIT

// The six things people want to know about a tool, each with a verdict that follows from its numbers.
// The profile and the comparison share them, so they never disagree.

import { day, esc, list, many, month, num, percent, round, versus } from './ui.js';
import { installMonths, LICENCE_GROUPS, licenceName } from './data.js';
import { beats } from './score.js';

const file = (url) => decodeURIComponent(url.replace(/\/$/, '').split('/').at(-1));

/** The commands that install a tool, one per package index. `pip` is the name on PyPI, if somebody checked that it belongs to the tool. */
export const commands = ({ packages: { PyPI, conda, JuliaHub, Other }, pip }) => [
  PyPI && { name: 'PyPI', url: PyPI, line: pip && `pip install ${pip}` },
  conda && { name: 'conda-forge', url: conda, line: `conda install -c conda-forge ${file(conda)}` },
  JuliaHub && { name: 'JuliaHub', url: JuliaHub, line: `using Pkg; Pkg.add("${file(JuliaHub)}")` },
  Other && { name: { 'crates.io': 'crates.io', 'pkg.go.dev': 'Go packages' }[new URL(Other).host] ?? 'Maven Central', url: Other },
].filter(Boolean);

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
  if (t.carriers == null) return ['Unknown', 'The commits of the past year carry no name that we can count.'];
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
  carried: { name: 'Team', key: 'shared', about: carried },
  secure: { name: 'Security', key: 'security', about: secure, note: 'The OpenSSF Scorecard looks at habits, such as reviews and updates. It does not look for mistakes in the code.' },
  free: { name: 'Licence', about: free },
  begin: { name: 'Install', about: begin },
};

/** Links that belong to a tool. */
export const links = (t) => [t.repo && ['Repository', t.repo], t.docs && ['Documentation', t.docs], t.home && t.home !== t.docs && ['Website', t.home]].filter(Boolean).map(([name, url]) => ({ name, url: esc(url) }));
