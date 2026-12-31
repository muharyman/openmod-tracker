// SPDX-FileCopyrightText: openmod-tracker contributors
//
// SPDX-License-Identifier: MIT

// All tools together, year by year. The last year is not over, so its column is fainter and its number is compared with
// the same months of the year before. The home page shows some of these charts and the Ecosystem page all of them.

import { change, many, month, monthShort, num, round, sum, versus } from './ui.js';
import { ecosystem, installMonths, site, TOOLS } from './data.js';
import { bars } from './charts.js';
import { barred } from './plots.js';

const { years } = ecosystem, LAST = +site.end.slice(0, 4), FULL = LAST - 1; // The last year that is over.
/** "26 September", the day up to which we know the work of this year. */
const TODAY = `${+site.end.slice(8, 10)} ${month(site.end).split(' ')[0]}`, DAY = TODAY.replace(/ (...).*/, ' $1');

/** Installs come from another source, which starts and ends in other months. Early in a year it can still be in the old one. */
const { installs } = years, COUNTED = installs.start + installs.values.length - 1;
const span = ([from, to], year) => (from === '01' && to === '12' ? String(year) : `${from === to ? '' : `${monthShort(`${year}-${from}`).slice(0, 3)}\u2013`}${monthShort(`${year}-${to}`)}`);
const INSTALLED = { spans: installs.months.map((m, i) => span(m, installs.start + i)), part: installs.months.map(([a, b], i) => (a === '01' && b === '12' ? -1 : i)).filter((i) => i >= 0) };

/** Each series has a name, what one of it is called, and what it counts. */
export const YEARLY = {
  installs: { name: 'Installs', one: 'install', unit: 'since May 2024', says: 'Package installs, counted since May 2024' },
  contributors: { name: 'Contributors', one: 'contributor', unit: 'wrote a commit', says: 'People who wrote a commit' },
  beginners: { name: 'New contributors', one: 'new contributor', unit: 'first commit', says: 'People who wrote their first commit' },
  commits: { name: 'Commits', one: 'commit', unit: 'changes saved', says: 'Changes that people saved' },
  pulls: { name: 'Pull requests', one: 'pull request', unit: 'changes offered', says: 'Changes that people offered to a project' },
  active: { name: 'Active tools', one: 'active tool', unit: 'with a commit', says: 'Tools with at least one commit' },
  people: { name: 'Active people', one: 'person', more: 'people', unit: 'any contribution', says: 'People who wrote a commit, an issue, a review or a comment' },
  issues: { name: 'Issues', one: 'issue', unit: 'reported', says: 'Mistakes, questions and wishes that people reported' },
  reviews: { name: 'Reviews', one: 'review', unit: 'changes read', says: 'Changes that people read before they went in' },
  comments: { name: 'Comments', one: 'comment', unit: 'answers', says: 'Answers to an issue or a pull request' },
  stars: { name: 'New stars', one: 'star', unit: 'given', says: 'People who starred a tool' },
  tools: { name: 'New tools', one: 'new tool', unit: 'first code published', says: 'Tools whose repository began in that year' },
};
const at = (key, year) => years[key][year - years.start];

/** What the last full year and the current one say, in two sentences. */
const note = (key) => {
  if (key === 'installs') return `<b>${num(installs.last)} in ${INSTALLED.spans.at(-1)}</b>, ${versus(installs.last, installs.same, `in the same months of ${COUNTED - 1}`)}.`;
  const now = at(key, FULL), first = `<b>${num(now)} in ${FULL}</b>, ${versus(now, at(key, FULL - 1), `in ${FULL - 1}`)}.`;
  return years.same[key] == null ? first : `${first} ${LAST} to ${TODAY}: ${num(at(key, LAST))}, ${versus(at(key, LAST), years.same[key], 'at that time last year')}.`;
};

/** One chart with a column per year. `from` is the first year that it shows. `named: false` leaves out the name of its axis. */
export const yearly = (key, { from = years.start, tall = null, named = true } = {}) => {
  const { name, one, more } = YEARLY[key];
  if (key === 'installs') {
    const { spans, part } = INSTALLED;
    return bars(installs.values, { axis: named ? 'Installs per year' : '', label: (i) => spans[i], text: (v) => many(v, one), marks: spans.map((s, i) => [i, s.replace(/^(\S+) (\d+)$/, '$2\n$1')]), part, written: true, tall, says: `Installs per year: ${spans.map((s, i) => `${s} ${num(installs.values[i])}`).join(', ')}` });
  }
  const start = Math.max(from, years.start), values = years[key].slice(start - years.start);
  return bars(values, { axis: named ? `${name} per year` : '', label: (i) => `${start + i}${start + i === LAST ? `, until ${TODAY}` : ''}`, text: (v) => many(v, one, more), marks: values.map((_, i) => [i, String(start + i)]), part: true, written: true, tall, says: `${name} per year: ${values.map((v, i) => `${start + i} ${num(v)}`).join(', ')}` });
};

