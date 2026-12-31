// SPDX-FileCopyrightText: openmod-tracker contributors
//
// SPDX-License-Identifier: MIT

// Up to four tools side by side. The page is one table: each tool has a column, with its name on top.

import { $, addMonths, day, esc, list, many, month, num, round, sum } from './ui.js';
import { about, ALL, ANSWERS, beats, BY, CHECKS, checkUrl, commands, details, installMonths, licenceName, TASKS, TOOLS, WORK } from './data.js';
import { bars, monthMarks, watch } from './charts.js';
import { AXES, GROUPS, missing } from './list.js';
import { address, collect, collected, combobox, field, MOST } from './pick.js';

/** Each tool keeps its colour while it is on the page, whatever happens to the others. */
const SLOTS = [1, 2, 3, 4].map((i) => ({ colour: `var(--slot-${i})` }));
/** The numbers to compare, by the question that they answer. */
const SETS = Object.values(GROUPS).slice(0, 3), KEYS = SETS.flatMap((g) => g.keys);
let picked = []; // { t, slot }

const add = (slug) => {
  if (!BY[slug] || picked.length >= MOST || picked.some(({ t }) => t.slug === slug)) return;
  picked = [...picked, { t: BY[slug], slot: SLOTS.find((s) => !picked.some((p) => p.slot === s)) }];
};
const remove = (slug) => { picked = picked.filter(({ t }) => t.slug !== slug); };

// ------------------------------------------------------------------ What the numbers say in one sentence

const best = (key) => {
  const values = picked.map(({ t }) => ALL[key].value(t) ?? -1), most = Math.max(...values);
  return most <= 0 || values.every((v) => v === most) ? [] : picked.filter((_, i) => values[i] === most).map(({ t }) => t);
};
const result = () => {
  if (!picked.length) return 'Choose up to four tools, or start with one of the suggestions.';
  if (picked.length === 1) return `Add a tool to compare with ${esc(picked[0].t.name)}.`;
  const won = KEYS.map(best).filter((b) => b.length), wins = picked.map(({ t }) => won.filter((b) => b.includes(t)).length), most = Math.max(...wins);
  const first = picked.filter((_, i) => wins[i] === most).map(({ t }) => esc(t.name));
  if (!won.length) return 'The tools do not differ on any number.';
  return first.length === 1 ? `${first[0]} leads on ${most} of ${won.length} numbers.` : `${list(first)} lead on ${most} numbers each.`;
};

// ------------------------------------------------------------------ The table

/** What each tool is, in its own words. */
const tops = () => picked.map(({ t }) => `<td data-name="${esc(t.name)}"><p>${esc(about(t))}</p><button type="button" class="link take" data-out="${t.slug}" aria-label="Remove ${esc(t.name)}">Remove</button></td>`).join('');
const names = () => picked.map(({ t, slot }) => `<th scope="col" style="--c:${slot.colour}"><i></i><a href="#tool-${t.slug}">${esc(t.name)}</a><button type="button" data-out="${t.slug}" aria-label="Remove ${esc(t.name)}"><svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true"><path d="M1 1l10 10M11 1L1 11" stroke="currentColor" stroke-width="1.5"/></svg></button></th>`).join('');
const cells = (html) => picked.map((p, i) => `<td data-name="${esc(p.t.name)}" style="--c:${p.slot.colour}"><div>${html(p.t, p, i)}</div></td>`).join('');
const row = (head, html, cls = '') => `<tr class="${cls}"><th scope="row">${head}</th>${cells(html)}</tr>`;
const group = (name, more = '') => `<tr class="group"><th scope="colgroup" colspan="${picked.length + 1}"><h2>${name}</h2>${more ? `<p>${more}</p>` : ''}</th></tr>`;

const answers = () => Object.values(ANSWERS).map(({ name, about, note }) => row(`${name}${note ? `<small>${note}</small>` : ''}`, (t) => { const [verdict, why] = about(t); return `<b>${esc(verdict)}</b><p>${esc(why)}</p>`; }, 'ask-row')).join('');

