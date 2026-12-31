// SPDX-FileCopyrightText: openmod-tracker contributors
//
// SPDX-License-Identifier: MIT

// The list of tools behind every chart and table of the home page: which tools it holds, in which order, their score,
// and the one tool that all charts point out. One change here redraws all of them, so their numbers always agree.

import { $, $$, esc, month, num, round, sum } from './ui.js';
import { ALL, BY, FAMILIES, KEYS, LICENCE_GROUPS, MEASURES, pointsOf, PRESETS, TASKS, TOOLS } from './data.js';
import { short } from './plots.js';
import { combobox, field } from './pick.js';

const FRESH = () => ({ q: '', tasks: [], languages: [], licences: [], docs: [], ranges: {}, paid: false, unlicensed: false });
/** `mine` is the tool that the charts point out, for somebody who looks after a tool or wants to know one better. */
export const state = { ...FRESH(), sort: { key: 'stars', down: true }, scored: false, weights: PRESETS.balanced.weights, by: 'place', mine: null };
try { state.mine = BY[localStorage.getItem('mine')]?.slug ?? null; } catch { /* Then no tool is pointed out. */ }

const ears = new Set();
/** Hear about every change of the list. Returns a function that stops it. */
export const hear = (ear) => { ears.add(ear); return () => ears.delete(ear); };
export const set = (changes) => { Object.assign(state, changes); found = null; if ('weights' in changes || 'by' in changes) scores = null; ears.forEach((ear) => ear(changes)); };
export const clear = () => set(FRESH());

// ------------------------------------------------------------------ The score

const spans = Object.fromEntries(KEYS.map((k) => { const all = TOOLS.map(MEASURES[k].value).filter((v) => v != null); return [k, [Math.min(...all), Math.max(...all)]]; }));
/** 0 to 100 points for one measure: for the place among all tools, or for the share of the highest value. No data gives no points. */
const pointsFor = (k, t) => {
  if (state.by === 'place') return pointsOf(k, t);
  const v = MEASURES[k].value(t), [least, most] = spans[k];
  return v == null ? 0 : ((v - least) / (most - least)) * 100;
};
/** What each measure adds to the score of a tool. The parts add up to the score. */
export const partsOf = (t) => { const all = sum(state.weights) || 1; return KEYS.map((k, i) => (pointsFor(k, t) * state.weights[i]) / all); };
let scores = null;
const score = (t) => (scores ??= Object.fromEntries(TOOLS.map((u) => [u.slug, sum(partsOf(u))])))[t.slug];

// ------------------------------------------------------------------ The columns, each with an axis

/**
 * Every number has one axis, which its bars, its histogram and its filter share. `at` gives the place of a value from
 * 0 to 100, `edges` cut the axis into the steps of the filter, and `ticks` are the values to write below it.
 */
