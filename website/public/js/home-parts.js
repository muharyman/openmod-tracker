// SPDX-FileCopyrightText: openmod-tracker contributors
//
// SPDX-License-Identifier: MIT

// What the designs of the home page share: the side column, the charts for each question, the plot of two numbers,
// the numbers per year, the table with its score, what to think about before you choose, and the way to the creative corner.

import { $, $$, calm, contents, day, esc, hideTip, jumps, lines, part, plain } from './ui.js';
import { FAMILIES, site, TOOLS } from './data.js';
import { choice, city, press, street, tower, watch } from './charts.js';
import { about, AXES, COLOURS, filters, fromAddress, hear, KINDS, marker, mine, options, placeIn, state, tools, topBy } from './list.js';
import { columns, points } from './plots.js';
import { howMany, MEANS, onBoth, QUESTIONS, standing, YEARS } from './questions.js';
import { CAVEAT, yearCard, yearly } from './years.js';
import { scorer } from './score.js';
import { lens } from './table.js';

const REPO = 'https://github.com/open-energy-transition/openmod-tracker';
const count = (test) => TOOLS.filter(test).length;

/** The name of the page, and what its numbers are. */
export const title = (more = '') => `<h1>Open source tools for energy system modelling</h1><p>Public numbers from ${day(site.updated)}.${more}</p>`;
/** How many tools the filters leave, and the way back to all of them. */
const pass = '<p class="pass"><span class="count"></span><button type="button" class="link" data-clear>Clear filters</button></p>';
/** The side column of the first view: the name of the page, the tool to point out, and the sections below. */
export const panel = (more) => `<div class="panel"><div>${title(more)}</div>${pass}${marker()}<nav class="contents" aria-label="Sections">${Object.entries(SECTIONS).map(([k, name]) => `<button type="button" data-jump="${k}">${name}</button>`).join('')}</nav></div>`;
/** What the colours mean, for the languages that are in the list. */
const inks = () => { const list = tools(); return Object.entries(FAMILIES).filter(([k]) => list.some((t) => t.family === k)).map(([k, { name }]) => `<li><i class="${k}" style="background:${COLOURS[k]}"></i>${name}</li>`).join(''); };
export const families = '<ul class="legend" data-families></ul>';

/** The bar with the names of the sections. It stays in sight, and with it how many tools pass the filters. */
export const sections = () => contents(pass, '');
/** The filters once more, next to the charts that they change, because the row on top is out of sight there. */
const again = () => `<div class="again" role="group" aria-label="Filter the tools">${[...Object.keys(KINDS), 'numbers'].map((k) => `<button type="button" class="box drop" data-menu="${k}" aria-expanded="false" aria-haspopup="dialog"></button>`).join('')}</div>`;

// ------------------------------------------------------------------ One number, a column for each tool

const SCALED = { security: 10, shared: 1, score: 100 };
/** The columns for the first `n` tools. The highlighted tool always has one, behind a gap if its place is further back. */
export const columnsOf = (host, key, { n, axis = MEANS[key][0], named = true, ...more }) => {
  const all = topBy(key), a = AXES[key], own = mine(), at = own ? all.findIndex(({ t }) => t === own) : -1;
  const some = at >= n ? [...all.slice(0, n - 1), { ...all[at], after: true }] : all.slice(0, n);
  columns(host, some.map(({ t, v, after }) => ({ name: t.name, parts: [{ v, colour: COLOURS[t.family], cls: t.family }], value: v, href: `#tool-${t.slug}`, mine: t === own, after, tip: `${about(t, key)}\nPlace ${placeIn(key, t).place} of ${all.length}` })),
    { axis, named, tick: a.show, whole: a.whole, text: key === 'security' || key === 'shared' || key === 'score' ? a.text : null, top: SCALED[key] ?? null, says: `${MEANS[key][0]}: ${some.slice(0, 5).map(({ t, v }) => `${t.name} ${a.text(v)}`).join(', ')}`, ...more });
  return { all, some };
};
/** The same numbers as a list with places, for all tools. */
const ranking = (key) => { const all = topBy(key), own = mine(), a = AXES[key]; return `<ol class="ranking" tabindex="0" aria-label="${MEANS[key][0]}">${all.map(({ t, v }) => `<li class="${t === own ? 'mine' : ''}"><span>${all.findIndex((p) => p.v === v) + 1}</span><i class="chip ${t.family}"></i><a href="#tool-${t.slug}">${esc(t.name)}</a><b>${a.text(v)}</b></li>`).join('')}</ol>`; };

