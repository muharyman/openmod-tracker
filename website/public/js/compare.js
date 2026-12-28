// SPDX-FileCopyrightText: openmod-tracker contributors
//
// SPDX-License-Identifier: MIT

// Up to four tools side by side. The page is one table: each tool has a column, with its name and its tower on top.

import { $, addMonths, day, esc, list, many, month, num, round, sum } from './ui.js';
import { about, BY, details, installMonths, licenceName, TASKS, TOOLS, WORK } from './data.js';
import { KEYS, MEASURES, pointsOf } from './score.js';
import { ANSWERS, commands } from './answers.js';
import { bars, monthMarks, watch } from './charts.js';
import { CHECKS, checkUrl } from './checks.js';
import { height, tower } from './iso.js';
import * as basket from './basket.js';
import { combobox, field } from './search.js';

/** Each tool keeps its colour while it is on the page, whatever happens to the others. */
const SLOTS = [{ family: 'py', colour: 'var(--m-1)' }, { family: 'etc', colour: 'var(--m-4)' }, { family: 'jl', colour: 'var(--m-2)' }, { family: 'gm', colour: 'var(--m-5)' }];
let picked = []; // { t, slot }

const add = (slug) => {
  if (!BY[slug] || picked.length >= basket.MOST || picked.some(({ t }) => t.slug === slug)) return;
  picked = [...picked, { t: BY[slug], slot: SLOTS.find((s) => !picked.some((p) => p.slot === s)) }];
};
const remove = (slug) => { picked = picked.filter(({ t }) => t.slug !== slug); };

// ------------------------------------------------------------------ What the numbers say in one sentence

const best = (key) => {
  const values = picked.map(({ t }) => MEASURES[key].value(t) ?? -1), most = Math.max(...values);
  return most <= 0 || values.every((v) => v === most) ? [] : picked.filter((_, i) => values[i] === most).map(({ t }) => t);
};
const result = () => {
  if (!picked.length) return 'Choose up to four tools, or start with one of the suggestions.';
  if (picked.length === 1) return `Add a tool to compare with ${esc(picked[0].t.name)}.`;
  const won = KEYS.map(best).filter((b) => b.length), wins = picked.map(({ t }) => won.filter((b) => b.includes(t)).length), most = Math.max(...wins);
  const first = picked.filter((_, i) => wins[i] === most).map(({ t }) => esc(t.name));
  if (!won.length) return 'The tools do not differ on any measure.';
  return first.length === 1 ? `${first[0]} leads on ${most} of ${won.length} measures.` : `${list(first)} lead on ${most} measures each.`;
};

// ------------------------------------------------------------------ The table

/** What each tool is, beside its tower. All towers have the same scale, so their heights can be compared. */
const tops = () => {
  const k = 1.8, up = Math.max(...picked.map(({ t }) => height(t) * k + (t.growing ? 30 : 0))) + 8;
  return picked.map(({ t, slot }) => `<td data-name="${esc(t.name)}" style="--c:${slot.colour}"><div class="top"><svg viewBox="-32 ${round(-up)} 64 ${round(up + 19)}" width="64" height="${round(up + 19)}" aria-hidden="true"><path class="kerb" d="M-32 0L0 16 32 0v3L0 19-32 3z"/><path class="ground" d="M0-16L32 0 0 16-32 0z"/><g class="tower ${slot.family}">${tower(t, 0, 0, 14, k, { minimum: 40 })}</g></svg><div><p>${esc(about(t))}</p><b>${many(t.stars, 'star')}</b></div></div></td>`).join('');
};
const names = () => picked.map(({ t, slot }) => `<th scope="col" style="--c:${slot.colour}"><i></i><a href="#tool-${t.slug}">${esc(t.name)}</a><button type="button" data-out="${t.slug}" aria-label="Take ${esc(t.name)} out"><svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true"><path d="M1 1l10 10M11 1L1 11" stroke="currentColor" stroke-width="1.5"/></svg></button></th>`).join('');
const cells = (html) => picked.map((p, i) => `<td data-name="${esc(p.t.name)}" style="--c:${p.slot.colour}"><div>${html(p.t, p, i)}</div></td>`).join('');
const row = (head, html, cls = '') => `<tr class="${cls}"><th scope="row">${head}</th>${cells(html)}</tr>`;
const group = (name, more = '') => `<tr class="group"><th scope="colgroup" colspan="${picked.length + 1}"><h2>${name}</h2>${more ? `<p>${more}</p>` : ''}</th></tr>`;

