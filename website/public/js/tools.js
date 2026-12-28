// SPDX-FileCopyrightText: openmod-tracker contributors
//
// SPDX-License-Identifier: MIT

// The ranking: say what matters to you, and the tools line up. The same list is also a table and a plot.

import { $, $$, calm, day, esc, explain, list, many, num, opens, textWidth } from './ui.js';
import { about, FAMILIES, LICENCE_GROUPS, licenceName, site, TASKS, TOOLS } from './data.js';
import { KEYS, known, MEASURES, pointsOf, PRESETS, rank, WORDS, written } from './score.js';
import { button as compareButton } from './basket.js';
import { area, lights, watch } from './charts.js';

const PAGE = 40;
const FRESH = { weights: PRESETS.balanced.weights, q: '', task: '', family: '', licence: '', paid: false, unlicensed: false, ranges: {}, view: 'ranking' };
const VIEWS = { __proto__: null, ranking: 'Ranking', table: 'Table', plot: 'Plot' };
let state = { ...FRESH };
let pick = '';
let limit = PAGE;
let sort = { key: 'score', down: true };
let axes = { x: 'stars', y: 'security' };

// ------------------------------------------------------------------ The address holds the state, so a ranking can be shared

const presetOf = (weights) => Object.keys(PRESETS).find((k) => PRESETS[k].weights.every((w, i) => w === weights[i]));

const fromAddress = (rest) => {
  if (!rest) return;
  state = { ...FRESH, ranges: {} };
  for (const word of rest.split('--')) {
    if (PRESETS[word]) state.weights = PRESETS[word].weights;
    else if (/^w[0-5]{9}$/.test(word)) state.weights = [...word.slice(1)].map(Number);
    else if (VIEWS[word]) state.view = word;
    else if (TASKS[word]) state.task = word;
    else if (FAMILIES[word]) state.family = word;
    else if (LICENCE_GROUPS[word]) { state.licence = word; state.unlicensed ||= word === 'none'; }
    else if (word === 'paid') state.paid = true;
    else if (word === 'unlicensed') state.unlicensed = true;
  }
};
const toAddress = (replace) => {
  const words = [presetOf(state.weights) ?? `w${state.weights.join('')}`, state.view === 'ranking' ? '' : state.view, state.task, state.family, state.licence, state.paid && 'paid', state.unlicensed && state.licence !== 'none' && 'unlicensed'].filter(Boolean);
  const hash = words.join('--') === 'balanced' ? '#tools' : `#tools-${words.join('--')}`;
  replace(hash);
};

// ------------------------------------------------------------------ Filters

/** Every number you can filter on, with the edges of its bars and slider steps. */
const RANGES = (() => {
  const steps = 20, year = (d) => +d.slice(0, 4);
  const make = (name, value, text, log) => {
    const all = TOOLS.map(value).filter((v) => v != null), low = Math.min(...all), high = Math.max(...all);
    const [a, b] = log ? [Math.log1p(low), Math.log1p(high)] : [low, high], cuts = Number.isInteger(high) && high - low < 30 && !log ? high - low : steps;
    const edges = [...new Set(Array.from({ length: cuts + 1 }, (_, i) => { const v = a + ((b - a) * i) / cuts; return log ? Math.round(Math.expm1(v)) : v; }))], n = edges.length - 1;
    const bars = Array(n).fill(0);
    for (const v of all) bars[Math.min(n - 1, Math.max(0, edges.findLastIndex((e) => e <= v)))] += 1;
    return { name, value, text, edges, bars, n, known: all.length };
  };
  const ranges = Object.fromEntries(KEYS.map((k) => { const m = MEASURES[k]; return [k, make(m.name, m.value, k === 'security' ? (v) => v.toFixed(1) : k === 'shared' ? (v) => String(Math.round(v * 100)) : num, m.log)]; }));
  ranges.created = make('First published', (t) => year(t.created), String);
  ranges.updated = make('Last change', (t) => year(t.updated), String);
  return ranges;
})();