// ------------------------------------------------------------------ The first view: a chart for each question

const FIRST = { popular: 'stars', maintained: 'carriers', community: 'contributors' };
export const answers = () => `<div class="asks" id="s-top">${Object.entries(QUESTIONS).map(([k, q]) => `<section class="ask"><h2><button type="button" data-jump="${k}">${q.short}</button></h2><p class="answer" data-answer="${k}"></p><div class="plot" data-first="${k}"></div></section>`).join('')}
  <section class="ask"><h2><button type="button" data-jump="years">${YEARS.short}</button></h2><p class="answer">${YEARS.answer()}</p><div class="stacked">${yearly('installs')}${yearly('contributors', { from: 2017 })}</div></section></div>`;

const drawFirst = (root) => {
  const hosts = $$('[data-first]', root);
  if (!hosts.length) return;
  const n = Math.max(6, Math.min(16, ...hosts.map((host) => Math.floor((host.clientWidth - 40) / 29))));
  // The charts have equally many columns, and their names get the same room, so that they stand on one line.
  hosts.forEach((host) => columnsOf(host, FIRST[host.dataset.first], { n, room: 88, reserve: 88 }));
};

// ------------------------------------------------------------------ A section for each question

const VIEWS = { top: 'Highest', all: 'All tools', table: 'Table' };
export const questionPart = (k) => {
  const q = QUESTIONS[k];
  return part(k, plain ? q.nav : q.title, `${plain ? `<p>${q.about}</p>` : `<p class="answer" data-answer="${k} more"></p>`}<p class="own" data-standing="${q.tabs.slice(0, 4).join(' ')}"></p>${again()}`,
    `<div class="cell" data-question="${k}"><div class="picks">${choice('tab', 'Number', Object.fromEntries(q.tabs.map((key) => [key, AXES[key].name])), q.tabs[0])}${choice('view', 'Show', VIEWS, 'top')}</div>
      <h3 class="vh"></h3><p class="def"></p><div class="plot tall"></div>${families}<p class="note"></p></div>
    <div class="pair"><div class="cell plotted" data-pair="${k}"></div><div class="cell" data-both="${k}"></div></div>`);
};

