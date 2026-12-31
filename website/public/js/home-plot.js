// SPDX-FileCopyrightText: openmod-tracker contributors
//
// SPDX-License-Identifier: MIT

// Design B, "Plot": two numbers against each other fill the first view, with the same tools in a table beside them.
// Each question sets the two axes. The question about the years shows one column per year instead.

import { $, $$, esc } from './ui.js';
import { choice, press } from './charts.js';
import { AXES, bar, marker, mine, missing, tools } from './list.js';
import { barred } from './plots.js';
import { MEANS, QUESTIONS, YEARS } from './questions.js';
import { yearly, YEARLY, yearRows } from './years.js';
import { advice, cornerPart, plotter, questionPart, scorePart, SECTIONS, sections, start, tablePart, title, yearsPart } from './home-parts.js';

const SERIES = ['contributors', 'beginners', 'installs', 'commits', 'pulls', 'issues', 'active'];
const ASKED = { ...QUESTIONS, years: YEARS };
const page = () => `<div class="home plot-first">
<div class="front"><div class="panel"><div>${title()}</div>
  <ul class="asked" aria-label="Questions">${Object.entries(ASKED).map(([k, q]) => `<li><button type="button" data-ask="${k}" aria-pressed="false">${q.short}</button><p data-said="${k}" hidden></p></li>`).join('')}</ul>
  <p id="asked" hidden></p>${marker()}</div>
<div class="board">${bar()}
  <div class="duo" id="s-top"><div class="plotted" id="plotter"></div><div class="beside"><div class="frame" tabindex="0" role="region" aria-label="The numbers of the plot"><table></table></div></div></div>
  <div class="duo" id="over" hidden><div class="plotted"><div class="picks">${choice('series', 'Number', Object.fromEntries(SERIES.map((k) => [k, YEARLY[k].name])), SERIES[0])}</div><p class="def"></p><div class="plot"></div></div><div class="beside"><div class="frame" tabindex="0" role="region" aria-label="The numbers per year"><table></table></div></div></div></div></div>
${sections()}${yearsPart()}${tablePart()}${scorePart()}${Object.keys(QUESTIONS).map(questionPart).join('')}${advice()}${cornerPart()}</div>`;

const CELL = .29, GAP = 8; // The width of a column of numbers in the table, as a share, and the room between two of them, as in the stylesheet.

export const show = (main, rest) => {
  main.innerHTML = page();
  const root = main.firstElementChild, frame = $('.beside .frame', root), table = $('table', frame);
  let by = 'y';
  /** Open the answer below the question that the stage shows. Two other numbers have no question, so `meaning` stands there. */
  const say = (asked, meaning = '') => {
    press(root, 'ask', asked);
    $$('[data-said]', root).forEach((p) => { p.hidden = p.dataset.said !== asked; if (!p.hidden) p.innerHTML = ASKED[asked].answer(); });
    $('#asked', root).hidden = !!asked;
    $('#asked', root).innerHTML = asked ? '' : meaning;
  };
  const numbers = (axes) => {
    const [x, y] = [AXES[axes.x], AXES[axes.y]], a = by === 'x' ? x : y, b = by === 'x' ? y : x, own = mine();
    const list = [...tools()].sort((p, q) => { const u = a.value(p), v = a.value(q), s = b.value(p), t = b.value(q); return (u == null) - (v == null) || v - u || (s == null) - (t == null) || t - s; });
    const room = frame.clientWidth * CELL - GAP;
    const cell = (c, way, t) => { const v = c.value(t); return v == null ? `<td class="none">${missing(axes[way], t)}</td>` : `<td style="--p:${c.at(v).toFixed(1)}%" class="n ${way === by ? 'on' : ''} ${barred(c.at(v), c.text(v), room)}">${c.text(v)}</td>`; };
    const row = (t) => `<tr data-row="${t.slug}" class="${t === own ? 'mine' : ''}"><th scope="row"><i class="chip ${t.family}"></i><a href="#tool-${t.slug}">${esc(t.name)}</a></th>${cell(y, 'y', t)}${cell(x, 'x', t)}</tr>`;
    table.innerHTML = `<thead><tr><th scope="col">Tool</th>${[['y', y], ['x', x]].map(([way, c]) => `<th scope="col" aria-sort="${way === by ? 'descending' : 'none'}"><button type="button" class="by" data-by-axis="${way}">${c.name}</button><small>${c.unit}</small></th>`).join('')}</tr></thead><tbody>${own ? row(own).replace('data-row', 'data-pinned') : ''}${list.map(row).join('')}</tbody>`;
    // The question whose two numbers are on the axes, if there is one.
    say(Object.keys(QUESTIONS).find((k) => QUESTIONS[k].pair.x === axes.x && QUESTIONS[k].pair.y === axes.y), [...new Set([axes.y, axes.x])].map((k) => `<b>${AXES[k].name}.</b> ${MEANS[k][1]}`).join(' '));
  };
  // The years: one series at a time.
  const over = $('#over', root), plots = $('#s-top', root);
  let series = SERIES[0];
  const inYears = (on) => {
    over.hidden = !on; plots.hidden = on;
    if (!on) return;
    say('years'); press(over, 'series', series);
    $('.def', over).textContent = `${YEARLY[series].says}. The fainter columns are years that we know only in part.`;
    $('.plot', over).innerHTML = yearly(series);
    $('table', over).innerHTML = yearRows(series, $('.frame', over).clientWidth * CELL - GAP);
  };
  // A row and its point belong together: pointing at one marks the other.
  const point = (slug) => {
    $$('tr.near', table).forEach((tr) => tr.classList.remove('near'));
    const tr = slug && $(`[data-row="${slug}"]`, table);
    if (!tr) return;
    tr.classList.add('near');
    const up = tr.offsetTop - 56, down = tr.offsetTop + tr.offsetHeight - frame.clientHeight;
    if (frame.scrollTop > up) frame.scrollTop = up; else if (frame.scrollTop < down) frame.scrollTop = down;
  };
  const plot = plotter($('#plotter', root), { axes: { ...QUESTIONS.popular.pair }, heard: point, after: numbers });
  $('#plotter h3', root).className = 'vh'; // The question in the side column names the plot.
  root.addEventListener('click', (e) => {
    const { ask, byAxis, series: chosen } = e.target.closest('button')?.dataset ?? {};
    if (chosen) { series = chosen; inYears(true); }
    if (ask) inYears(ask === 'years');
    if (ask && ask !== 'years') { by = ask === 'community' ? 'x' : 'y'; plot.turn(QUESTIONS[ask].pair); frame.scrollTop = 0; }
    if (byAxis) { by = byAxis; numbers(plot.axes); frame.scrollTop = 0; }
  });
  const slugAt = (e) => { const tr = e.target.closest('tr'); return tr?.dataset.row ?? tr?.dataset.pinned; };
  table.addEventListener('pointerover', (e) => { plot.mark(slugAt(e)); $$('tr.near', table).forEach((tr) => tr.classList.remove('near')); });
  table.addEventListener('focusin', (e) => plot.mark(slugAt(e)));
  table.addEventListener('pointerleave', () => plot.mark(null));
  const { popular, maintained, community, years, table: all, score, ...rests } = SECTIONS;
  return start(main, rest, { draw: () => { if (over.hidden) plot.draw(); else inYears(true); }, sections: { years, table: all, score, popular, maintained, community, ...rests } });
};
