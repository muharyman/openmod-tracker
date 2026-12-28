// SPDX-FileCopyrightText: openmod-tracker contributors
//
// SPDX-License-Identifier: MIT

// Charts that more than one page draws. Each returns markup; `watch` adds the tooltips to all of them at once.

import { addMonths, esc, explain, monthShort, num, percent, round, sum } from './ui.js';
import { TOOLS } from './data.js';
import { MEASURES } from './score.js';

/** The four kinds of work, in fixed order and colour. Comments and reviews count as one kind. */
export const KINDS = [
  { key: 'commits', name: 'Commits', colour: 'var(--m-1)' },
  { key: 'pulls', name: 'Pull requests', colour: 'var(--m-2)' },
  { key: 'issues', name: 'Issues', colour: 'var(--m-4)' },
  { key: 'talk', name: 'Comments and reviews', colour: 'var(--m-5)' },
];

export const legend = (items) => `<ul class="legend">${items.map(({ name, colour }) => `<li><i style="background:${colour}"></i>${name}</li>`).join('')}</ul>`;

/** A choice between a few views. Each button carries `data-<what>`. */
export const choice = (what, label, items, now) => `<div class="seg" role="group" aria-label="${label}">${Object.entries(items).map(([k, name]) => `<button type="button" data-${what}="${k}" aria-pressed="${k === now}">${name}</button>`).join('')}</div>`;
export const press = (root, what, now) => root.querySelectorAll(`[data-${what}]`).forEach((b) => b.setAttribute('aria-pressed', b.dataset[what] === now));

/** A filled wave through the values, each in the middle of its share of the width. It fills the width it gets. */
export const area = (values, { width = 600, height = 180, top = Math.max(1, ...values) } = {}) => {
  const p = values.map((v, i) => [((i + .5) / values.length) * width, height - 2 - (v / top) * (height - 10)]);
  const d = p.reduce((path, [x, y], i) => { if (!i) return `M-9 ${round(y)}H${round(x)}`; const [a, b] = p[i - 1], m = round((a + x) / 2); return `${path}C${m} ${round(b)} ${m} ${round(y)} ${round(x)} ${round(y)}`; }, '');
  return `<svg class="area" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-hidden="true"><path d="${d}H${width + 9}V${height}H-9Z"/></svg>`;
};

/** The 26 windows of a tower in one row: two weeks each, lit when people worked on the tool. */
export const lights = (t) => {
  let on = '', off = '';
  t.lights.forEach((v, i) => { const d = `M${i * 7} 0h5v12h-5z`; if (v) on += d; else off += d; });
  return `<svg class="lights" viewBox="0 0 180 12" width="180" height="12" aria-hidden="true"><path class="off" d="${off}"/><path class="on" d="${on}"/></svg>`;
};

// ------------------------------------------------------------------ Bars over time

let made = 0;
const drawn = new Map();
/** Drop the data behind the tooltips when a page goes away. */
export const forget = () => drawn.clear();

/**
 * Bars for a series of values, such as one per month.
 *
 * `label(i)` and `text(v)` write the tooltip. `marks` lists the bars that get a label below, as [index, name].
 * `part` marks the last bar as not yet complete. `top` sets a scale that several charts share.
 */
export const bars = (values, { label, text, says, marks = [], tall = 120, top = Math.max(1, ...values), part = false, colour = 'var(--m-1)' }) => {
  const id = `chart-${made += 1}`, n = values.length, gap = n > 90 ? .1 : n > 40 ? .16 : .2;
  drawn.set(id, { values, label, text });
  const bar = (v, i) => (v ? `M${round(i + gap / 2, 2)} 100V${round(100 - Math.max(1.4, (v / top) * 98), 2)}h${round(1 - gap, 2)}V100z` : '');
  const all = values.map(bar), last = part ? all.pop() : '';
  return `<div class="bars" id="${id}" role="img" aria-label="${esc(says)}" style="--c:${colour}"><svg viewBox="0 0 ${n} 100" preserveAspectRatio="none" style="height:${tall}px" aria-hidden="true"><rect class="hover" width="1" height="100" hidden/><path class="fill" d="${all.join('')}"/><path class="fill part" d="${last}"/></svg>${marks.length ? `<div class="when" aria-hidden="true">${marks.map(([i, name]) => `<span style="left:${round(((i + .5) / n) * 100)}%" class="${i < n * .08 ? 'start' : i > n * .95 - 1 ? 'end' : ''}">${name}</span>`).join('')}</div>` : ''}</div>`;
};
/** Labels below monthly bars: months for one year, years for more. */
export const monthMarks = (start, n) => {
  const all = Array.from({ length: n }, (_, i) => [i, addMonths(start, i)]);
  if (n <= 14) return all.filter(([i]) => (n - 1 - i) % 3 === 0).map(([i, m]) => [i, monthShort(m)]);
  const years = all.filter(([, m]) => m.endsWith('-01')), step = Math.ceil(years.length / 6);
  return years.filter((_, j) => (years.length - 1 - j) % step === 0).map(([i, m]) => [i, m.slice(0, 4)]);
};

const readBars = (e) => {
  const box = e.target.closest('.bars'), chart = box && drawn.get(box.id);
  if (!chart) return null;
  const b = box.firstElementChild.getBoundingClientRect(), n = chart.values.length, i = Math.max(0, Math.min(n - 1, Math.floor(((e.clientX - b.x) / b.width) * n))), hover = box.querySelector('.hover');
  hover.removeAttribute('hidden');
  hover.setAttribute('x', i);
  return `<b>${chart.label(i)}</b><br>${chart.text(chart.values[i])}`;
};