/** Bring the sections to life. Returns { draw }. */
const questions = (root) => {
  const now = {}, plots = {};
  const drawChart = (box) => {
    const k = box.dataset.question, { tab, view } = now[k], host = $('.plot', box);
    press(box, 'tab', tab); press(box, 'view', view);
    $('h3', box).textContent = AXES[tab].name;
    $('.def', box).textContent = MEANS[tab][1];
    host.classList.toggle('listed', view === 'table');
    if (view === 'table') host.innerHTML = ranking(tab);
    const { all, some } = view === 'table' ? { all: topBy(tab), some: topBy(tab) } : columnsOf(host, tab, { n: view === 'all' ? 999 : Math.max(8, Math.floor((host.clientWidth - 40) / 31)), named: view === 'top', thick: 26 });
    $('.note', box).textContent = all.length ? `${howMany(some.length, all.length)}.${all.length < tools().length ? ` There is no data for ${tools().length - all.length} others in the list${tab === 'downloads' ? ', because they are in no package index that counts installs' : ''}.` : ''}` : '';
  };
  const both = (box, axes) => {
    const [x, y] = [AXES[axes.x], AXES[axes.y]], some = onBoth(axes, 13), own = mine(), line = plots[box.dataset.both]?.best() ?? [], more = own && !some.includes(own) && x.value(own) != null && y.value(own) != null ? [own] : [];
    box.innerHTML = `<h3>Highest on both</h3><p class="def">In the order of their average place. Names in bold stand on the dashed line: no other tool has more of both.</p><table class="small"><thead><tr><th scope="col">Tool</th><th scope="col">${y.name}</th><th scope="col">${x.name}</th></tr></thead><tbody>${[...some, ...more].map((t) => `<tr class="${t === own ? 'mine' : ''}" data-row="${t.slug}"><th scope="row"><i class="chip ${t.family}"></i><a href="#tool-${t.slug}" class="${line.includes(t) ? 'best' : ''}">${esc(t.name)}</a></th><td>${y.text(y.value(t))}</td><td>${x.text(x.value(t))}</td></tr>`).join('')}</tbody></table>${some.length ? '' : '<p class="nothing">No tool in the list has both numbers.</p>'}`;
  };
  for (const box of $$('[data-question]', root)) now[box.dataset.question] = { tab: QUESTIONS[box.dataset.question].tabs[0], view: 'top' };
  for (const box of $$('[data-pair]', root)) {
    const k = box.dataset.pair, list = $(`[data-both="${k}"]`, root);
    plots[k] = plotter(box, { axes: { ...QUESTIONS[k].pair }, after: (axes) => both(list, axes) });
    list.addEventListener('pointerover', (e) => plots[k].mark(e.target.closest('[data-row]')?.dataset.row));
    list.addEventListener('pointerleave', () => plots[k].mark(null));
  }
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button'), box = b?.closest('[data-question]');
    if (!box) return;
    if (b.dataset.tab) { now[box.dataset.question].tab = b.dataset.tab; drawChart(box); }
    if (b.dataset.view) { now[box.dataset.question].view = b.dataset.view; drawChart(box); }
  });
  return { draw: () => { $$('[data-question]', root).forEach(drawChart); Object.values(plots).forEach((p) => p.draw()); } };
};

// ------------------------------------------------------------------ Two numbers against each other

const onAxis = (k) => ({ name: AXES[k].name, title: MEANS[k][0], value: AXES[k].value, log: AXES[k].log, whole: AXES[k].whole, top: SCALED[k], show: AXES[k].show });

/**
 * The plot of two numbers into `host`. The name of each axis is a menu that changes it. `heard` gets the tool under the
 * pointer, and `after` hears about every new drawing.
 */
export const plotter = (host, { axes, heard = () => {}, after = () => {} }) => {
  const menu = (way, name) => `<select data-axis="${way}" aria-label="${name}"></select>`, first = { ...axes };
  host.innerHTML = `<h3></h3><p class="def"></p><div class="plane"><p class="axis-y"><i aria-hidden="true">↑</i>${menu('y', 'Vertical axis')}<small data-log="y">log scale</small></p><p class="axis-x"><small data-log="x">log scale</small>${menu('x', 'Horizontal axis')}<i aria-hidden="true">→</i></p><div class="plot"></div></div><ul class="legend"></ul>`;
  let drawn = null;
  const draw = () => {
    for (const way of ['x', 'y']) { if (axes[way] === 'score' && !state.scored) axes[way] = first[way]; $(`[data-axis="${way}"]`, host).innerHTML = options(axes[way]); }
    const [x, y] = [onAxis(axes.x), onAxis(axes.y)];
    $('h3', host).textContent = `${y.name} and ${x.name.toLowerCase()}`;
    $('[data-log="x"]', host).hidden = !x.log; $('[data-log="y"]', host).hidden = !y.log;
    drawn = points($('.plot', host), tools(), x, y, { colour: (t) => t.family, heard, titles: false, mine: mine()?.slug, tip: (t) => lines(about(t, axes.y, axes.x)) });
    $('.legend', host).innerHTML = `${inks()}<li><i class="up"></i>Above the median on both</li><li><i class="dash"></i>No other tool has more of both</li>`;
    $('.def', host).textContent = `One point per tool. ${drawn.some.length} of the ${drawn.all.length} tools in the list have both numbers.`;
    after(axes);
  };
  host.addEventListener('change', (e) => { const { axis } = e.target.dataset; if (axis) { axes[axis] = e.target.value; draw(); } });
  // Where the plot fills the rest of the window, its height follows the words above it.
  const plot = $('.plot', host);
  new ResizeObserver(() => { const svg = $('svg', plot); if (svg && Math.abs(svg.clientHeight - plot.clientHeight) > 1) draw(); }).observe(plot);
  return { draw, mark: (slug) => drawn?.mark(slug), best: () => drawn?.best.map((p) => p.t) ?? [], turn: (pair) => { Object.assign(axes, pair); draw(); }, axes };
};

