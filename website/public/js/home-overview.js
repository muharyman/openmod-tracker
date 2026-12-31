// SPDX-FileCopyrightText: openmod-tracker contributors
//
// SPDX-License-Identifier: MIT

// Design D, "Overview": the first view shows who leads on three topics, and the years of all tools together. It asks no
// question and writes no answer down. Each topic has two numbers for the same tools side by side, so that one sees which
// tools are noticed and used, active and safe, or strong and broad.

import { $, $$, esc, versus } from './ui.js';
import { about, AXES, bar, mine, missing, placeIn, tools, topBy } from './list.js';
import { advice, cornerPart, panel, questionPart, scorePart, sections, start, tablePart, yearsPart } from './home-parts.js';
import { QUESTIONS, YEARS } from './questions.js';
import { byYear, yearly, YEARLY } from './years.js';

/** The two numbers of each topic, and what the axis says below their names. The first one gives the order at the start. */
const PAIRS = {
  popular: { stars: 'on GitHub and GitLab', downloads: 'in the last month' },
  maintained: { carriers: 'authors of half the commits', commits: 'in the past year' },
  community: { contributors: 'have written code', organisations: 'of users and developers' },
};
const ROW = 24, EDGES = 24; // The height of a row, and the room above and below a table, in pixels, as in the stylesheet.

const title = (k, name, more = '') => `<h2><button type="button" data-jump="${k}">${name}</button>${more}</h2>`;
const topic = (k) => `<section class="cell" data-topic="${k}">${title(k, QUESTIONS[k].nav)}<table aria-label="${QUESTIONS[k].nav}"></table></section>`;
/** The last year is not over, so the line below the name says which months it compares with those of the year before. */
const growth = (key, options) => { const [{ year, v, part, same }] = byYear(key); return `<div><p><b>${YEARLY[key].name}</b><small>${part && `${part}: `}${versus(v, same, `in ${year - 1}`)}</small></p>${yearly(key, { named: false, ...options })}</div>`; };
const page = () => `<div class="home overview-first">
<div class="front">${panel()}<div class="board">${bar()}<div class="two-up four" id="s-top">${Object.keys(PAIRS).map(topic).join('')}
  <section class="cell">${title('years', YEARS.nav, ' <small>all tools together</small>')}<div class="growth">${growth('installs')}${growth('contributors', { from: 2017 })}</div></section></div></div></div>
${sections()}${Object.keys(QUESTIONS).map(questionPart).join('')}${yearsPart()}${tablePart()}${scorePart()}${advice()}${cornerPart()}</div>`;

export const show = (main, rest) => {
  main.innerHTML = page();
  const root = main.firstElementChild, wide = matchMedia('(min-width: 1081px)');
  const by = Object.fromEntries(Object.entries(PAIRS).map(([k, pair]) => [k, Object.keys(pair)[0]])); // The number that gives the order.
  const draw = () => $$('[data-topic]', root).forEach((box) => {
    const k = box.dataset.topic, keys = Object.keys(PAIRS[k]), lead = by[k], own = mine(), all = topBy(lead).map(({ t }) => t);
    const head = (key) => `<th scope="col" aria-sort="${key === lead ? 'descending' : 'none'}"><button type="button" class="by" data-lead="${key}" title="${esc(AXES[key].says)}">${AXES[key].name}</button><small>${PAIRS[k][key]}</small></th>`;
    $('table', box).innerHTML = `<thead><tr><td></td>${keys.map(head).join('')}</tr></thead><tbody></tbody>`;
    // On a wide screen a part shows as many tools as fit. The highlighted one takes the last row if its place is further back.
    const n = wide.matches ? Math.max(5, Math.floor((box.clientHeight - EDGES - $('thead', box).offsetHeight) / ROW)) : 8, back = all.indexOf(own) >= n, some = back ? [...all.slice(0, n - 1), own] : all.slice(0, n);
    const most = Object.fromEntries(keys.map((key) => [key, Math.max(1, ...some.map((t) => AXES[key].value(t) ?? 0))]));
    const cell = (t, key) => { const v = AXES[key].value(t); return `<td>${v == null ? `<span class="none">${missing(key, t)}</span>` : `<span class="beam" style="--p:${(v / most[key]).toFixed(3)}">${AXES[key].text(v)}</span>`}</td>`; };
    const row = (t) => { const { place } = placeIn(lead, t); return `<tr class="${t === own ? 'mine' : ''}" data-tip="${esc(`${about(t, ...keys)}\nPlace ${place} of ${all.length}`)}"><th scope="row">${back && t === own ? `<small>${place}</small>` : ''}<a href="#tool-${t.slug}">${esc(t.name)}</a></th>${keys.map((key) => cell(t, key)).join('')}</tr>`; };
    const body = $('tbody', box);
    body.className = some.includes(own) ? 'marks' : '';
    body.innerHTML = some.map(row).join('') || `<tr><td colspan="3" class="nothing">${tools().length ? 'No tool in the list has this number.' : 'No tool matches these filters.'}</td></tr>`;
  });
  root.addEventListener('click', (e) => {
    const { lead } = e.target.closest('[data-lead]')?.dataset ?? {};
    if (!lead) return;
    by[e.target.closest('[data-topic]').dataset.topic] = lead;
    draw();
    $(`[data-lead="${lead}"]`, root).focus({ preventScroll: true });
  });
  return start(main, rest, { draw });
};
