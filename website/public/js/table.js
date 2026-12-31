// SPDX-FileCopyrightText: openmod-tracker contributors
//
// SPDX-License-Identifier: MIT

// The table of tools, in which every column of numbers is also a chart. The axis stands in the head, below a histogram
// that filters, and each cell has the number and its bar on that axis. Each question has its own set of columns.

import { $, $$, addDays, breakable, day, esc, lines, many, monthShort, num, tips } from './ui.js';
import { BY, licenceName, site, TASKS } from './data.js';
import { choice, press } from './charts.js';
import { AXES, GROUPS, histogram, mine, missing, NUMBERS, openMenu, openRange, options, says, set, setRange, state, tools } from './list.js';
import { collected } from './pick.js';
import { barred } from './plots.js';
import { QUESTIONS, YEARS } from './questions.js';
import { CAVEAT, YEAR_COLUMNS, yearCsv, yearTable } from './years.js';

const ROW = 30, LEAST = 96, GAP = 12; // The height of a row, the least width of a column, and the room between two of them, in pixels.
const SPAN = `${monthShort(addDays(site.end, -182)).slice(0, 3)} to ${monthShort(site.end)}`;
const none = (words) => `<span class="none">${words}</span>`;
const words = {
  tasks: { name: 'Task', html: (t) => t.tasks.map((k) => TASKS[k].name).join(', ') || none('no label yet'), csv: (t) => t.tasks.map((k) => TASKS[k].name).join(', ') },
  languages: { name: 'Language', html: (t) => `<i class="chip ${t.family}"></i>${t.language ? esc(t.language) : none('not detected')}`, csv: (t) => t.language },
  licences: { name: 'Licence', html: (t) => (t.licence ? esc(licenceName(t)) : none('none found')), csv: (t) => (t.licence ? licenceName(t) : '') },
};
const write = { security: (v) => v.toFixed(1), shared: (v) => String(Math.round(v * 100)), score: (v) => v.toFixed(0) };

// ------------------------------------------------------------------ The columns

const ABOUT = ['tasks', 'languages', 'licences'];
/** The work per week follows the number that it adds up to. */
const withWeeks = (keys) => keys.flatMap((k) => (k === 'activity' ? [k, 'weeks'] : [k]));
const SETS = {
  main: { name: 'Key numbers', keys: ['stars', 'downloads', 'carriers', 'commits', 'contributors', 'organisations', 'languages', 'licences'] },
  popular: { name: 'Popularity', keys: [...GROUPS.popular.keys, 'created', ...ABOUT] },
  maintained: { name: 'Maintenance', keys: [...withWeeks(GROUPS.maintained.keys), 'updated', 'languages'] },
  community: { name: 'Community', keys: [...GROUPS.community.keys, 'stars', ...ABOUT] },
  all: { name: 'All columns', keys: [...withWeeks(NUMBERS), ...ABOUT, 'docs'] },
};
/** How wide a column is, next to one with a number. A date and words need more room, as in the stylesheet. */
const weight = (k) => (words[k] || k === 'docs' ? 1.375 : AXES[k]?.dot ? 1.25 : 1);
const weights = (keys) => keys.reduce((n, k) => n + weight(k), 0);
/** The columns of a set. Next to the key numbers there may be room for one more. */
const columnsOf = (set, room) => {
  const keys = [...(state.scored ? ['score'] : []), ...SETS[set].keys], more = set === 'main' ? keys.flatMap((k) => (k === 'commits' ? [k, 'weeks'] : [k])) : keys;
  return room / weights(more) >= LEAST ? more : keys;
};
/** The question that a column answers. The two widest sets name them on top of their columns. */
const groupOf = (k) => (k === 'score' ? '' : Object.values(GROUPS).find((g) => g.keys.includes(k === 'weeks' ? 'activity' : k))?.name ?? 'About');