// ------------------------------------------------------------------ Per year, the table and the score

const PER_YEAR = ['installs', 'contributors', 'beginners', 'commits', 'pulls', 'active'];
export const yearsPart = () => part('years', plain ? YEARS.nav : YEARS.title, plain ? `<p>${YEARS.about}</p>` : `<p class="answer">${YEARS.answer(true)}</p>`, `<div class="three-up aligned">${PER_YEAR.map((k) => yearCard(k, { from: 2016 })).join('')}</div><p class="note">${CAVEAT} <a href="#ecosystem">More numbers per year and per month</a></p>`);
export const tablePart = () => '<section class="wide" id="s-table"><div id="lens"></div></section>';
export const scorePart = () => '<section class="scorer" id="s-score" aria-label="Score"></section>';

// ------------------------------------------------------------------ Before you choose

export const advice = () => {
  const top = TOOLS.slice(0, 50), quiet = top.filter((t) => t.tracked && !t.year.commits).length;
  const known = TOOLS.filter((t) => t.contributors != null), small = known.filter((t) => t.contributors < 10).length;
  const facts = [
    [`${quiet} of the 50`, 'most starred tools had no commit in the past year. A quiet tool can still be finished and in daily use, so look at stars and activity together.'],
    [`${small} of ${known.length}`, 'tools with a known team size have fewer than ten contributors. If you depend on a small project, plan to support it with time or money.'],
    [`${count((t) => !Object.keys(t.packages).length)} of ${TOOLS.length}`, 'tools are in no package index that we know of, such as PyPI or conda-forge. You have to install them from source.'],
    [`${count((t) => t.licenceGroup === 'none')} of ${TOOLS.length}`, 'tools have no licence that we could find. You can read their code, but you have no right to use it.'],
  ];
  const asks = [
    ['Documentation', 'We can tell that a tool has documentation, not whether it is complete or up to date.'],
    ['Support', 'Look for a forum, a mailing list or an issue tracker where questions get answers.'],
    ['Published studies', 'Has someone used the tool for a study like yours? This says more about the fit than any number here.'],
    ['Licence', 'A permissive licence such as MIT allows almost everything. A copyleft licence such as GPL asks you to share your changes.'],
    ['Connections', 'Many tools cover one step only. Check that the tool can exchange data with the others that you use.'],
    ['Contributions', 'Does the team accept changes from other people? The page of each tool shows how long they wait.'],
  ];
  return part('choose', 'Before you choose', `<p>The numbers help you to narrow down the list. Whether a tool fits your study is up to you to check. The <a href="#features">Feature Tracker</a> shows what six of the tools can do. Is a tool missing? <a href="${REPO}/issues/new?template=TOOLS.yml">Propose it on GitHub</a>.</p>`,
    `<div class="two-up"><div class="cell"><h3>What the data shows</h3><ul class="notes">${facts.map(([n, p]) => `<li><strong>${n}</strong> ${p}</li>`).join('')}</ul></div>
    <div class="cell"><h3>What to check yourself</h3><ul class="notes">${asks.map(([what, p]) => `<li><strong>${what}.</strong> ${p}</li>`).join('')}</ul></div></div>`);
};

// ------------------------------------------------------------------ The way to the creative corner