const answers = () => Object.values(ANSWERS).map(({ name, about, note }) => row(`${name}${note ? `<small>${note}</small>` : ''}`, (t) => { const [verdict, why] = about(t); return `<b>${esc(verdict)}</b><p>${esc(why)}</p>`; }, 'ask')).join('');

const measures = () => KEYS.map((key) => {
  const m = MEASURES[key], first = best(key);
  return row(`${m.name}<small>${m.says}</small>`, (t) => {
    const v = m.value(t);
    return v == null ? '<span class="soft">No data</span>' : `<b class="fig">${key === 'security' ? v.toFixed(1) : key === 'shared' ? Math.round(v * 100) : num(v)}</b>${first.includes(t) ? '<span class="most">highest</span>' : ''}<span class="ten"><i style="width:${round(pointsOf(key, t))}%"></i></span>`;
  }, 'measure');
}).join('');

const facts = () => [
  ['Task', (t) => t.tasks.map((k) => TASKS[k].name).join(', ') || 'Not known'], ['Language', (t) => esc(t.language ?? 'Not detected')], ['Licence', (t) => esc(licenceName(t))],
  ['Public since', (t) => month(t.created)], ['Last release', (t) => (t.release ? day(t.release) : 'None that we know of')], ['Last change', (t) => day(t.updated)],
  ['Package', (t) => commands(t).map(({ name, url }) => `<a href="${esc(url)}">${name}</a>`).join(', ') || 'From the source'], ['Documentation', (t) => (t.docs ? `<a href="${esc(t.docs)}">Open</a>` : 'None found')], ['Repository', (t) => (t.repo ? `<a href="${esc(t.repo)}">Open</a>` : 'None found')],
].map(([name, html]) => row(name, html, 'fact')).join('');

/** Rows that need the long history: work and installs per month on one scale, and every security check. */
const history = (all) => {
  const MONTHS = 36, works = all.map((d) => { const n = Math.max(0, ...Object.values(d.monthly).filter(Array.isArray).map((a) => a.length)); return Array.from({ length: MONTHS }, (_, i) => sum(WORK.map((k) => d.monthly[k]?.[n - MONTHS + i]))); });
  const end = installMonths && all.map((d) => d.monthly.start && addMonths(d.monthly.start, Math.max(...Object.values(d.monthly).filter(Array.isArray).map((a) => a.length)) - 1)).find(Boolean), start = end && addMonths(end, 1 - MONTHS);
  const topWork = Math.max(1, ...works.flat()), installs = picked.map(({ t }) => t.installs?.map((v) => v ?? 0)), topInstalls = Math.max(1, ...installs.filter(Boolean).flat());
  const checks = Object.keys(CHECKS).map((check) => ({ check, scores: all.map((d) => d.security?.find(([name]) => name === check)?.[1] ?? null) })).filter(({ scores }) => scores.some((v) => v != null));
  return (start ? group('Work and installs', 'The charts in one row have the same scale.') + row('Work per month<small>Commits, pull requests, issues, comments and reviews in three years</small>', (t, p, i) => (all[i].monthly.start ? `${bars(works[i], { label: (j) => month(addMonths(start, j)), text: (v) => many(v, 'action'), says: `${t.name}: ${num(sum(works[i]))} actions in three years`, marks: monthMarks(start, MONTHS), top: topWork, tall: 84, colour: p.slot.colour, part: true })}<small>${num(sum(works[i]))} in three years</small>` : '<span class="soft">No data</span>'), 'chart') : '')
    + (installs.some(Boolean) ? row(`Installs per month<small>From the package index, until ${month(installMonths.at(-1))}</small>`, (t, p, i) => (installs[i] ? `${bars(installs[i], { label: (j) => month(installMonths[j]), text: (v) => many(v, 'install'), says: `${t.name}: ${num(sum(installs[i].slice(-12)))} installs in 12 months`, marks: monthMarks(installMonths[0], installMonths.length), top: topInstalls, tall: 84, colour: p.slot.colour })}<small>${num(sum(installs[i].slice(-12)))} in the last 12 months</small>` : '<span class="soft">No monthly numbers</span>'), 'chart') : '')
    + (checks.length ? group('Security', 'Checks of the OpenSSF Scorecard, from 0 to 10. Those that count most come first.') + checks.map(({ check, scores }) => row(`<a href="${checkUrl(check)}">${CHECKS[check].name}</a>`, (t, p, i) => (scores[i] == null ? '<span class="soft">Not judged</span>' : `<span class="ten"><i style="width:${scores[i] * 10}%"></i></span><b>${scores[i]}</b>`), 'check')).join('') : '');
};