const axis = (name, unit, value, { log = false, whole = false, from = 0, to = null, ticks, show = short, text = num, says = '', dot = false } = {}) => {
  const all = TOOLS.map(value).filter((v) => v != null), most = to ?? Math.max(...all), g = log ? Math.log1p : (v) => v, a = g(from), b = g(most);
  const at = (v) => ((g(v) - a) / (b - a)) * 100, back = (p) => { const v = a + ((b - a) * p) / 100; return log ? Math.expm1(v) : v; };
  const n = whole ? most : 20, edges = Array.from({ length: n + 1 }, (_, i) => { const v = back((i / n) * 100); return log || whole || most > 30 ? Math.round(v) : round(v, 2); });
  let last = -99;
  const marks = (ticks ?? [0, 1, 10, 100, 1000, 1e4, 1e5]).filter((v) => v >= from && v <= most && at(v) - last >= 20 && (last = at(v), true));
  return { name, unit, value, at, edges, n, log, whole, ticks: marks.map((v) => [at(v), show(v)]), show, text, says, dot, known: all.length, top: most };
};
const year = (d) => +d.slice(0, 4) + (d.slice(5, 7) - 1) / 12, years = { ticks: [1995, 2000, 2005, 2010, 2015, 2020, 2025], show: String, text: (v) => String(Math.floor(v)), dot: true };
const UNITS = { activity: 'last 26 weeks', stars: 'GitHub, GitLab', contributors: 'since the start', downloads: 'last month', security: '0 to 10', shared: '0 to 100', maintainers: 'recently active', dependents: 'other repositories', forks: 'copies', carriers: 'past year', commits: 'past year', people: 'past year', organisations: 'on profiles', countries: 'on profiles' };
const first = (value) => Math.floor(Math.min(...TOOLS.map(value)));
export const AXES = {
  ...Object.fromEntries(Object.entries(ALL).map(([k, m]) => { return [k, axis(m.name, UNITS[k], m.value, { log: m.log, whole: m.whole, says: m.says, ...(k === 'carriers' ? { ticks: [0, 2, 4, 6] } : k === 'security' ? { to: 10, ticks: [0, 5, 10], text: (v) => v.toFixed(1) } : k === 'shared' ? { to: 1, ticks: [0, .5, 1], show: (v) => String(Math.round(v * 100)), text: (v) => String(Math.round(v * 100)) } : {}) })]; })),
  created: axis('Created', 'first published', (t) => year(t.created), { ...years, from: first((t) => year(t.created)), to: 2027, ticks: [2010, 2020] }),
  updated: axis('Last change', 'in the repository', (t) => year(t.updated), { ...years, from: first((t) => year(t.updated)), to: 2027, ticks: [2015, 2025] }),
};
AXES.score = axis('Score', 'your weights', score, { to: 100, ticks: [0, 50, 100], says: 'The weighted average of the points for each measure, from 0 to 100' });
/** The numbers by the question that they answer. The table, the filters and the menus of the plots keep this order. */
export const GROUPS = {
  popular: { name: 'Popularity', keys: ['stars', 'downloads', 'forks', 'dependents'] },
  maintained: { name: 'Maintenance', keys: ['carriers', 'commits', 'activity', 'maintainers', 'shared', 'security'] },
  community: { name: 'Community', keys: ['contributors', 'people', 'organisations', 'countries'] },
  dates: { name: 'Dates', keys: ['created', 'updated'] },
};
export const NUMBERS = Object.values(GROUPS).flatMap((g) => g.keys);
/** What a chart can show: the measures, and the score as soon as someone sets one. */
export const shown = () => [...(state.scored ? ['score'] : []), ...NUMBERS.filter((k) => ALL[k])];
/** The choices of a menu that picks a number, under the names of their groups. */
export const options = (now) => `${state.scored ? `<option value="score" ${now === 'score' ? 'selected' : ''}>Score, your weights</option>` : ''}${Object.values(GROUPS).slice(0, 3).map((g) => `<optgroup label="${g.name}">${g.keys.map((k) => `<option value="${k}" ${k === now ? 'selected' : ''}>${AXES[k].name}${/^(last|past)/.test(AXES[k].unit) ? `, ${AXES[k].unit}` : ''}</option>`).join('')}</optgroup>`).join('')}`;
/** What stands instead of a number that we do not have. */
export const missing = (k, t) => (k === 'carriers' && t.tracked ? (t.year.commits ? 'no names' : 'no commits') : 'no data');
/** The full sentence for a tooltip, such as "2,146 stars". */
export const says = (k, t) => { const v = AXES[k].value(t); return v == null ? `${AXES[k].name}: ${missing(k, t)}` : k === 'score' ? `Score: ${v.toFixed(0)} of 100` : k === 'created' ? `Created in ${month(t.created)}` : k === 'updated' ? `Last change in ${month(t.updated)}` : k === 'security' || k === 'shared' ? `${AXES[k].name}: ${ALL[k].text(v)}` : ALL[k].text(v); };

// ------------------------------------------------------------------ The filters

const languages = {};
for (const t of TOOLS) languages[t.language ?? 'none'] = (languages[t.language ?? 'none'] ?? 0) + 1;
export const LANGUAGES = Object.fromEntries(Object.keys(languages).sort((a, b) => (a === 'none') - (b === 'none') || languages[b] - languages[a]).map((k) => [k, k === 'none' ? 'Not detected' : k]));
export const inFamily = (family) => [...new Set(TOOLS.filter((t) => t.family === family).map((t) => t.language ?? 'none'))];