const inRanges = (t) => Object.entries(state.ranges).every(([k, { from, to, data }]) => {
  const r = RANGES[k], v = r.value(t);
  if (v == null) return !data && from === 0 && to === r.n;
  return v >= r.edges[from] - 1e-9 && v <= r.edges[to] + 1e-9;
});
const wanted = (t) => (!state.q || t.search.includes(state.q)) && (!state.task || t.tasks.includes(state.task)) && (!state.family || t.family === state.family) && (!state.licence || t.licenceGroup === state.licence) && inRanges(t);
const hidden = (t) => (t.paid && !state.paid) || (t.licenceGroup === 'none' && !state.unlicensed);
const nFilters = () => Object.values(state.ranges).length;

/** The ranking of all tools, and the part of it that the filters leave. */
const ranked = () => { const all = rank(state.weights); return { all, rows: all.filter(({ t }) => wanted(t) && !hidden(t)) }; };

// ------------------------------------------------------------------ The page

const options = (items, any) => `<option value="">${any}</option>${Object.entries(items).map(([k, { name }]) => `<option value="${k}">${name}</option>`).join('')}`;

const dial = (key, i) => { const m = MEASURES[key]; return `<label class="dial" style="--c:${m.colour}" data-tip="${m.name}\n${m.says}"><span><i></i>${m.name}<output id="word-${key}"></output></span><input type="range" min="0" max="5" step="1" data-dial="${i}" aria-describedby="says-${key}"><small class="vh" id="says-${key}">${m.says}</small></label>`; };

const page = () => `<div class="bench">
<aside class="rail panel" aria-label="Weights">
  <div><h1>Ranking</h1><p>A tool gets 0 to 100 points for its place on each measure, none without data. The score is the weighted average. <a href="#method-score">Example</a></p></div>
  <div><div class="presets" role="group" aria-label="What counts">${Object.entries(PRESETS).map(([k, p]) => `<button type="button" data-preset="${k}">${p.name}</button>`).join('')}</div>
  <p class="says" id="says"></p></div>
  <details class="dials" ${innerWidth > 860 ? 'open' : ''}><summary>Weights</summary>
  ${KEYS.filter((k) => !MEASURES[k].extra).map((k) => dial(k, KEYS.indexOf(k))).join('')}
  <details id="extra"><summary>More measures</summary>${KEYS.filter((k) => MEASURES[k].extra).map((k) => dial(k, KEYS.indexOf(k))).join('')}</details>
  </details>
</aside>
<section class="mid" aria-label="Tools">
  <div class="bar">
    <div class="views" role="group" aria-label="Show as">${Object.entries(VIEWS).map(([k, name]) => `<button type="button" data-view="${k}">${name}</button>`).join('')}<p id="n" role="status"></p></div>
    <div class="sift"><input class="box" id="q" type="search" placeholder="Search the list" aria-label="Search the list" autocomplete="off" spellcheck="false">
    <select class="box" id="task" aria-label="Task">${options(TASKS, 'Any task')}</select><select class="box" id="family" aria-label="Language">${options(FAMILIES, 'Any language')}</select><select class="box" id="licence" aria-label="Licence">${options(LICENCE_GROUPS, 'Any licence')}</select>
    <button type="button" class="box" id="more" aria-expanded="false" aria-controls="ranges">More filters</button></div>
  </div>
  <div class="ranges" id="ranges" hidden></div>
  <div class="hides" id="hides"></div>
  <div id="view"></div>
</section>
<aside class="one red" id="one" aria-label="The tool you picked" aria-live="polite"></aside></div>`;

const rangeBox = (k) => {
  const r = RANGES[k], s = state.ranges[k] ?? { from: 0, to: r.n, data: false }, top = Math.max(...r.bars);
  return `<fieldset data-range="${k}"><legend>${r.name}</legend>
  <svg viewBox="0 0 ${r.n * 10} 44" preserveAspectRatio="none" aria-hidden="true">${r.bars.map((b, i) => `<rect x="${i * 10 + .8}" width="8.4" y="${44 - (b ? Math.max(2, (b / top) * 44) : 0)}" height="44" class="${i >= s.from && i < s.to ? 'in-range' : ''}"/>`).join('')}</svg>
  <div class="two"><input type="range" min="0" max="${r.n}" value="${s.from}" data-end="from" aria-label="${r.name}, lowest"><input type="range" min="0" max="${r.n}" value="${s.to}" data-end="to" aria-label="${r.name}, highest"></div>
  <p><output>${r.text(r.edges[s.from])} to ${r.text(r.edges[s.to])}</output>${r.known < TOOLS.length ? `<label><input type="checkbox" ${s.data ? 'checked' : ''}> Only the ${r.known} with data</label>` : ''}</p></fieldset>`;
};