const cell = (k, t, on, room) => {
  const a = AXES[k], v = a.value(t), cls = `n ${a.dot ? 'dot' : ''} ${on ? 'on' : ''}`;
  if (v == null) return `<td class="${cls}">${none(missing(k, t))}</td>`;
  if (a.dot) return `<td class="${cls} ${a.at(v) > 50 ? 'before' : ''}" style="--p:${a.at(v).toFixed(1)}%"><span>${monthShort(t[k])}</span></td>`; // A date stands beside its line, on the side with more room.
  const words = (write[k] ?? num)(v);
  return `<td class="${cls} ${barred(a.at(v), words, room)}" style="--p:${a.at(v).toFixed(1)}%">${words}</td>`;
};
/** The work of the last 26 weeks, one bar per week. Each tool has its own scale; the number is in the column before. */
const weeks = (t) => {
  if (!t.tracked) return `<td class="week">${none('no data')}</td>`;
  const all = t.weeks.slice(26), most = Math.max(...all, 1);
  return `<td class="week"><svg viewBox="0 0 26 18" preserveAspectRatio="none" role="img" aria-label="Busiest week: ${many(Math.max(...all), 'action')}"><path d="${all.map((v, i) => (v ? `M${i + .1} 18v${-Math.max(1.2, (v / most) * 18).toFixed(1)}h.8V18z` : '')).join('')}"/></svg></td>`;
};

/** A number below an axis stands in the middle of its line, but does not leave its column. */
const shift = (p, words, wide) => { const half = (String(words).length * 330) / wide; return p < half ? (p / half) * 50 : p > 100 - half ? 100 - ((100 - p) / half) * 50 : 50; };
const sortable = (k, name, title = '') => `<button type="button" class="by" data-sort="${k}" ${title ? `title="${esc(title)}"` : ''}>${name}</button>`;
const order = (k) => (state.sort.key === k ? (state.sort.down ? 'descending' : 'ascending') : 'none');
const head = (k, lead, unit) => {
  if (k === 'weeks') return `<th scope="col" class="week"><b>Per week</b><small>${SPAN}</small></th>`;
  if (k === 'docs') return '<th scope="col" class="w"><b>Docs</b></th>';
  if (words[k]) return `<th scope="col" class="w"><b>${words[k].name}</b><button type="button" class="box drop ${state[k].length ? 'set' : ''}" data-menu-in-table="${k}" aria-expanded="false">${state[k].length ? `${state[k].length} chosen` : 'Any'}</button></th>`;
  const a = AXES[k], on = order(k) !== 'none';
  return `<th scope="col" class="n ${k === lead ? 'lead' : ''} ${a.dot ? 'dot' : ''} ${on ? 'on' : ''}" aria-sort="${order(k)}">${sortable(k, a.name, a.says)}<small>${a.unit}</small>${k === 'score' ? '<span class="gap"></span>' : `<button type="button" class="brush" data-range="${k}" aria-expanded="false" aria-label="Filter by ${a.name.toLowerCase()}">${histogram(k)}</button>`}<span class="scale">${a.ticks.map(([p, v]) => `<i style="left:${p.toFixed(1)}%;transform:translateX(-${shift(p, v, unit * weight(k) - GAP).toFixed(0)}%)">${v}</i>`).join('')}</span></th>`;
};
/** Thin lines at the ticks of each axis, through all rows. */
const grid = (all) => all.map((k, i) => (AXES[k] ? `.lens tbody tr>:nth-child(${i + 2}){--grid-lines:${AXES[k].ticks.map(([p]) => `linear-gradient(var(--line),var(--line)) ${Math.min(100, p).toFixed(1)}% 0/1px 100% no-repeat`).join(',')}}` : '')).join('');

const csv = () => {
  const quote = (v) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s; };
  const keys = [...(state.scored ? ['score'] : []), ...NUMBERS];
  const value = (k, t) => (k === 'created' ? t.created : k === 'updated' ? t.updated : k === 'score' ? AXES.score.value(t).toFixed(1) : k === 'shared' && t.shared != null ? (t.shared * 100).toFixed(1) : AXES[k].value(t));
  return [['Tool', 'Repository', ...keys.map((k) => AXES[k].name), 'Task', 'Language', 'Licence', 'Documentation'], ...tools().map((t) => [t.name, t.repo, ...keys.map((k) => value(k, t)), words.tasks.csv(t), words.languages.csv(t), words.licences.csv(t), t.docs])].map((line) => line.map(quote).join(',')).join('\n');
};

// ------------------------------------------------------------------ The table itself

/**
 * Draw the table into `host`. `rows` says how many tools it shows before someone asks for all of them. With `answers`, the
 * questions choose the columns, and the sentence that answers them stands above the table. `left` stands at the side, next
 * to that choice, and `title` in the corner above the names. Returns { draw }, which the page calls after a change.
 */