/** A chart in a card, with its name, what it counts, and what the numbers say. */
export const yearCard = (key, options) => `<section class="cell year" aria-label="${YEARLY[key].name} per year"><h3>${YEARLY[key].name}</h3><p class="def">${YEARLY[key].says}</p>${yearly(key, options)}<p class="note">${note(key)}</p></section>`;

// ------------------------------------------------------------------ The same numbers as a table, the newest year first

/** The years of a series: { year, v, part, against }. `part` says which months an incomplete year covers. */
export const byYear = (key) => {
  const own = key === 'installs', start = own ? installs.start : years.start, values = own ? installs.values : years[key];
  return values.map((v, i) => {
    const year = start + i, last = i === values.length - 1, before = values[i - 1], same = own ? installs.same : years.same[key];
    const part = own ? (INSTALLED.part.includes(i) ? INSTALLED.spans[i].replace(` ${year}`, '') : '') : last ? `to ${DAY}` : '';
    const known = last ? same != null : before != null && !(own && INSTALLED.part.includes(i - 1));
    const [from, to] = own ? installs.months[i] : ['01', '12'], short = from !== '01' ? `from ${monthShort(`${year}-${from}`).slice(0, 3)}` : to !== '12' ? `to ${monthShort(`${year}-${to}`).slice(0, 3)}` : '';
    return { year, v, part, short, same: last ? same : null, against: known ? change(v, last ? same : before) : '' };
  }).reverse();
};
const COLUMNS = ['installs', 'contributors', 'beginners', 'commits', 'pulls', 'issues', 'stars', 'active'];
export const YEAR_COLUMNS = COLUMNS.length;
const TABLE = Object.fromEntries(COLUMNS.map((k) => { const all = byYear(k); return [k, { most: Math.max(...all.map(({ v }) => v)), of: Object.fromEntries(all.map((r) => [r.year, r])) }]; }));
const newest = Array.from({ length: LAST - years.start + 1 }, (_, i) => LAST - i);

/** All years as small columns, for the head of the table. A year has the same place for every number. */
const trend = (k) => { const { most, of } = TABLE[k], tall = (v) => round(Math.max(1.5, (v / most) * 24)); return `<svg viewBox="0 0 ${newest.length * 10} 24" preserveAspectRatio="none" aria-hidden="true">${newest.filter((y) => of[y]).map((y) => `<rect x="${(y - years.start) * 10 + 1}" width="8" y="${round(24 - tall(of[y].v))}" height="${tall(of[y].v)}" class="${of[y].part ? 'partial' : ''}"/>`).join('')}</svg>`; };

/**
 * Every year with all numbers, each with its bar. The current year stands next to the same months of the year before.
 * A column is `unit` pixels wide, and `gap` of them part it from the next one. Installs have no bar, because we know each
 * of their years for other months, which stand beside the number.
 */
export const yearTable = (unit, gap) => {
  const cell = (k, v, part, tip, short) => {
    const p = (v / TABLE[k].most) * 100, words = num(v);
    return k === 'installs' ? `<td class="n" data-tip="${tip}">${words}${short ? ` <small>${short}</small>` : ''}</td>` : `<td class="n ${part ? 'partial' : ''} ${barred(p, words, unit - gap)}" style="--p:${p.toFixed(1)}%" data-tip="${tip}">${words}</td>`;
  };
  const none = '<td class="n"><span class="none">no data</span></td>';
  const line = (year) => `<tr><th scope="row">${year}${year === LAST ? ` <small>to ${DAY}</small>` : ''}</th>${COLUMNS.map((k) => { const r = TABLE[k].of[year]; return r ? cell(k, r.v, r.part, `${YEARLY[k].name} in ${year}${r.part ? `, ${r.part}` : ''}: ${num(r.v)}`, r.short) : none; }).join('')}</tr>`;
  const same = `<tr class="same"><th scope="row">${LAST - 1} <small>to ${DAY}</small></th>${COLUMNS.map((k) => { const r = TABLE[k].of[LAST]; return r?.same == null ? none : cell(k, r.same, true, `${YEARLY[k].name} in the same months of ${LAST - 1}: ${num(r.same)}`, r.short); }).join('')}</tr>`;
  return `<table class="by-year" style="--row:30px;--unit:${unit}px"><thead><tr><th scope="col" class="corner"><b>Year</b><small>all tools together</small></th>${COLUMNS.map((k) => `<th scope="col"><b>${YEARLY[k].name}</b><small>${YEARLY[k].unit}</small><span class="gap">${trend(k)}</span><span class="scale" aria-hidden="true"><i>${years.start}</i><i>${LAST}</i></span></th>`).join('')}</tr></thead><tbody>${newest.map((y) => line(y) + (y === LAST ? same : '')).join('')}</tbody></table>`;
};
export const yearCsv = () => [['Year', ...COLUMNS.map((k) => YEARLY[k].name)], ...newest.map((y) => [y === LAST ? `${y} to ${TODAY}` : y, ...COLUMNS.map((k) => TABLE[k].of[y]?.v ?? '')])].map((line) => line.join(',')).join('\n');
/** One series with the change of each year, for the table beside its chart. */
export const yearRows = (key, room) => {
  const all = byYear(key), most = Math.max(...all.map(({ v }) => v));
  return `<thead><tr><th scope="col">Year</th><th scope="col"><b>${YEARLY[key].name}</b><small>${YEARLY[key].unit}</small></th><th scope="col"><b>Change</b><small>year on year</small></th></tr></thead><tbody>${all.map(({ year, v, part, against }) => { const p = (v / most) * 100; return `<tr><th scope="row">${year}${part ? ` <small>${part}</small>` : ''}</th><td class="n on ${part ? 'partial' : ''} ${barred(p, num(v), room)}" style="--p:${p.toFixed(1)}%">${num(v)}</td><td>${against || '<span class="none">no data</span>'}</td></tr>`; }).join('')}</tbody>`;
};