// ------------------------------------------------------------------ Horizontal bars

/**
 * One bar per row. A row is { name, value } or, for a bar in parts, { name, values }.
 * `kinds` gives the name and colour of each part, `text(row)` the label at the end.
 */
export const rows = (items, { text = (r) => num(r.value), kinds = null, top = null, cls = '' } = {}) => {
  const total = (r) => (r.values ? sum(r.values) : r.value), most = top ?? Math.max(1, ...items.map(total));
  const tip = (r) => (kinds ? `${r.name}\n${kinds.map((k, i) => `${k.name}: ${num(r.values[i])}`).join('\n')}` : r.tip ?? '');
  return `<ol class="hbars ${cls}">${items.map((r) => `<li ${tip(r) ? `data-tip="${esc(tip(r))}"` : ''}><span>${r.href ? `<a href="${r.href}">${esc(r.name)}</a>` : esc(r.name)}</span><span class="run">${(r.values ?? [r.value]).map((v, i) => (v ? `<i style="width:${round((v / most) * 100, 2)}%${kinds ? `;background:${kinds[i].colour}` : ''}"></i>` : '')).join('')}</span><b>${text(r)}</b></li>`).join('')}</ol>`;
};

/** Two spreads side by side as shares: this tool next to all tools. */
export const spread = (mine, all, names) => {
  const share = (s) => s.bins.map((v) => v / s.n), a = share(mine), b = share(all), top = Math.max(...a, ...b);
  return `<div class="spread">${names.map((name, i) => `<div data-tip="${esc(`${name}\nThis tool: ${percent(a[i])}\nAll tools: ${percent(b[i])}`)}"><span class="pair"><i class="mine" style="height:${round((a[i] / top) * 100)}%"></i><i class="all" style="height:${round((b[i] / top) * 100)}%"></i></span><small>${name}</small></div>`).join('')}</div>`;
};

// ------------------------------------------------------------------ All tools on one line

const lines = Object.fromEntries(Object.entries(MEASURES).map(([key, m]) => {
  const all = TOOLS.map((t) => ({ t, v: m.value(t) })).filter((p) => p.v != null).sort((a, b) => a.v - b.v), most = all.at(-1), f = m.log ? Math.log1p : (v) => v;
  return [key, all.map((p) => ({ ...p, at: (f(p.v) / (f(most.v) || 1)) * 100 }))];
}));

/**
 * One thin tick per tool on one measure, from the least to the most. `mine` lists the tools to point out,
 * each with a colour and, if `named`, with its value on top. `ends` writes the least and the most below the line.
 */
export const strip = (key, mine, { named = false, ends = true } = {}) => {
  const m = MEASURES[key], all = lines[key], most = all.at(-1), marks = mine.map(({ t, colour }) => ({ t, colour, p: all.find((p) => p.t === t) })).filter(({ p }) => p);
  if (!all.length) return '';
  return `<div class="strip" data-strip="${key}"><svg viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true"><path vector-effect="non-scaling-stroke" d="${all.map((p) => `M${round(p.at, 2)} 0V10`).join('')}"/></svg>${marks.map(({ colour, p }) => `<b style="left:${round(p.at, 2)}%;--c:${colour}" class="${p.at < 14 ? 'start' : p.at > 82 ? 'end' : ''}">${named ? `<span>${m.text(p.v)}</span>` : ''}</b>`).join('')}${ends ? `<p><span>${m.name}: ${m.text(all[0].v)}</span><span>${marks.some(({ p }) => p === most) && named ? 'the most of all' : `${esc(most.t.name)}: ${m.text(most.v)}`}</span></p>` : ''}</div>`;
};
const readStrip = (e) => {
  const box = e.target.closest('.strip');
  if (!box) return null;
  const { key = box.dataset.strip } = {}, b = box.firstElementChild.getBoundingClientRect(), at = ((e.clientX - b.x) / b.width) * 100;
  if (e.clientY > b.bottom + 4) return null;
  const near = lines[key].reduce((m, p) => (Math.abs(p.at - at) < Math.abs(m.at - at) ? p : m));
  return `<b>${esc(near.t.name)}</b><br>${MEASURES[key].text(near.v)}`;
};

// ------------------------------------------------------------------ Tooltips

/** Elements with `data-tip` show its lines, the first one in bold. */
const readLines = (e) => {
  const el = e.target.closest('[data-tip]');
  if (!el) return null;
  const [head, ...more] = el.dataset.tip.split('\n');
  return `<b>${esc(head)}</b>${more.map((line) => `<br>${esc(line)}`).join('')}`;
};

/**
 * One tooltip for every chart inside `root`. Extra readers get the event and return markup, or nothing.
 * They hear about every move, also when the pointer leaves, so that they can take away what they marked.
 */
export const watch = (root, ...extra) => {
  const clear = () => root.querySelectorAll('.bars .hover:not([hidden])').forEach((r) => r.setAttribute('hidden', ''));
  const read = (e) => { clear(); return [readBars, readStrip, readLines, ...extra].map((reader) => reader(e)).find(Boolean); };
  explain(root, read, () => read({ target: root }));
};