export const lens = (host, { rows = () => 14, answers = false, left = '<h2>All tools as a table</h2>', title = '<p>Every column is a chart with its own axis. The histograms filter the list.</p>' } = {}) => {
  let all = false, wide = false, now = 'main';
  const names = Object.entries(SETS).flatMap(([k, s]) => [...(answers && k === 'all' ? [['years', YEARS.short]] : []), [k, (answers && QUESTIONS[k]?.short) || s.name]]);
  host.innerHTML = `<div class="lens ${answers ? 'asks-first' : ''}"><div class="left">${left}</div><div class="sets">${choice('set', 'Columns', Object.fromEntries(names), now)}<label class="show"><span>Show</span><select class="box" data-show></select></label></div>${answers ? '<p class="answer" hidden></p>' : ''}<div class="title">${title}</div><div class="frame" tabindex="0" role="region" aria-label="Table of tools"></div><div class="under"><button type="button" class="link" data-all></button><button type="button" class="link" data-csv>Copy as CSV</button><div class="reading"><span></span><ul class="legend" data-families></ul></div></div></div>`;
  const root = host.firstElementChild, frame = $('.frame', root), pick = $('[data-show]', root), answer = $('.answer', root), reading = $('.reading', root);
  /** The room for the columns next to the names. The first and the last one also keep their distance from the edges. */
  const room = () => frame.clientWidth - parseFloat(getComputedStyle(root).gridTemplateColumns) - 2 * (parseFloat(getComputedStyle($('.title', root)).paddingLeft) - GAP / 2);
  const unitOf = (total) => Math.max(LEAST, Math.floor(room() / total));
  const drawYears = () => {
    root.classList.remove('all'); root.classList.add('wide-open', 'in-years');
    press(root, 'set', now);
    answer.hidden = false; answer.innerHTML = YEARS.answer(true);
    frame.innerHTML = yearTable(unitOf(YEAR_COLUMNS), GAP);
    $('[data-all]', root).hidden = true;
    $('span', reading).textContent = CAVEAT; $('.legend', reading).hidden = true;
  };
  const draw = () => {
    if (now === 'years') { drawYears(); return; }
    $('span', reading).textContent = 'Columns with ticks at 10, 100, 1K have a logarithmic scale.'; $('.legend', reading).hidden = false;
    const list = tools(), keys = columnsOf(now, room()), own = mine(), n = all ? list.length : Math.min(list.length, rows()), left = frame.scrollLeft, up = frame.scrollTop;
    const lead = AXES[state.sort.key] ? state.sort.key : 'stars'; // On a phone the table shows one number at a time, the one it is sorted by.
    if (!keys.includes(lead)) keys.unshift(lead); // The number that gives the order is always there.
    const unit = unitOf(weights(keys));
    root.classList.toggle('all', all); root.classList.toggle('wide-open', wide); root.classList.remove('in-years');
    press(root, 'set', now);
    if (answers) { answer.hidden = !QUESTIONS[now]; answer.innerHTML = QUESTIONS[now]?.answer(true) ?? ''; }
    pick.innerHTML = `${options(wide ? '' : lead)}<option value="created" ${lead === 'created' && !wide ? 'selected' : ''}>Created</option><option value="updated" ${lead === 'updated' && !wide ? 'selected' : ''}>Last change</option><option value="" ${wide ? 'selected' : ''}>All columns</option>`;
    const row = (t, cls = '') => `<tr data-tool="${t.slug}" class="${cls}"><th scope="row"><i class="chip ${t.family}"></i><a href="#tool-${t.slug}">${breakable(t.name)}</a><span>${esc(t.owner)}</span><button type="button" class="add" data-basket="${t.slug}" aria-pressed="${collected().includes(t.slug)}" aria-label="Compare ${esc(t.name)}" title="Add to the comparison"></button></th>${keys.map((k) => (k === 'weeks' ? weeks(t) : k === 'docs' ? `<td class="w">${t.docs ? `<a href="${esc(t.docs)}">Open</a>` : none('none found')}</td>` : words[k] ? `<td class="w">${words[k].html(t)}</td>` : cell(k, t, state.sort.key === k, unit * weight(k) - GAP).replace('class="n', `class="n ${k === lead ? 'lead' : ''}`))).join('')}</tr>`;
    const named = now === 'main' || now === 'all', names = keys.map(groupOf), spans = names.map((g, i) => (g === names[i - 1] ? 0 : names.slice(i).findIndex((x) => x !== g)));
    frame.innerHTML = `<style>${grid(keys)}</style><table style="--row:${ROW}px;--unit:${unit}px"><thead>${named ? `<tr class="over"><td></td>${names.map((g, i) => (spans[i] ? `<th scope="colgroup" colspan="${spans[i] < 0 ? names.length - i : spans[i]}">${g}</th>` : '')).join('')}</tr>` : ''}<tr><th scope="col" class="corner" aria-sort="${order('name')}">${sortable('name', 'Tool')}</th>${keys.map((k) => head(k, lead, unit)).join('')}</tr></thead><tbody>${own ? row(own, 'mine') : ''}${list.slice(0, n).map((t) => row(t)).join('')}</tbody></table>${list.length ? '' : '<p class="nothing">No tool matches these filters. <button type="button" class="link" data-clear>Clear filters</button></p>'}`;
    frame.scrollLeft = left; frame.scrollTop = up;
    const more = $('[data-all]', root);
    more.hidden = list.length <= n && !all;
    more.textContent = all ? 'Show fewer' : `Show all ${list.length} tools`;
  };
  // A drag across a histogram picks a range, a click opens the filter with its two handles.
  let drag = null;
  root.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('[data-range]');
    if (!b || e.pointerType === 'touch') return;
    const { n } = AXES[b.dataset.range], r = b.getBoundingClientRect(), at = (x) => Math.max(0, Math.min(n, Math.round(((x - r.x) / r.width) * n)));
    drag = { k: b.dataset.range, from: at(e.clientX), x: e.clientX, moved: false };
    const move = (ev) => { if (!drag) return; if (Math.abs(ev.clientX - drag.x) > 4) drag.moved = true; if (drag.moved) { const to = at(ev.clientX); if (to !== drag.to) { drag.to = to; setRange(drag.k, drag.from, to, false); } } };
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); setTimeout(() => { drag = null; }); };
    addEventListener('pointermove', move); addEventListener('pointerup', up);
  });
  root.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const { sort: key, range, menuInTable: menu, set: columns } = b.dataset;
    if (key) { set({ sort: { key, down: state.sort.key === key ? !state.sort.down : key !== 'name' } }); $(`[data-sort="${key}"]`, root)?.focus({ preventScroll: true }); }
    if (range && !drag?.moved) openRange(b, range);
    if (menu) openMenu(b, menu);
    // The columns of a question start with the tools that lead on its first number.
    if (columns) { now = columns; frame.scrollLeft = 0; frame.scrollTop = 0; if (QUESTIONS[now]) set({ sort: { key: QUESTIONS[now].tabs[0], down: true } }); else draw(); }
    if ('all' in b.dataset) { all = !all; draw(); if (!all) root.scrollIntoView({ block: 'nearest' }); }
    if ('csv' in b.dataset) {
      const text = now === 'years' ? yearCsv() : csv();
      try { await navigator.clipboard.writeText(text); b.textContent = `Copied ${many(text.split('\n').length - 1, 'row')}`; } catch { const field = Object.assign(document.createElement('textarea'), { value: text, readOnly: true, className: 'csv' }); root.append(field); field.select(); }
    }
  });
  pick.addEventListener('change', () => { wide = !pick.value; if (pick.value) set({ sort: { key: pick.value, down: true } }); else { now = 'all'; draw(); } });
  tips(root, 'td.n, td.week', (td) => {
    const t = BY[td.parentNode.dataset.tool];
    if (!t) return td.dataset.tip ? esc(td.dataset.tip) : null; // A year, not a tool.
    const k = td.classList.contains('week') ? 'weeks' : $('thead tr:last-child', root).children[td.cellIndex].querySelector('[data-sort]')?.dataset.sort;
    if (k === 'weeks') return t.tracked ? lines(`${t.name}\nBusiest week: ${many(Math.max(...t.weeks.slice(26)), 'action')}`) : null;
    if (k === 'created' || k === 'updated') return lines(`${t.name}\n${k === 'created' ? 'Created' : 'Last change'} on ${day(t[k])}`);
    return !k || AXES[k].value(t) == null ? null : lines(`${t.name}\n${says(k, t)}`);
  });
  draw();
  requestAnimationFrame(() => { if (root.isConnected) draw(); }); // Now the page knows how much room there is.
  return { draw };
};