/** The same numbers the other way round: a row for each series, and the years from left to right as in the charts. */
const ROWS = ['installs', 'contributors', 'beginners', 'people', 'active', 'tools', 'commits', 'pulls', 'issues', 'reviews', 'comments', 'stars'];
export const yearMatrix = () => {
  const full = Array.from({ length: LAST - years.start }, (_, i) => years.start + i), none = '<span class="none" aria-label="no data">–</span>';
  const line = (key) => {
    const all = Object.fromEntries(byYear(key).map((r) => [r.year, r])), now = all[LAST], cell = (r) => (r ? `${num(r.v)}${r.short ? `<small>${r.short}</small>` : ''}` : none);
    return `<tr><th scope="row" data-tip="${YEARLY[key].name}\n${YEARLY[key].says}">${YEARLY[key].name}<small>${YEARLY[key].unit}</small></th>${full.map((y) => `<td>${cell(all[y])}</td>`).join('')}<td class="same">${now?.same == null ? none : `${num(now.same)}${now.short ? `<small>${now.short}</small>` : ''}`}</td><td class="now">${cell(now)}${now?.against ? `<small class="versus">${now.against}</small>` : ''}</td><td class="now">${now?.against || none}</td></tr>`;
  };
  return `<table class="matrix-years"><thead><tr><th scope="col">Number</th>${full.map((y) => `<th scope="col">${y}</th>`).join('')}<th scope="col" class="same">${LAST - 1}<small>to ${DAY}</small></th><th scope="col" class="now">${LAST}<small>to ${DAY}</small></th><th scope="col" class="now">Change</th></tr></thead><tbody>${ROWS.map(line).join('')}</tbody></table>`;
};
export const SAME = `The second line of ${LAST} compares it with the same months of ${LAST - 1}. Move the table to see the years before.`;

const lastTwelve = (from, to) => sum(TOOLS.map((t) => sum((t.installs ?? []).slice(from, to))));
const NOW = lastTwelve(-12, undefined), BEFORE = lastTwelve(-24, -12);
const large = (v) => (v >= 1e6 ? `${round(v / 1e6)} million` : num(v));
/** The answer to the question how the ecosystem develops. `more` adds how many tools take part. */
export const inYears = (more = false) => {
  const people = at('contributors', FULL), before = at('contributors', FULL - 1), over = years.active.slice(0, FULL - years.start + 1), peak = Math.max(...over), when = years.start + over.lastIndexOf(peak), now = at('active', FULL);
  const grew = Math.round((NOW / BEFORE - 1) * 100);
  const first = `Installs ${grew < 0 ? 'fell' : 'grew'} by ${Math.abs(grew)}% to <b>${large(NOW)}</b> in the year to ${month(installMonths.at(-1))}. <b>${num(people)} people</b> wrote code in ${FULL}, after ${num(before)} in ${FULL - 1}.`;
  return more ? `${first} <b>${now} tools</b> were active in ${FULL}, ${when < FULL ? `after a peak of ${peak} in ${when}` : 'more than ever before'}.` : first;
};
export const CAVEAT = `Fainter columns are years that we know only in part. The numbers are for all ${ecosystem.tracked} repositories that we can follow today, whatever the filters say. Tools that disappeared are missing from the early years, and very new ones can be missing from the last.`;