/** The lists that people filter by. `of` gives the entries of a tool. */
export const KINDS = {
  tasks: { name: 'Task', items: { ...Object.fromEntries(Object.entries(TASKS).map(([k, v]) => [k, v.name])), none: 'No label yet' }, of: (t) => (t.tasks.length ? t.tasks : ['none']) },
  languages: { name: 'Language', items: LANGUAGES, of: (t) => [t.language ?? 'none'] },
  licences: { name: 'Licence', items: Object.fromEntries(Object.entries(LICENCE_GROUPS).map(([k, v]) => [k, v.name])), of: (t) => [t.licenceGroup] },
  docs: { name: 'Docs', items: { yes: 'With docs', none: 'No docs found' }, of: (t) => [t.docs ? 'yes' : 'none'] },
};
const inside = (t) => Object.entries(state.ranges).every(([k, { from, to, data }]) => {
  const a = AXES[k], v = a.value(t);
  if (v == null) return !data && from === 0 && to === a.n;
  return (a.whole ? v > a.edges[from] : v >= a.edges[from] - 1e-9) && (to === a.n || v <= a.edges[to] + 1e-9);
});
const allowed = (t) => (state.paid || !t.paid) && (state.unlicensed || t.licenceGroup !== 'none');
const passes = (t, but = null) => (!state.q || t.search.includes(state.q)) && Object.entries(KINDS).every(([k, { of }]) => k === but || !state[k].length || of(t).some((v) => state[k].includes(v))) && inside(t);

let found = null;
/** The tools in the list, in its order. A tool without the number comes last. */
export const tools = () => {
  if (found) return found;
  const { key, down } = state.sort, read = key === 'name' ? (t) => t.name.toLowerCase() : AXES[key].value;
  found = TOOLS.filter((t) => passes(t) && allowed(t)).sort((a, b) => { const x = read(a), y = read(b); if (x == null || y == null) return (x == null) - (y == null); return (x < y ? -1 : x > y ? 1 : 0) * (down ? -1 : 1) || b.stars - a.stars; });
  return found;
};
/** The tools of the list that have a number, the highest first. Tools with the same bus factor stand in the order of their commits. */
export const topBy = (k) => { const tie = k === 'carriers' ? (t) => t.year.commits : (t) => t.stars; return tools().map((t) => ({ t, v: AXES[k].value(t) })).filter(({ v }) => v != null).sort((a, b) => b.v - a.v || tie(b.t) - tie(a.t)); };
/** The place of a tool in the list on one number, as { place, of }, or null without the number. */
export const placeIn = (k, t) => { const v = AXES[k].value(t), all = topBy(k); return v == null ? null : { place: all.filter((x) => x.v > v).length + 1, of: all.length }; };
/** The tool that the charts point out, unless a filter hides it. */
export const mine = () => (state.mine ? tools().find((t) => t.slug === state.mine) ?? null : null);
export const point = (slug) => { try { if (slug) localStorage.setItem('mine', slug); else localStorage.removeItem('mine'); } catch { /* It lasts until the page closes. */ } set({ mine: slug }); };
/** How many tools an entry of a filter would show, with all other filters as they are. */
export const countOf = (kind, value) => TOOLS.filter((t) => passes(t, kind) && (state.unlicensed || t.licenceGroup !== 'none' || (kind === 'licences' && value === 'none')) && (state.paid || !t.paid || (kind === 'languages' && value === t.language)) && KINDS[kind].of(t).includes(value)).length;
export const kept = (key) => TOOLS.filter((t) => passes(t) && (key === 'paid' ? t.paid : t.licenceGroup === 'none')).length;
export const filtered = () => !!state.q || Object.keys(KINDS).some((k) => state[k].length) || Object.keys(state.ranges).length > 0 || state.paid || state.unlicensed;