// ------------------------------------------------------------------ Where to start

/** For each task, the three tools with most stars. */
const starts = () => Object.entries(TASKS).map(([k, { name }]) => ({ name, tools: TOOLS.filter((t) => t.tasks.includes(k)).slice(0, 3) })).filter(({ tools }) => tools.length > 1);
const start = () => `<ul class="starts">${starts().map(({ name, tools }) => {
  const k = 1.6, step = 32, top = Math.max(...tools.map(height)) * k;
  return `<li><a href="${basket.address(tools.map((t) => t.slug))}"><svg viewBox="-14 ${round(-top - 8)} ${step * 3} ${round(top + 15)}" width="${step * 3}" height="${round(top + 15)}" aria-hidden="true">${tools.map((t, i) => `<g class="tower ${SLOTS[i].family}">${tower(t, i * step, 0, 12, k, { shadow: false, minimum: 36 })}</g>`).join('')}</svg><span><b>${name}</b>${list(tools.map((t) => esc(t.name)))}</span></a></li>`;
}).join('')}</ul>`;

// ------------------------------------------------------------------ Everything together

export const title = () => (picked.length ? `Compare ${list(picked.map(({ t }) => t.name))}` : 'Compare');

export const show = (main, rest, replace) => {
  picked = [];
  const asked = rest.split('--').filter((slug) => BY[slug]);
  for (const slug of asked.length ? asked : basket.all()) add(slug);
  main.innerHTML = '<div></div>';
  const root = main.firstElementChild;
  watch(root);

  const draw = async (focus) => {
    const slugs = picked.map(({ t }) => t.slug), full = picked.length === basket.MOST;
    replace(slugs.length ? basket.address(slugs) : '#compare');
    basket.set(slugs);
    document.title = `${title()}, openmod-tracker`;
    const head = '<h1>Compare tools</h1>', pick = full ? '<p>Four tools fit at most. Remove one to add another.</p>' : `<div class="pick">${field('add', 'Add a tool')}</div>`;
    root.innerHTML = picked.length ? `<table class="sheet" style="--n:${picked.length}"><caption class="vh">${esc(title())}</caption><thead><tr><td>${head}</td>${names()}</tr></thead>
    <tbody><tr class="tops"><td><p>${result()}</p>${pick}<p class="more-like" id="more-like" hidden></p></td>${tops()}</tr>${answers()}${group('Measures', `The bars show the place of each tool among all ${TOOLS.length}, as in the ranking.`)}${measures()}</tbody>
    <tbody id="history"><tr class="wait"><td colspan="${picked.length + 1}">Loading the history…</td></tr></tbody><tbody>${group('Facts')}${facts()}</tbody></table>`
      : `<div class="first"><div class="panel"><div>${head}<p>${result()}</p></div>${pick}</div>${start()}</div>`;
    if (!full) { const input = combobox('add', (slug) => { add(slug); draw(true); }); if (focus) input.focus({ preventScroll: true }); }
    if (!picked.length) return;
    try {
      const all = await Promise.all(picked.map(({ t }) => details(t)));
      if (!root.isConnected || slugs.join() !== picked.map(({ t }) => t.slug).join()) return;
      $('#history', root).innerHTML = history(all);
      const close = [...new Set(all.flatMap((d) => d.related.map(([slug]) => slug)))].filter((slug) => !slugs.includes(slug)).slice(0, 4);
      if (!full && close.length) { const more = $('#more-like', root); more.hidden = false; more.innerHTML = `Related: ${list(close.map((slug) => `<button type="button" data-in="${slug}" aria-label="Add ${esc(BY[slug].name)}">${esc(BY[slug].name)}</button>`))}.`; }
    } catch (error) {
      console.error(error);
      if (root.isConnected) $('#history', root).innerHTML = `<tr class="wait"><td colspan="${picked.length + 1}">The history did not load. Check your connection and load the page again.</td></tr>`;
    }
  };
  root.addEventListener('click', (e) => {
    const { out, in: into } = e.target.closest('button')?.dataset ?? {};
    if (out) { remove(out); draw(true); }
    if (into) { add(into); draw(true); }
  });
  draw();
};
