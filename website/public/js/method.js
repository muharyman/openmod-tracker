// SPDX-FileCopyrightText: openmod-tracker contributors
//
// SPDX-License-Identifier: MIT

// Where the tools and the numbers come from, how we count and score, and what the numbers cannot tell.
// The drawings that explain a tower are here too. The creative corner shows them.

import { $, contents, day, esc, jumps, many, month, num, part, percent, round, sum } from './ui.js';
import { ALL, BY, ecosystem, FACTS, FAMILIES, installMonths, KEYS, LICENCE_GROUPS, licenceName, MEASURES, pointsOf, PRESETS, rank, site, TASKS, TOOLS, WORDS, WORK } from './data.js';
import { box, crane, height, legend, pane, rows, watch, windows } from './charts.js';
import { COLOURS } from './list.js';

const REPO = 'https://github.com/open-energy-transition/openmod-tracker';
const count = (test) => TOOLS.filter(test).length;
const tally = (items) => Object.entries(items.reduce((n, item) => ({ ...n, [item]: (n[item] ?? 0) + 1 }), {})).sort((a, b) => b[1] - a[1]);

/** A table with thin lines. `heads` names the columns, and each row starts with the cell that names it. */
const table = (heads, lines, cls = '', caption = '') => `<table class="plain ${cls}">${caption ? `<caption>${caption}</caption>` : ''}<thead><tr>${heads.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${lines.map(([name, ...cells]) => `<tr><th scope="row">${name}</th>${cells.map((c, i) => `<td data-name="${heads[i + 1]}">${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
/** A number with a bar that shows how much of `most` it is. */
const meter = (n, most) => `<span class="meter"><span class="ten"><i style="width:${round((n / most) * 100)}%"></i></span><b>${num(n)}</b></span>`;

// ------------------------------------------------------------------ How to read a tower

const GROUND = 168, WIDE = 15, SCALE = 2.95;
/** A tower as a line drawing. Its front edge stands on the ground. */
const bare = (x, h, w = WIDE) => `<g class="bare">${box(x, GROUND - w / 2, w, h)}</g>`;
const words = (x, y, bold, more = '') => `<text x="${x}" y="${y}"><tspan class="b">${bold}</tspan>${more ? `<tspan x="${x}" dy="15">${more}</tspan>` : ''}</text>`;
/** `top` cuts the empty sky above a low drawing. */
const figure = (drawing, title, text, top = 0) => `<figure><div><svg viewBox="0 ${top} 200 ${GROUND - top}" width="200" aria-hidden="true">${drawing}</svg></div><figcaption><h3>${title}</h3>${text}</figcaption></figure>`;

const drawHeight = () => {
  const t = TOOLS[0], x = 104, up = (stars) => round(GROUND - height({ stars }) * SCALE), top = up(t.stars);
  const steps = [100, 500, 1000, 2000].filter((stars) => stars < t.stars), between = round((up(steps.at(-1)) + up(steps.at(-2) ?? 0)) / 2) - 4; // The words stand between the two highest lines.
  const scale = steps.map((stars, i) => `<path class="scale" d="M0 ${up(stars)}H180"/><text x="0" y="${up(stars) - 4}">${num(stars)}${i ? '' : ' stars'}</text>`).join('');
  return figure(`${scale}${bare(x, height(t) * SCALE)}<path class="size" d="M${x} ${GROUND}V${top + WIDE / 2}"/>${words(x + WIDE + 9, between, `${num(t.stars)} stars`, esc(t.name))}`,
    'Height: stars', `<p>The more people starred a tool, the taller it stands. We take the square root, so that ${esc(t.name)} does not dwarf all others.</p>`);
};

/** A lit and a dark window that lie well apart, both on the left where the lines can reach them. */
const twoWindows = (t) => {
  const left = t.lights.map((v, i) => ({ v, i })).filter(({ i }) => i % 2 === 0), on = left.findLast(({ v }) => v), off = on && left.find(({ v, i }) => !v && Math.abs(i - on.i) >= 8);
  return off && { on: on.i, off: off.i };
};
const drawWindows = () => {
  const some = TOOLS.filter((x) => x.lit > 8 && x.lit < 19 && twoWindows(x)), t = some.find((x) => x.family === 'py') ?? some[0];
  if (!t) return '';
  const x = 104, w = 22, h = 146, y = GROUND - w / 2, top = y - h, { on, off } = twoWindows(t);
  const line = (i, bold, more) => { const p = pane(i, x, y, w, h), px = round(p.x + p.wide / 2), py = round(p.y + p.wide / 4 - p.floor * .49); return `<path class="point" d="M${px} ${py}H62"/><circle class="dot" cx="${px}" cy="${py}" r="2.2"/>${words(0, py - 3, bold, more)}`; };
  return figure(`<g class="tower ${t.family}">${box(x, y, w, h)}${windows(t, x, y, w, h)}</g>${line(on, 'Lit', 'some work')}${line(off, 'Dark', 'no work')}<path class="point" d="M${x + w + 10} ${y}V${top}m-3 0h6M${x + w + 7} ${y}h6"/><text x="${x + w + 19}" y="${top + 4}">now</text><text x="${x + w + 19}" y="${y + 4}">a year ago</text>`,
    'Windows: the past year', `<p>Each of the 26 windows is two weeks, from the bottom up. This is ${esc(t.name)}: people worked on it in ${t.lit} of them.</p>`);
};

const drawColour = () => {
  const some = Object.keys(FAMILIES).map((family) => TOOLS.find((t) => t.family === family && t.stars < 700)).filter(Boolean), w = 12;
  return figure(some.map((t, i) => `<g class="tower ${t.family}" data-tip="${esc(`${t.name}\n${t.language ?? 'Language not detected'}, ${many(t.stars, 'star')}`)}">${box(w + 2 + i * 34, GROUND - w / 2, w, height(t) * SCALE)}</g>`).join(''),
    'Colour: the language', legend(Object.entries(FAMILIES).map(([k, { name }]) => ({ name: `${name}, ${count((t) => t.family === k)}`, colour: COLOURS[k], cls: k }))), 58);
};

const drawCrane = () => {
  const t = TOOLS.find((x) => x.growing), n = count((x) => x.growing);
  if (!t) return '';
  const x = 26, h = Math.min(height(t) * SCALE, 80), top = GROUND - WIDE / 2 - h;
  return figure(`${bare(x, h)}<g class="tower">${crane(x, top, WIDE / 27)}</g>${words(x + 36, round(top) + 18, `${num(t.work)} actions`, `after ${num(t.workBefore)} the year before`)}`,
    'Crane: twice the work', `<p>At least 200 actions in the past year, and at least twice as many as the year before. ${n === 1 ? 'One tool has' : `${n} tools have`} a crane now. This is ${esc(t.name)}.</p>`, 40);
};

export const howToRead = () => part('read', 'How to read a tower', '<p>The drawing of a tower shows four things about a tool.</p>', `<div class="drawings">${drawHeight()}${drawWindows()}${drawColour()}${drawCrane()}</div>`);

// ------------------------------------------------------------------ Where the tools and the numbers come from

const { leftOut } = ecosystem, LISTED = TOOLS.length + leftOut.length;
const REASONS = {
  byHand: { name: 'Left out by hand', says: 'Most of them help another tool, prepare data or simulate demand. We wrote down the reason for each.' },
  noCode: { name: 'No address of the code', says: 'The entry does not lead to a public Git repository, so there is nothing to count.' },
  same: { name: 'Twice on the lists, or gone', says: 'The address leads to a tool that we already have, or nobody can open it.' },
  noData: { name: 'No data', says: 'The address leads to a whole organisation, or to a server that our source does not read.' },
};
const LISTS = {
  'pre-compiled': { name: 'Our own list', href: `${REPO}/blob/main/inventory/pre_compiled_esm_list.csv` },
  'opensustain-tech': { name: 'Open Sustainable Technology', href: 'https://github.com/protontypes/open-sustainable-technology' },
  'lf-energy-landscape': { name: 'LF Energy Landscape', href: 'https://github.com/lf-energy/lfenergy-landscape' },
  openmod: { name: 'Wiki of the openmod initiative', href: 'https://wiki.openmod-initiative.org/wiki/Open_Models' },
  'g-pst': { name: 'G-PST OpenTools', href: 'https://github.com/G-PST/opentools' },
};

const sentence = (text) => text && text[0].toUpperCase() + text.slice(1);
const ledger = () => {
  const row = (kind, n, { name, says }, plots) => `<li class="${kind}"><b class="fig">${n}</b><div><h3>${name}</h3><p>${says}</p></div><div class="plots">${plots}</div></li>`;
  return `<ol class="ledger">${row('here', TOOLS.length, { name: 'On this site', says: 'We know where the code is and can count what happens there. Each square leads to a tool.' }, TOOLS.map((t) => `<a href="#tool-${t.slug}" tabindex="-1" aria-hidden="true" data-tip="${esc(t.name)}"></a>`).join(''))}
  ${Object.entries(REASONS).map(([kind, reason]) => { const some = leftOut.filter(([, why]) => why === kind); return row(kind, some.length, reason, some.map(([name, , note, now]) => `<i data-tip="${esc([name, sentence(note), now && `Now listed as ${BY[now].name}`].filter(Boolean).join('\n'))}"></i>`).join('')); }).join('')}</ol>
  <details class="numbers"><summary>All ${leftOut.length} names that we left out, with the reason</summary><div class="scroll" tabindex="0" role="region" aria-label="Names that we left out"><table><thead><tr><th scope="col">Name</th><th scope="col">Why</th><th scope="col">On this site</th></tr></thead><tbody>${leftOut.map(([name, why, note, now]) => `<tr><th scope="row">${esc(name)}</th><td>${esc(sentence(note) ?? REASONS[why].name)}</td><td>${now ? `<a href="#tool-${now}">${esc(BY[now].name)}</a>` : ''}</td></tr>`).join('')}</tbody></table></div></details>`;
};

const tools = () => {
  const found = tally(TOOLS.flatMap((t) => t.sources)), one = count((t) => t.sources.length === 1);
  return part('tools', 'Which tools are here', `<p class="answer"><b>${TOOLS.length} of ${LISTED} names are on this site.</b> The names come from four public lists and one of our own. We keep the tools whose code everybody can open. Each square is one name.<span class="mouse"> Point at it to see which.</span></p>`,
    `<div class="cell">${ledger()}</div><div class="cell"><h3>Lists that name the ${TOOLS.length} tools</h3><p class="def">Number of tools on each list</p>${rows(found.map(([key, value]) => ({ ...LISTS[key], value })))}
    <p class="note">${one} tools are on one list only. Our own list began with a <a href="https://doi.org/10.1016/j.rser.2018.11.020">review of open tools from 2018</a>.</p></div>`);
};

const SOURCES = [
  ['<a href="https://ecosyste.ms">ecosyste.ms</a>', 'Stars, forks, team size, maintainers, licence, language and packages'],
  ['<a href="https://docs.github.com/en/rest">GitHub and GitLab</a>', 'What people do on each repository, and what they say about themselves on their profile'],
  ['<a href="https://packaging.python.org/en/latest/guides/analyzing-pypi-package-downloads/">PyPI, conda-forge and JuliaHub</a>', 'Installs per month'],
  ['<a href="https://github.com/ossf/scorecard">OpenSSF Scorecard</a>', 'The security checks'],
  [`<a href="${REPO}#our-data-processing-approach">Read the Docs, project pages and wikis</a>`, 'Where the documentation is'],
];
const sources = () => part('sources', 'Data sources', `<p>We collect the numbers once a month. The ones on this site are from ${day(site.updated)}, and the work runs until ${day(site.end)}.</p>`, `<div class="cell">${table(['Source', 'What we take from it'], SOURCES, 'halves')}</div>`);

// ------------------------------------------------------------------ The measures

const NOTES = {
  activity: 'Commits, pull requests, issues, comments and reviews. Bots do not count.',
  stars: 'A star is a bookmark. It shows who noticed a tool, not who uses it.',
  contributors: 'Since the start of the project. Somebody with two email addresses may count twice.',
  downloads: 'Only for tools in a package index. A server that installs a tool every night counts every night.',
  security: 'Eighteen checks of habits, such as reviews and updates. They do not look for mistakes in the code.',
  shared: '0 means that one person wrote every commit. The higher the number, the less rests on the busiest person.',
  maintainers: 'Maintainers who took part in the past year. No data can also mean that none of them did.',
  dependents: 'Only for tools in a package index, because the index knows what builds on what.',
  forks: 'A fork is the first step when somebody from outside wants to change the code.',
  carriers: 'If these people stop, half of the work stops. CHAOSS calls it the contributor absence factor. We leave it open when most commits have no name.',
  commits: 'Without bots. For some tools our count lies a third above or below what GitHub shows.',
  people: 'Everybody who wrote a commit, an issue, a review or a comment.',
  organisations: 'Only people who name their employer count. We put different spellings of a name together where we can.',
  countries: 'Only people who say where they live count.',
};
const OTHER = [
  ['Licence', 'As the platform recognises it from the licence file.', 'We put it in one of four groups.', (t) => t.licence],
  ['Language', 'The one with the most source code.', 'Notebooks count as Python. The language that you write your model in can be another one.', (t) => t.language],
  ['Documentation', 'We look on Read the Docs, on project pages and in wikis.', 'We may miss other places.', (t) => t.docs],
  ['Installs per month', `From the package indexes, since ${month(installMonths[0])}.`, 'You see a command to install a tool only if we checked that the package comes from the code of the tool itself.', (t) => t.installs],
  ['Task', `${Object.keys(TASKS).length} kinds of study.`, 'Taken from G-PST and set by hand for some tools.', (t) => t.tasks.length],
];

const measures = () => {
  const known = (value) => count((t) => { const v = value(t); return v != null && v !== 0; }), line = (name, says, more, n) => [name, `${says} <span class="soft">${more}</span>`, meter(n, TOOLS.length)];
  const numbers = (keys) => table(['Number', 'Meaning', 'Known for'], keys.map((key) => line(ALL[key].name, `${ALL[key].says}.`, NOTES[key], count((t) => ALL[key].value(t) != null))), 'barred');
  return part('measures', 'Numbers', `<p>${Object.keys(ALL).length} numbers describe a tool. The bar shows for how many of the ${TOOLS.length} tools we know each one. When we do not know a number, the site says “no data”. We never guess.</p>`,
    `<div class="cell"><h3>Numbers that can count for the score</h3>${numbers(KEYS)}</div><div class="cell"><h3>More numbers</h3>${numbers(Object.keys(FACTS))}</div>
    <div class="cell"><h3>Other facts</h3>${table(['Fact', 'Meaning', 'Known for'], OTHER.map(([name, says, more, value]) => line(name, says, more, known(value))), 'barred')}</div>`);
};

// ------------------------------------------------------------------ What counts as work

const KIND = {
  commits: ['Commits', 'Somebody saves a change to the code or its texts.'],
  reviews: ['Reviews', 'Somebody reads a change before it goes in, and says what they think.'],
  comments: ['Comments', 'Somebody answers an issue or a pull request.'],
  pulls: ['Pull requests', 'Somebody offers a change to the others.'],
  issues: ['Issues', 'Somebody reports a mistake, asks a question or makes a wish.'],
};
const work = () => {
  const { year } = ecosystem, kinds = WORK.toSorted((a, b) => year[b] - year[a]), unread = count((t) => !t.tracked);
  return part('work', 'What counts as work', `<p class="answer"><b>${num(sum(WORK.map((k) => year[k])))} actions by ${num(year.people)} people in the past year,</b> on the ${ecosystem.tracked} repositories that we can follow. Each action is one of these five.</p>`,
    `<div class="cell">${table(['Action', 'Meaning', 'Past year'], kinds.map((k) => [...KIND[k], meter(year[k], year[kinds[0]])]), 'barred')}</div>
    <div class="cell"><h3>How we count</h3><ul class="notes pair-up">
    <li><strong>Once each.</strong> Our raw data repeats some actions. The previous version of this site counted those again, so its numbers were higher.</li>
    <li><strong>Without bots.</strong> We leave out accounts that belong to software. On the page of a tool you can count them too.</li>
    <li><strong>Without stars and forks.</strong> They cost one click, so we show them apart.</li>
    <li><strong>Open issues and pull requests.</strong> Those that people opened until a day, without those that were closed or merged by then. After ${day(site.known)} we read only new ones on GitHub and miss when an older one gets closed. The charts show that time fainter, with the most there can be.</li>
    <li><strong>Commits are approximate.</strong> For some tools our count lies a third above or below what GitHub shows.</li>
    <li><strong>${unread} tools are out of sight.</strong> Their code is on servers of universities that we do not read. They show “No data” and not zero.</li>
    <li><strong>Years end on ${day(site.end)}.</strong> “The past year” is the 12 months up to that day, and “the year before” the 12 months before those.</li>
    <li><strong>Numbers per year.</strong> They follow the calendar. A year that is not over is fainter, and we compare it with the same months of the year before.</li></ul></div>`);
};

// ------------------------------------------------------------------ The score

const tenth = (v) => v.toLocaleString('en-GB', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const score = () => {
  const { weights, name } = PRESETS.balanced, [best] = rank(weights), whole = sum(weights), used = KEYS.map((key, i) => ({ key, weight: weights[i], points: pointsOf(key, best.t) })).filter(({ weight }) => weight), total = sum(used.map(({ weight, points }) => weight * points));
  return part('score', 'Score', `<p>On the <a href="#tools">Tools page</a> you choose how much each measure counts. The score compares these ${TOOLS.length} tools with each other. It does not say that a tool fits your study.</p>`,
    `<div class="two-up"><ol class="steps cell">
    <li><h3>Points</h3><p>We put all tools in order on each measure. The first gets 100 points, the one in the middle 50, the last almost none. Tools with the same number share their place. No data gives no points.</p></li>
    <li><h3>Weights</h3><p>Each measure has a weight from 0 (${WORDS[0].toLowerCase()}) to 5 (${WORDS[5].toLowerCase()}). We multiply the points by it.</p></li>
    <li><h3>Score</h3><p>We add everything up and divide by the sum of the weights, so a score lies between 0 and 100.</p></li></ol>
    <div class="cell"><table class="plain sums"><caption>Example: ${esc(best.t.name)} with the weights of “${name}”</caption><thead><tr><th scope="col">Measure</th><th scope="col">Points</th><th scope="col">Weight</th><th scope="col">Product</th></tr></thead>
    <tbody>${used.map(({ key, weight, points }) => `<tr><th scope="row">${MEASURES[key].name}</th><td>${tenth(points)}</td><td>${weight}</td><td>${tenth(points * weight)}</td></tr>`).join('')}</tbody>
    <tfoot><tr><th scope="row">Sum</th><td></td><td>${whole}</td><td>${tenth(total)}</td></tr><tr class="end"><th scope="row" colspan="3">Score, ${tenth(total)} divided by ${whole}</th><td class="fig">${tenth(best.score)}</td></tr></tfoot></table></div></div>`);
};

// ------------------------------------------------------------------ Licences

const RIGHTS = {
  permissive: ['Yes', 'Yes', 'Keep the licence and the names of the authors with every copy.'],
  copyleft: ['Yes', 'Only with LGPL, MPL or EPL, under conditions', 'When you pass on a changed version, offer its source code under the same licence. With AGPL and EUPL this also counts when people use it over a network.'],
  other: ['Read it first', 'Read it first', 'The licence is special, or the platform does not recognise it. Read the file in the repository.'],
  none: ['Ask first', 'Ask first', 'Without a licence, all rights stay with the authors, even when everybody can see the code.'],
};
const licences = () => {
  const names = (group) => { const some = tally(TOOLS.filter((t) => t.licenceGroup === group).map(licenceName)); return some.length < 2 ? '' : `<small>${some.slice(0, 4).map(([name, n]) => `${esc(name)} (${n})`).join(', ')}${some.length > 4 ? ` and ${some.length - 4} more` : ''}</small>`; };
  return part('licences', 'Licences', '<p>What you may do with a tool, in short and in plain words. This is not legal advice. Read the licence itself before you build a product on it.</p>',
    `<div class="cell">${table(['Group', 'Tools', 'Use it for your work', 'Put it into a closed product', 'What you owe'], Object.entries(LICENCE_GROUPS).map(([group, { name }]) => [`${name}${names(group)}`, `<b>${count((t) => t.licenceGroup === group)}</b>`, ...RIGHTS[group]]), 'rights')}</div>
    <p class="note">${count((t) => t.paid)} tools are written in ${tally(TOOLS.filter((t) => t.paid).map((t) => t.language)).map(([name]) => esc(name)).join(' or ')}. Their code is open, but in most cases you need a paid program to run it.</p>`);
};

// ------------------------------------------------------------------ Limits, and how to help

const limits = () => {
  const { users } = ecosystem;
  return part('limits', 'Limits', '<p>The numbers help you to make a short list. They do not replace a look at the tool and a talk with people who use it.</p>',
    `<div class="cell"><ul class="notes pair-up">
    <li><strong>Fit for your study.</strong> We count what happens around the code. We do not run the models, and we do not check their results.</li>
    <li><strong>Number of users.</strong> Nobody has to sign up to install an open tool. Installs count computers, and stars count people who noticed it.</li>
    <li><strong>People.</strong> ${percent(1 - users.located / users.total)} do not say where they live. We read the sector from words on their profile, so some end up in the wrong one.</li>
    <li><strong>Documentation.</strong> We know that a tool has some, not how good it is.</li>
    <li><strong>Quiet tools.</strong> Some tools are finished and still do their job. Read the last changes before you decide.</li>
    <li><strong>Private work.</strong> Private copies, meetings and mailing lists leave no trace on a public repository.</li></ul></div>`);
};

const help = () => part('help', 'Contribute', '<p>This site is still in beta. We collect the numbers automatically, so every correction helps.</p>',
  `<div class="three-up helps"><div class="cell"><h3>Add a tool</h3><ul><li><a href="${REPO}/issues/new?template=TOOLS.yml">Propose it on GitHub</a></li><li><a href="${REPO}/edit/main/inventory/pre_compiled_esm_list.csv">Put it on our list</a> yourself</li><li>Add it to one of the <a href="${LISTS['opensustain-tech'].href}">public lists</a> that we read</li></ul></div>
  <div class="cell"><h3>Correct something</h3><ul><li><a href="${REPO}/issues/new">Open an issue</a></li><li>Write to <a href="mailto:info@openenergytransition.org">info@openenergytransition.org</a></li><li><a href="${REPO}/edit/main/inventory/categories.csv">Say what your tool is used for</a></li></ul></div>
  <div class="cell"><h3>Use the data</h3><ul><li><a href="${REPO}/blob/main/inventory/output/stats.csv">Numbers per tool</a></li><li><a href="${REPO}/blob/main/inventory/output/scores.csv">Security checks</a></li><li><a href="${REPO}/tree/main/user_analysis/output">Work, people and installs</a></li></ul><p class="note">Public under <a href="https://creativecommons.org/licenses/by/4.0/deed.en">CC BY 4.0</a>.</p></div></div>
  <p class="note">Next we want to show what each tool can do, how good its code is, and which papers used it. The idea for this site goes back to <a href="https://github.com/dpaolella/open-model-analysis/">a prototype by David Paolella</a>.</p>`);

const reuse = () => part('reuse', 'Use this site for another field', '<p>The site has no brand of its own, so another community can take it over with its own list of tools.</p>',
  `<div class="cell"><ul class="notes pair-up"><li><strong>Name, mark and credits.</strong> They stand in the head and the foot of one page, <code>index.html</code>.</li><li><strong>Colour.</strong> One colour in ten steps makes the whole site. Change these ten lines in <code>style.css</code>, and every chart, link and button follows. The charts tell things apart by light and dark, so people who see fewer colours can read them too.</li><li><strong>Tools.</strong> The site shows what the data files hold. A new list of repositories gives a new site.</li><li><strong>Licences.</strong> The code is under the MIT licence, the content under CC BY 4.0. Please name the source.</li></ul></div>`);

// ------------------------------------------------------------------ Everything together

export const title = () => 'Method';

export const show = (main, rest, replace) => {
  main.innerHTML = `<div class="book">${contents('<h1>Method</h1>')}${tools()}${sources()}${measures()}${work()}${score()}${licences()}${limits()}${reuse()}${help()}</div>`;
  const root = main.firstElementChild, jump = jumps(root, (id) => replace(`#method-${id}`));
  jump.name({ tools: 'Tools', sources: 'Data sources', measures: 'Numbers', work: 'Work', score: 'Score', licences: 'Licences', limits: 'Limits', reuse: 'Another field', help: 'Contribute' });
  watch(root);
  const start = $(`#s-${rest || 'tools'}`, root);
  if (rest && start) requestAnimationFrame(() => start.scrollIntoView()); // After the router has moved to the top.
  return jump.stop;
};