/** Pick or drop an entry. Someone who asks for a paid language or for tools without a licence also wants to see them. */
export const toggle = (kind, values) => {
  const on = values.every((v) => state[kind].includes(v)), next = on ? state[kind].filter((v) => !values.includes(v)) : [...new Set([...state[kind], ...values])];
  const paid = kind === 'languages' && !on && values.some((v) => TOOLS.some((t) => t.paid && t.language === v));
  set({ [kind]: next, ...(paid ? { paid: true } : {}), ...(kind === 'licences' && !on && values.includes('none') ? { unlicensed: true } : {}) });
};
export const setRange = (k, from, to, data) => {
  const { n } = AXES[k], low = Math.min(from, to, n - 1), high = Math.max(from, to, low + 1), ranges = { ...state.ranges, [k]: { from: low, to: high, data } };
  if (low === 0 && high === n && !data) delete ranges[k];
  set({ ranges });
};

/** Words from an address such as #tools-power-flow--safe. The other pages link here with them. */
export const fromAddress = (rest) => {
  const next = {};
  for (const word of rest.split('--')) {
    if (Object.hasOwn(TASKS, word)) next.tasks = [word];
    else if (Object.hasOwn(FAMILIES, word)) next.languages = inFamily(word);
    else if (Object.hasOwn(LICENCE_GROUPS, word)) next.licences = [word];
    else if (PRESETS[word]) Object.assign(next, { weights: PRESETS[word].weights, scored: true, sort: { key: 'score', down: true } });
  }
  if (next.licences?.includes('none')) next.unlicensed = true;
  if (next.languages?.includes('GAMS')) next.paid = true;
  if (Object.keys(next).length) set({ ...FRESH(), ...next });
  return next;
};

// ------------------------------------------------------------------ The panel that opens next to a button