const smallCity = () => { const c = city(TOOLS), [x, y, w, h] = c.viewBox; return `<svg viewBox="${x} ${y + 40} ${w} ${h - 40}" aria-hidden="true">${c.at.map(({ t, x: a, y: b }) => `<g class="tower ${t.family}">${tower(t, a, b, 30, 6.6, { minimum: 1e9, shadow: false })}</g>`).join('')}</svg>`; };
const smallRidges = () => {
  const busy = [...TOOLS].sort((a, b) => b.activity - a.activity).slice(0, 8), most = Math.sqrt(Math.max(...busy.flatMap((t) => t.weeks.slice(26))));
  return `<svg viewBox="0 0 300 170" preserveAspectRatio="none" aria-hidden="true">${busy.map((t, i) => { const p = t.weeks.slice(26).map((v, j) => [(j / 25) * 300, 66 + i * 14 - (Math.sqrt(v) / most) * 58]); return `<path fill="var(--ridge-${i + 2})" d="M0 170V${p[0][1].toFixed(1)}${p.slice(1).map(([x, y], j) => { const m = ((p[j][0] + x) / 2).toFixed(1); return `C${m} ${p[j][1].toFixed(1)} ${m} ${y.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`; }).join('')}V170Z"/>`; }).join('')}</svg>`;
};
const smallStreet = () => { const s = street(TOOLS.filter((t) => t.tasks.includes('capacity-expansion')).slice(0, 9), { names: 0 }); return `<svg viewBox="-2 ${s.top + 20} ${s.length + 14} ${-s.top - 4}" aria-hidden="true">${s.markup}</svg>`; };
export const cornerPart = () => part('corner', 'Creative corner', '<p>The same data as pictures, for a talk or for fun.</p>',
  `<div class="pictures"><a class="cell" href="#corner">${smallCity()}<b>City</b><span>Every tool is a tower. Its height shows the stars.</span></a><a class="cell" href="#corner-ridges">${smallRidges()}<b>Ridges</b><span>The work on the busiest tools, week by week.</span></a><a class="cell" href="#corner-streets">${smallStreet()}<b>Streets</b><span>The tools for each kind of study, side by side.</span></a></div>`);

// ------------------------------------------------------------------ Everything together

export const SECTIONS = { ...Object.fromEntries(Object.entries({ ...QUESTIONS, years: YEARS }).map(([k, q]) => [k, q.nav])), table: 'Table', score: 'Score', choose: 'Before you choose', corner: 'Creative corner' };

/**
 * Bring a home page to life: the filters, the charts, the table and the score, wherever the design puts them.
 * `sections` are the names for the bar below the head, `draw` redraws what only this design has, and `table` sets how the
 * table starts.
 */
export const start = (main, rest, { sections = SECTIONS, draw = () => {}, table: options = {} } = {}) => {
  const words = rest && rest !== 'all' ? fromAddress(rest) : {}, root = main.firstElementChild;
  const score = scorer($('#s-score', root)), table = lens($('#lens', root), options), parts = questions(root);
  const write = () => {
    $$('[data-families]', root).forEach((el) => { el.innerHTML = inks(); });
    $$('[data-answer]', root).forEach((el) => { const [k, more] = el.dataset.answer.split(' '); el.innerHTML = QUESTIONS[k].answer(!!more); });
    $$('[data-standing]', root).forEach((el) => { el.innerHTML = standing(el.dataset.standing.split(' ')); el.hidden = !el.innerHTML; });
  };
  const charts = () => { drawFirst(root); parts.draw(); draw(); };
  const all = () => { hideTip(); write(); charts(); table.draw(); score.draw(); };
  const stops = [hear(all), filters(root), score.stop], jump = jumps(root);
  jump.name(sections); stops.push(jump.stop);
  watch(root);
  const go = (id) => $(`#s-${id}`, root)?.scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth' });
  root.addEventListener('click', (e) => { const { jump: to } = e.target.closest('[data-jump]')?.dataset ?? {}; if (to) go(to); });
  let wide = root.clientWidth, high = innerHeight;
  const sizes = new ResizeObserver(() => { if (Math.abs(root.clientWidth - wide) > 2 || Math.abs(innerHeight - high) > 60) { wide = root.clientWidth; high = innerHeight; all(); } });
  sizes.observe(root); stops.push(() => sizes.disconnect());
  write(); charts();
  if (rest) requestAnimationFrame(() => $(words.scored ? '#s-score' : '#s-table', root).scrollIntoView({ behavior: 'instant' }));
  return () => stops.forEach((stop) => stop());
};