const measure = (key) => {
  const a = AXES[key], first = best(key);
  return row(`${a.name}<small>${ALL[key].says}</small>`, (t) => {
    const v = a.value(t);
    return v == null ? `<span class="soft">${missing(key, t)}</span>` : `<b class="fig">${a.text(v)}</b>${first.includes(t) ? '<span class="most">highest</span>' : ''}<span class="ten"><i style="width:${round(beats(key, t) * 100)}%"></i></span>`;
  }, 'measure');
};
const measures = () => SETS.map((g, i) => group(g.name, i ? '' : `The bars show how many of the ${TOOLS.length} tools have less.`) + g.keys.map(measure).join('')).join('');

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
  return (start ? group('Work and installs', 'The charts in one row have the same scale.') + row('Work per month<small>Commits, pull requests, issues, comments and reviews in three years</small>', (t, p, i) => (all[i].monthly.start ? `${bars(works[i], { axis: 'Actions', label: (j) => month(addMonths(start, j)), text: (v) => many(v, 'action'), says: `${t.name}: ${num(sum(works[i]))} actions in three years`, marks: monthMarks(start, MONTHS), top: topWork, tall: 120, colour: p.slot.colour, pale: p.slot.colour, part: true })}<small>${num(sum(works[i]))} in three years</small>` : '<span class="soft">No data</span>'), 'chart') : '')
    + (installs.some(Boolean) ? row(`Installs per month<small>From the package index, until ${month(installMonths.at(-1))}</small>`, (t, p, i) => (installs[i] ? `${bars(installs[i], { axis: 'Installs', label: (j) => month(installMonths[j]), text: (v) => many(v, 'install'), says: `${t.name}: ${num(sum(installs[i].slice(-12)))} installs in 12 months`, marks: monthMarks(installMonths[0], installMonths.length), top: topInstalls, tall: 120, colour: p.slot.colour })}<small>${num(sum(installs[i].slice(-12)))} in the last 12 months</small>` : '<span class="soft">No monthly numbers</span>'), 'chart') : '')
    + (checks.length ? group('Security', 'Checks of the OpenSSF Scorecard, from 0 to 10. Those that count most come first.') + checks.map(({ check, scores }) => row(`<a href="${checkUrl(check)}">${CHECKS[check].name}</a>`, (t, p, i) => (scores[i] == null ? '<span class="soft">Not judged</span>' : `<span class="ten"><i style="width:${scores[i] * 10}%"></i></span><b>${scores[i]}</b>`), 'check')).join('') : '');
};

// ------------------------------------------------------------------ Where to start

/** For each task, the three tools with most stars, and their stars on one scale. */
const starts = () => Object.entries(TASKS).map(([k, { name }]) => ({ name, tools: TOOLS.filter((t) => t.tasks.includes(k)).slice(0, 3) })).filter(({ tools }) => tools.length > 1);
const start = () => `<ul class="starts">${starts().map(({ name, tools }) => `<li><a class="cell" href="${address(tools.map((t) => t.slug))}"><b>${name}</b><small>Stars on GitHub or GitLab</small><span class="stars">${tools.map((t, i) => `<span>${esc(t.name)}</span><i><u style="width:${round((t.stars / TOOLS[0].stars) * 100)}%;background:${SLOTS[i].colour}"></u></i><em>${num(t.stars)}</em>`).join('')}</span></a></li>`).join('')}</ul>`;

// ------------------------------------------------------------------ Everything together

export const title = () => (picked.length ? `Compare ${list(picked.map(({ t }) => t.name))}` : 'Compare');

export const show = (main, rest, replace) => {
  picked = [];
  const asked = rest.split('--').filter((slug) => BY[slug]);
  for (const slug of asked.length ? asked : collected()) add(slug);
  main.innerHTML = '<div class="comparison"></div>';
  const root = main.firstElementChild;
  watch(root);

  const draw = async (focus) => {
    const slugs = picked.map(({ t }) => t.slug), full = picked.length === MOST;
    replace(slugs.length ? address(slugs) : '#compare');
    collect(slugs);
    document.title = `${title()}, openmod-tracker`;
    const pick = full ? '<p>Four tools fit at most. Remove one to add another.</p>' : `<div class="pick">${field('add', 'Add a tool')}</div>`;
    root.innerHTML = picked.length ? `<table class="sheet" style="--n:${picked.length}"><caption class="vh">${esc(title())}</caption><thead><tr><td><h1>Compare tools</h1></td>${names()}</tr></thead>
    <tbody><tr class="tops"><td><p>${result()}</p>${pick}<p class="more-like" id="more-like" hidden></p></td>${tops()}</tr>${measures()}</tbody>
    <tbody id="history"><tr class="wait"><td colspan="${picked.length + 1}">Loading the history…</td></tr></tbody><tbody>${group('In words')}${answers()}${group('Facts')}${facts()}</tbody></table>`
      : `<div class="first"><div class="panel"><div><h1>Compare tools</h1><p>${result()}</p></div>${pick}</div>${start()}</div>`;
    if (!full) { const input = combobox('add', (slug) => { add(slug); draw(true); }); if (focus) input.focus({ preventScroll: true }); }
    if (!picked.length) return;
    try {
      const all = await Promise.all(picked.map(({ t }) => details(t)));
      if (!root.isConnected || slugs.join() !== picked.map(({ t }) => t.slug).join()) return;
      $('#history', root).innerHTML = history(all);
      const close = [...new Set(all.flatMap((d) => d.related.map(([slug]) => slug)))].filter((slug) => !slugs.includes(slug)).slice(0, 4);
      if (!full && close.length) { const more = $('#more-like', root); more.hidden = false; more.innerHTML = `Related: ${close.map((slug, i) => `<span><button type="button" data-in="${slug}" aria-label="Add ${esc(BY[slug].name)}">${esc(BY[slug].name)}</button>${i < close.length - 2 ? ',' : i === close.length - 2 ? ' and' : '.'}</span>`).join(' ')}`; }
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