const pop = $('#pop');
let owner = null, redraw = null;
export const closePop = () => { if (!owner) return; try { pop.hidePopover(); } catch { /* It is closed already. */ } owner.setAttribute('aria-expanded', 'false'); owner = null; redraw = null; };
/** Open a panel below `button`. `html` writes what is in it; `listen` hears its inputs, and may call for a fresh panel. */
export const openPop = (button, html, { cls = '', label = '', again = null } = {}) => {
  const same = owner && (owner === button || (owner.dataset.menu && owner.dataset.menu === button.dataset.menu) || (owner.dataset.range && owner.dataset.range === button.dataset.range));
  closePop();
  if (same) return;
  owner = button; redraw = again;
  pop.className = cls;
  pop.setAttribute('aria-label', label);
  pop.innerHTML = `<p class="sheet-head"><b>${esc(label)}</b><button type="button" class="link" data-shut>Done</button></p><div class="in">${html}</div>`;
  button.setAttribute('aria-expanded', 'true');
  pop.showPopover();
  place(button.getBoundingClientRect());
  $('.in :is(input, button, a)', pop)?.focus({ preventScroll: true });
};
const place = (b) => {
  if (innerWidth <= 700) { pop.style.cssText = ''; return; } // On a phone it is a sheet at the bottom.
  const { offsetWidth: w, offsetHeight: h } = pop, below = innerHeight - b.bottom - 12;
  pop.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, b.left))}px`;
  pop.style.top = `${h <= below || below > b.top ? b.bottom + 4 : Math.max(8, b.top - h - 4)}px`;
};
document.addEventListener('pointerdown', (e) => { if (owner && !pop.contains(e.target) && !owner.contains(e.target)) closePop(); }, true);
addEventListener('keydown', (e) => { if (e.key === 'Escape' && owner) { const b = owner; closePop(); if (b.isConnected) b.focus(); } });
addEventListener('hashchange', closePop);
addEventListener('scroll', () => { if (innerWidth > 700) closePop(); }, { passive: true });

const boxes = (kind) => Object.entries(KINDS[kind].items).map(([k, name]) => `<label class="tick"><input type="checkbox" data-kind="${kind}" value="${esc(k)}" ${state[kind].includes(k) ? 'checked' : ''}><span>${esc(name)}</span><small data-count="${esc(k)}">${countOf(kind, k)}</small></label>`).join('');
export const openMenu = (button, kind) => openPop(button, `<div class="ticks">${boxes(kind)}</div>`, { cls: 'pop-menu', label: `Filter by ${KINDS[kind].name.toLowerCase()}`, again: () => $$('[data-count]', pop).forEach((el) => { el.textContent = countOf(kind, el.dataset.count); }) });

/** The histogram of a number, for the tools that pass all other filters. The steps that the filter leaves out are grey. */
export const histogram = (k, tall = 24) => {
  const a = AXES[k], bins = Array(a.n).fill(0), r = state.ranges[k], gap = a.n > 10 ? .75 : .35;
  for (const t of TOOLS) { const v = a.value(t), i = (a.at(v) / 100) * a.n; if (v != null && allowed(t)) bins[Math.min(a.n - 1, Math.max(0, a.whole ? Math.ceil(i - 1e-9) - 1 : Math.floor(i)))] += 1; }
  const most = Math.max(...bins, 1);
  return `<svg class="histogram ${r ? 'cut' : ''}" viewBox="0 0 ${a.n * 10} ${tall}" preserveAspectRatio="none" aria-hidden="true">${bins.map((n, i) => (n ? `<rect x="${i * 10 + gap}" width="${10 - 2 * gap}" y="${round(tall - Math.max(1.5, (n / most) * tall))}" height="${round(Math.max(1.5, (n / most) * tall))}" class="${!r || (i >= r.from && i < r.to) ? 'in' : ''}"/>` : '')).join('')}</svg>`;
};
const span = (k, r) => { const a = AXES[k]; return `${a.text(a.edges[r.from] + (a.whole ? 1 : 0))} to ${a.text(a.edges[r.to])}`; };
/** A filter for one number: its histogram, two handles, and whether tools without the number may stay. */
export const slider = (k) => {
  const a = AXES[k], r = state.ranges[k] ?? { from: 0, to: a.n, data: false };
  return `<fieldset class="slider" data-number="${k}"><legend>${a.name} <small>${a.unit}</small></legend>${histogram(k, 40)}
  <div class="two"><input type="range" min="0" max="${a.n}" value="${r.from}" data-end="from" aria-label="${a.name}, lowest"><input type="range" min="0" max="${a.n}" value="${r.to}" data-end="to" aria-label="${a.name}, highest"></div>
  <p><output>${span(k, r)}</output>${a.known < TOOLS.length ? `<label class="tick"><input type="checkbox" data-only ${r.data ? 'checked' : ''}><span>Only the ${a.known} with data</span></label>` : ''}</p></fieldset>`;
};
export const openRange = (button, k) => openPop(button, `${slider(k)}<button type="button" class="btn quiet" data-drop="${k}">Clear</button>`, { cls: 'pop-range', label: `Filter by ${AXES[k].name.toLowerCase()}` });
export const openNumbers = (button) => openPop(button, [...(state.scored ? [{ name: 'Your own score', keys: ['score'] }] : []), ...Object.values(GROUPS)].map((g) => `<h3>${g.name}</h3><div class="many">${g.keys.map(slider).join('')}</div>`).join(''), { cls: 'pop-many', label: 'Filter by numbers' });

pop.addEventListener('input', (e) => {
  const { kind } = e.target.dataset, box = e.target.closest('[data-number]');
  if (kind) { toggle(kind, [e.target.value]); redraw?.(); }
  if (box) {
    const k = box.dataset.number, [a, b] = $$('[data-end]', box).map((el) => +el.value);
    setRange(k, a, b, !!$('[data-only]', box)?.checked);
    $('output', box).textContent = span(k, state.ranges[k] ?? { from: 0, to: AXES[k].n });
    $('.histogram', box).outerHTML = histogram(k, 40);
  }
});
pop.addEventListener('click', (e) => { if (e.target.closest('[data-shut]')) { const b = owner; closePop(); b?.focus(); return; } const k = e.target.closest('[data-drop]')?.dataset.drop; if (k) { setRange(k, 0, AXES[k].n, false); closePop(); } });

// ------------------------------------------------------------------ The bar with all filters

const chosen = (kind) => { const all = state[kind], { name, items } = KINDS[kind]; return !all.length ? name : all.length === 1 ? items[all[0]] : `${name}: ${all.length}`; };
export const hides = () => [['paid', 'that need paid software'], ['unlicensed', 'without a licence']].map(([key, words]) => { const n = kept(key); return n ? `<button type="button" data-hide="${key}" aria-pressed="${!state[key]}"><i></i>${n} ${n === 1 ? words.replace('need', 'needs') : words}</button>` : ''; }).join('');
export const counted = () => `<b>${num(tools().length)}</b> of ${TOOLS.length} tools`;

/** One row above everything it filters. */
export const bar = () => `<div class="sieve" role="search" aria-label="Filter the tools">
  <div class="tally"><p class="count" role="status"></p><button type="button" class="link" data-clear>Clear filters</button></div><button type="button" class="box drop fold" aria-expanded="false">Filters</button>
  <div class="all"><input class="box" id="q" type="search" placeholder="Search the list" aria-label="Search the list" autocomplete="off" spellcheck="false">
  ${Object.keys(KINDS).map((k) => `<button type="button" class="box drop" data-menu="${k}" aria-expanded="false" aria-haspopup="dialog"></button>`).join('')}<button type="button" class="box drop" data-menu="numbers" aria-expanded="false" aria-haspopup="dialog"></button>
  <div class="hides"></div></div></div>`;

/** The field that picks the tool to point out, and the name of that tool. */
export const marker = () => `<div class="marker"><div class="pick">${field('mine', 'Highlight a tool')}</div><p class="marked" hidden></p></div>`;
const drawMarker = (root) => {
  const box = $('.marker', root), t = BY[state.mine];
  if (!box) return;
  $('.pick', box).hidden = !!t;
  $('.marked', box).hidden = !t;
  $('.marked', box).innerHTML = t ? `<span>${mine() ? 'Highlighted' : 'Hidden by the filters'}</span><b>${esc(t.name)}</b><button type="button" data-unmark aria-label="Stop highlighting ${esc(t.name)}"><svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8"/></svg></button>` : '';
};