// ------------------------------------------------------------------ Ranking

const mix = (row) => `<span class="mix">${KEYS.map((k, i) => (row.parts[i] > .2 ? `<i style="width:${row.parts[i].toFixed(2)}%;background:${MEASURES[k].colour}" data-part="${k}"></i>` : '')).join('')}</span>`;

const drawRanking = (box, rows) => {
  const before = Object.fromEntries($$('li[data-k]', box).map((li) => [li.dataset.k, li.offsetTop]));
  box.innerHTML = `<div class="line-up" aria-hidden="true"><span></span><span>Tool</span><span>Work in the past year</span><span>Score by measure</span><span>Score</span></div>
  <ol class="ranks">${rows.slice(0, limit).map((row) => `<li data-k="${row.t.slug}"><button type="button" data-pick="${row.t.slug}" aria-pressed="${row.t.slug === pick}"><span class="place">${row.place}</span><span class="name"><b>${esc(row.t.name)}</b> <span>${esc(row.t.owner)}</span></span>${lights(row.t)}${mix(row)}<span class="points">${row.score.toFixed(0)}</span></button></li>`).join('')}</ol>${rows.length > limit ? `<button type="button" class="btn quiet" id="rest">Show all ${rows.length}</button>` : ''}`;
  explain($('.ranks', box), (e) => {
    const part = e.target.closest('[data-part]');
    if (!part) return null;
    const row = rows.find(({ t }) => t.slug === part.closest('li').dataset.k), k = part.dataset.part;
    return `<b>${MEASURES[k].name}</b> adds ${row.parts[KEYS.indexOf(k)].toFixed(0)} of the ${row.score.toFixed(0)} points<br>${written(k, row.t)}`;
  });
  if (calm.matches) return;
  for (const li of $$('li[data-k]', box)) {
    const from = before[li.dataset.k];
    if (from != null && Math.abs(from - li.offsetTop) > 1 && Math.abs(from - li.offsetTop) < 3000) li.animate([{ transform: `translateY(${from - li.offsetTop}px)` }, { transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }
};

/** The red panel explains the score of the tool that is picked. */
const drawOne = (el, row) => {
  if (!row) { el.innerHTML = ''; return; }
  const { t, score, place } = row, busiest = Math.max(...t.weeks);
  el.innerHTML = `<div><h2><a href="#tool-${t.slug}">${esc(t.name)}</a></h2><p>${esc(about(t))}</p></div>
  <p class="score"><b class="fig">${score.toFixed(0)}</b><span>of 100 points</span><span>Place ${place} of ${TOOLS.length}</span></p>
  <ul class="why">${KEYS.map((k, i) => ({ k, w: state.weights[i] })).filter(({ k, w }) => w || !MEASURES[k].extra).map(({ k, w }) => `<li class="${w ? '' : 'none'}"><span>${MEASURES[k].name}</span><span class="track"><i style="width:${pointsOf(k, t)}%"></i></span><b>${written(k, t)}</b></li>`).join('')}</ul>
  <div class="go"><a class="btn" href="#tool-${t.slug}">Open profile</a>${compareButton(t.slug)}</div>
  <div class="wave">${area(t.weeks, { width: 600, height: 240 })}<p><span>${busiest ? `Busiest week: ${many(busiest, 'action')}` : t.tracked ? 'No work in the past year' : 'We cannot follow this repository'}</span><span>Year to ${day(site.end)}</span></p></div>`;
};

// ------------------------------------------------------------------ Table

const missing = (words) => `<span class="none">${words}</span>`;
const cell = (k) => (row) => { const v = MEASURES[k].value(row.t); return v == null ? missing('no data') : k === 'security' ? v.toFixed(1) : k === 'shared' ? Math.round(v * 100) : num(v); };
const COLUMNS = {
  score: { name: 'Score', value: (r) => r.score, html: (r) => `<b>${r.score.toFixed(0)}</b>`, csv: (r) => r.score.toFixed(1) },
  ...Object.fromEntries(['stars', 'contributors', 'maintainers', 'shared', 'forks', 'dependents', 'downloads', 'security', 'activity'].map((k) => [k, { name: MEASURES[k].name, title: MEASURES[k].says, value: (r) => MEASURES[k].value(r.t), html: cell(k), bar: k }])),
  tasks: { name: 'Task', text: true, value: (r) => r.t.tasks.map((k) => TASKS[k].name).join(', ') || null, html: (r) => r.t.tasks.map((k) => TASKS[k].name).join(', ') || missing('no label yet') },
  language: { name: 'Language', text: true, value: (r) => r.t.language, html: (r) => esc(r.t.language ?? '') || missing('not detected') },
  licence: { name: 'Licence', text: true, value: (r) => (r.t.licence ? licenceName(r.t) : null), html: (r) => (r.t.licence ? esc(licenceName(r.t)) : missing('none found')) },
  created: { name: 'Created', value: (r) => r.t.created, html: (r) => day(r.t.created) },
  updated: { name: 'Last change', value: (r) => r.t.updated, html: (r) => day(r.t.updated) },
  docs: { name: 'Documentation', text: true, value: (r) => r.t.docs, html: (r) => (r.t.docs ? `<a href="${esc(r.t.docs)}">Open</a>` : missing('none found')) },
};
const sorted = (rows) => {
  const value = sort.key === 'name' ? (r) => r.t.name.toLowerCase() : COLUMNS[sort.key].value;
  return [...rows].sort((a, b) => { const x = value(a), y = value(b); if (x == null || y == null) return (x == null) - (y == null); return (x < y ? -1 : x > y ? 1 : 0) * (sort.down ? -1 : 1); });
};
const drawTable = (box, rows) => {
  const head = (k, name, title = '') => `<th scope="col" aria-sort="${sort.key === k ? (sort.down ? 'descending' : 'ascending') : 'none'}" class="${COLUMNS[k]?.text || k === 'name' ? 'text' : ''}"><button type="button" data-sort="${k}" ${title ? `title="${esc(title)}"` : ''}>${name}</button></th>`;
  box.innerHTML = `<div class="scroll" tabindex="0" role="region" aria-label="Table of tools"><table><thead><tr>${head('name', 'Tool')}${Object.entries(COLUMNS).map(([k, c]) => head(k, c.name, c.title)).join('')}</tr></thead><tbody>${sorted(rows).map((r) => `<tr><th scope="row"><a href="#tool-${r.t.slug}">${esc(r.t.name)}</a></th>${Object.values(COLUMNS).map((c) => `<td class="${c.text ? 'text' : ''}"${c.bar ? ` style="--p:${pointsOf(c.bar, r.t).toFixed(0)}%"` : ''}>${c.html(r)}</td>`).join('')}</tr>`).join('')}</tbody></table></div><button type="button" class="btn quiet" id="copy">Copy the table as CSV</button>`;
};
const csv = (rows) => {
  const quote = (v) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s; };
  return [['Tool', 'Repository', ...Object.values(COLUMNS).map((c) => c.name)], ...sorted(rows).map((r) => [r.t.name, r.t.repo, ...Object.values(COLUMNS).map((c) => (c.csv ?? c.value)(r))])].map((line) => line.map(quote).join(',')).join('\n');
};

// ------------------------------------------------------------------ Plot

/** Tools that no other tool equals or beats on both measures. */
const front = (points) => points.filter((p) => !points.some((q) => q !== p && q.x >= p.x && q.y >= p.y && (q.x > p.x || q.y > p.y)));

const drawPlot = (box, rows) => {
  const mx = MEASURES[axes.x], my = MEASURES[axes.y];
  const points = rows.map(({ t }) => ({ t, x: mx.value(t), y: my.value(t) })).filter((p) => p.x != null && p.y != null);
  const best = front(points).sort((a, b) => a.x - b.x);
  const W = Math.max(300, box.clientWidth), H = Math.max(340, Math.min(W * .62, innerHeight - 310));
  const pad = { l: 46, r: W > 700 && best.length ? textWidth(best.at(-1).t.name, 12.5) + 16 : 16, t: 24, b: 30 }; // The last name stands on the right.
  const scale = (m, key, a, b) => {
    const top = Math.max(...points.map((p) => p[key]), m.log ? 1 : 0), f = m.log ? Math.log1p : (v) => v;
    const to = (v) => a + ((b - a) * f(v)) / f(top || 1);
    const ticks = m.log ? [0, 1, 10, 100, 1000, 10000, 100000].filter((v) => v <= top) : (top <= 1 ? [0, .25, .5, .75, 1] : [0, 2, 4, 6, 8, 10]).filter((v) => v <= top * 1.02);
    return { to, ticks };
  };
  const X = scale(mx, 'x', pad.l, W - pad.r), Y = scale(my, 'y', H - pad.b, pad.t), show = (m, v) => (m === MEASURES.shared ? Math.round(v * 100) : num(v));
  let line = '';
  best.forEach((p, i) => { const x = X.to(p.x), y = Y.to(p.y); line += i ? `V${y}H${x}` : `M${pad.l} ${y}H${x}`; if (i === best.length - 1) line += `V${H - pad.b}`; });
  // A label stands next to its point, where it covers no other label and no point of the front, and better no point
  // at all. A name that finds no such place is left to the tooltip.
  const around = (p, r) => ({ x: X.to(p.x) - r, y: Y.to(p.y) - r, w: 2 * r, h: 2 * r });
  const taken = best.map((p) => around(p, 7)), others = points.filter((p) => !best.includes(p)).map((p) => around(p, 4));
  const label = (p) => {
    const w = textWidth(p.t.name, 12.5), h = 15, x = X.to(p.x), y = Y.to(p.y);
    const spots = [[x + 9, y - 19], [x - 9 - w, y - 19], [x - w / 2, y - 24], [x + 9, y + 5], [x - 9 - w, y + 5], [x - w / 2, y + 10]];
    const free = (boxes) => ([a, b]) => a > pad.l && a + w < W && b > 0 && b + h < H - pad.b && !boxes.some((o) => a < o.x + o.w && a + w > o.x && b < o.y + o.h && b + h > o.y);
    const spot = spots.find(free([...taken, ...others])) ?? spots.find(free(taken));
    if (!spot) return '';
    taken.push({ x: spot[0], y: spot[1], w, h });
    return `<text class="best" x="${spot[0].toFixed(1)}" y="${(spot[1] + 12).toFixed(1)}">${esc(p.t.name)}</text>`;
  };
  const says = best.length > 1 ? [best.length < 6 ? list(best.map((p) => esc(p.t.name)).reverse()) : `${best.length} tools lie on the line`, 'No other tool is better than one of these on both measures.']
    : best.length ? [`${esc(best[0].t.name)} leads on both measures`, ''] : ['No tool in the list has both numbers', 'Choose another measure, or remove a filter.'];
  const choose = (id, name, now) => `<label>${name} <select class="box" id="${id}">${KEYS.map((k) => `<option value="${k}" ${k === now ? 'selected' : ''}>${MEASURES[k].name}</option>`).join('')}</select></label>`;
  box.innerHTML = `<div class="plot"><div class="axes">${choose('y', 'Vertical', axes.y)}${choose('x', 'Horizontal', axes.x)}</div>
  <h2>${says[0]}</h2>
  <p>${says[1]} ${rows.length - points.length ? `${many(rows.length - points.length, 'tool')} in your list ${rows.length - points.length === 1 ? 'has' : 'have'} no data for one of the two.` : ''}</p>
  <svg id="dots" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${my.name} against ${mx.name}. The front: ${esc(best.map((p) => p.t.name).join(', '))}.">
  ${Y.ticks.map((v) => `<path class="grid" d="M${pad.l} ${Y.to(v)}H${W - pad.r}"/><text x="${pad.l - 8}" y="${Y.to(v) + 4}" text-anchor="end">${show(my, v)}</text>`).join('')}${X.ticks.map((v) => `<text x="${X.to(v)}" y="${H - pad.b + 20}" text-anchor="middle">${show(mx, v)}</text>`).join('')}
  <path class="front-line" d="${line}"/>${points.map((p) => `<circle cx="${X.to(p.x).toFixed(1)}" cy="${Y.to(p.y).toFixed(1)}" r="${best.includes(p) ? 5.5 : 4}" class="${best.includes(p) ? 'best' : ''}" data-tool="${p.t.slug}"/>`).join('')}${best.map(label).join('')}<circle class="ring" r="9" hidden/></svg>
  ${mx.log || my.log ? '<p>The scale of large numbers is logarithmic. The table shows the exact values.</p>' : '<p>The table shows the exact values.</p>'}</div>`;
  const svg = $('#dots', box), ring = $('.ring', svg);
  let near = null;
  explain(svg, (e) => {
    const b = svg.getBoundingClientRect(), k = W / b.width, x = (e.clientX - b.x) * k, y = (e.clientY - b.y) * k;
    near = points.reduce((m, p) => { const d = Math.hypot(X.to(p.x) - x, Y.to(p.y) - y); return d < m.d ? { d, p } : m; }, { d: 34, p: null }).p;
    ring.toggleAttribute('hidden', !near); svg.style.cursor = near ? 'pointer' : '';
    if (!near) return null;
    ring.setAttribute('cx', X.to(near.x)); ring.setAttribute('cy', Y.to(near.y));
    return `<b>${esc(near.t.name)}</b><div class="kv"><span>${my.name}</span><span>${written(axes.y, near.t)}</span><span>${mx.name}</span><span>${written(axes.x, near.t)}</span></div>`;
  }, () => ring.setAttribute('hidden', ''));
  opens(svg, () => near?.t.slug);
};

// ------------------------------------------------------------------ Everything together

export const title = () => 'Tools';

export const show = (main, rest, replace) => {
  fromAddress(rest);
  limit = PAGE;
  main.innerHTML = page();
  const view = $('#view', main), one = $('#one', main), ranges = $('#ranges', main);
  let rows = [];

  const drawRanges = () => { ranges.innerHTML = `${Object.keys(RANGES).map(rangeBox).join('')}<button type="button" class="btn quiet" id="clear">Clear these filters</button>`; };
  const draw = () => {
    rows = ranked().rows;
    if (!rows.some(({ t }) => t.slug === pick)) pick = rows[0]?.t.slug ?? '';
    main.firstElementChild.dataset.view = state.view;
    if (!rows.length) view.innerHTML = '<div class="empty"><h2>No tool matches these filters</h2><p>Remove a filter, or search for a shorter name.</p><button type="button" class="btn" id="reset">Clear all filters</button></div>';
    else ({ ranking: drawRanking, table: drawTable, plot: drawPlot })[state.view](view, rows);
    drawOne(one, rows.find(({ t }) => t.slug === pick));

    const preset = presetOf(state.weights);
    $('#says', main).textContent = preset ? PRESETS[preset].says : 'Your own mix.';
    $$('[data-preset]', main).forEach((b) => b.setAttribute('aria-pressed', b.dataset.preset === preset));
    $$('[data-dial]', main).forEach((input) => { const i = +input.dataset.dial; input.value = state.weights[i]; input.style.setProperty('--at', `${state.weights[i] * 20}%`); $(`#word-${KEYS[i]}`, main).textContent = WORDS[state.weights[i]]; input.setAttribute('aria-valuetext', WORDS[state.weights[i]]); });
    $$('[data-view]', main).forEach((b) => { if (b.tagName === 'BUTTON') b.setAttribute('aria-pressed', b.dataset.view === state.view); });
    for (const k of ['task', 'family', 'licence']) { $(`#${k}`, main).value = state[k]; $(`#${k}`, main).classList.toggle('set', !!state[k]); }
    $('#more', main).textContent = nFilters() ? `More filters (${nFilters()})` : 'More filters';
    $('#more', main).classList.toggle('set', nFilters() > 0);
    $('#n', main).textContent = `${rows.length} of ${TOOLS.length} tools`;
    const paid = TOOLS.filter((t) => t.paid && wanted(t)).length, bare = TOOLS.filter((t) => t.licenceGroup === 'none' && wanted(t)).length;
    const hide = (key, n, words) => (n ? `<button type="button" data-hide="${key}" aria-pressed="${!state[key]}"><i></i>${n} ${words}</button>` : '');
    const switches = hide('paid', paid, paid === 1 ? 'that needs paid software' : 'that need paid software') + hide('unlicensed', bare, 'without a licence');
    $('#hides', main).innerHTML = switches && `<span>Hide</span>${switches}`;
    toAddress(replace);
  };
  const set = (changes) => { state = { ...state, ...changes }; limit = PAGE; draw(); };

  if (state.weights.slice(5).some(Boolean)) $('#extra', main).open = true;
  $('#q', main).value = state.q;
  watch($('.rail', main));
  drawRanges();
  draw();

  main.firstElementChild.addEventListener('input', (e) => {
    const { dial: d } = e.target.dataset;
    if (d != null) set({ weights: state.weights.map((w, i) => (i === +d ? +e.target.value : w)) });
    if (e.target.id === 'q') set({ q: e.target.value.trim().toLowerCase() });
    const box = e.target.closest('[data-range]');
    if (box) {
      const k = box.dataset.range, r = RANGES[k], [from, to] = $$('[data-end]', box).map((i) => +i.value), data = !!$('[type=checkbox]', box)?.checked;
      const next = { from: Math.min(from, to), to: Math.max(from, to), data };
      const all = { ...state.ranges, [k]: next };
      if (next.from === 0 && next.to === r.n && !data) delete all[k];
      set({ ranges: all });
      $('output', box).textContent = `${r.text(r.edges[next.from])} to ${r.text(r.edges[next.to])}`;
      $$('rect', box).forEach((bar, i) => bar.classList.toggle('in-range', i >= next.from && i < next.to));
    }
  });
  main.firstElementChild.addEventListener('change', (e) => {
    const { id, value } = e.target;
    if (['task', 'family', 'licence'].includes(id)) set({ [id]: value, unlicensed: state.unlicensed || value === 'none' });
    if (id === 'x' || id === 'y') { axes = { ...axes, [id]: value }; draw(); $(`#${id}`, main).focus(); }
  });
  main.firstElementChild.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const { preset, view: to, hide, pick: slug, sort: key } = b.dataset;
    if (preset) { set({ weights: PRESETS[preset].weights }); if (PRESETS[preset].weights.slice(5).some(Boolean)) $('#extra', main).open = true; }
    if (to) set({ view: to });
    if (hide) { set({ [hide]: !state[hide] }); $(`[data-hide="${hide}"]`, main)?.focus(); }
    if (slug) { pick = slug; $$('[data-pick]', main).forEach((x) => x.setAttribute('aria-pressed', x === b)); if (getComputedStyle(one).display === 'none') location.hash = `tool-${slug}`; else drawOne(one, rows.find(({ t }) => t.slug === slug)); }
    if (key) { sort = { key, down: sort.key === key ? !sort.down : !(key === 'name' || COLUMNS[key].text) }; draw(); $(`[data-sort="${key}"]`, main).focus(); }
    if (b.id === 'rest') { limit = Infinity; draw(); }
    if (b.id === 'more') { ranges.hidden = !ranges.hidden; b.setAttribute('aria-expanded', !ranges.hidden); }
    if (b.id === 'clear') { set({ ranges: {} }); drawRanges(); }
    if (b.id === 'reset') { set({ q: '', task: '', family: '', licence: '', ranges: {}, paid: true, unlicensed: true }); $('#q', main).value = ''; drawRanges(); }
    if (b.id === 'copy') {
      const text = csv(rows);
      try { await navigator.clipboard.writeText(text); b.textContent = `Copied ${many(rows.length, 'row')}`; } catch { const area = Object.assign(document.createElement('textarea'), { value: text, readOnly: true, className: 'csv' }); b.replaceWith(area); area.select(); }
    }
  });
  view.addEventListener('keydown', (e) => { const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]; const li = step && e.target.closest('li[data-k]'); if (li) { const to = step > 0 ? li.nextElementSibling : li.previousElementSibling; if (to) { e.preventDefault(); to.firstElementChild.focus(); to.firstElementChild.click(); } } });
  let wide = view.clientWidth;
  const sizes = new ResizeObserver(() => { if (state.view === 'plot' && rows.length && Math.abs(view.clientWidth - wide) > 4) { wide = view.clientWidth; drawPlot(view, rows); } });
  sizes.observe(view);
  return () => sizes.disconnect();
};