/** Bring the filters inside `root` to life, wherever they stand. Returns a function that stops it. */
export const filters = (root) => {
  const draw = () => {
    $$('.count', root).forEach((el) => { el.innerHTML = counted(); });
    $$('.hides', root).forEach((el) => { const some = hides(); el.innerHTML = some && `<span>Hide</span>${some}`; });
    $$('[data-menu]', root).forEach((b) => { const k = b.dataset.menu, n = Object.keys(state.ranges).length, on = k === 'numbers' ? n : state[k].length; b.textContent = k === 'numbers' ? (n ? `Numbers: ${n}` : 'Numbers') : chosen(k); b.classList.toggle('set', !!on); });
    $$('[data-clear]', root).forEach((b) => { b.hidden = !filtered(); });
    const q = $('#q', root);
    if (q && document.activeElement !== q) q.value = state.q;
    drawMarker(root);
  };
  const click = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const { menu, hide } = b.dataset;
    if (menu) (menu === 'numbers' ? openNumbers(b) : openMenu(b, menu));
    if (hide) { set({ [hide]: !state[hide] }); $(`[data-hide="${hide}"]`, root)?.focus(); }
    if ('clear' in b.dataset) clear();
    if ('unmark' in b.dataset) { point(null); $('#mine', root)?.focus(); }
    if (b.classList.contains('fold')) { const open = b.closest('.sieve').classList.toggle('open'); b.setAttribute('aria-expanded', open); }
  };
  const input = (e) => { if (e.target.id === 'q') set({ q: e.target.value.trim().toLowerCase() }); };
  root.addEventListener('click', click);
  root.addEventListener('input', input);
  if ($('#mine', root)) combobox('mine', (slug) => { point(slug); $('[data-unmark]', root)?.focus(); });
  draw();
  return hear(draw);
};

export const COLOURS = Object.fromEntries(Object.keys(FAMILIES).map((k) => [k, `var(--c-${k})`]));
export const about = (t, ...keys) => [t.name, ...keys.map((k) => says(k, t))].join('\n');
