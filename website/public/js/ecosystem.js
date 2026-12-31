// SPDX-FileCopyrightText: openmod-tracker contributors
//
// SPDX-License-Identifier: MIT

// All tools together: how the numbers develop per year and per month, where the people are, and how the tools divide.

import { $, $$, addMonths, change, contents, day, esc, jumps, many, month, num, part, percent, plain, round, sum, versus } from './ui.js';
import { CHECKS, ecosystem, FAMILIES, installMonths, LICENCE_GROUPS, MEASURES, site, TOOLS, WORK, world } from './data.js';
import { bars, choice, legend, lists, monthMarks, press, rows, TYPES, watch, worldMap } from './charts.js';
import { COLOURS } from './list.js';
import { columns } from './plots.js';
import { CAVEAT, inYears, SAME, yearCard, yearMatrix } from './years.js';

const { users } = ecosystem;

const perYear = () => part('years', plain ? 'Per year' : 'How do the key numbers develop per year?', `${plain ? '' : `<p class="answer">${inYears(true)}</p>`}<p>All ${ecosystem.tracked} tools that we can follow, from ${ecosystem.years.start} to ${day(site.end)}.</p>`, `<div class="two-up aligned">${['installs', 'contributors', 'beginners', 'active', 'commits', 'pulls'].map((k) => yearCard(k)).join('')}</div>
  <div class="cell"><h3>All numbers per year</h3><div class="scroll" tabindex="0" role="region" aria-label="All numbers per year">${yearMatrix()}</div><p class="note on-phone">${SAME}</p></div><p class="note">${CAVEAT.replace(', whatever the filters say', '')}</p>`);

// ------------------------------------------------------------------ Per month

const { monthly } = ecosystem, INSTALLS = installMonths.map((_, i) => sum(TOOLS.map((t) => t.installs?.[i])));
const all = (period) => sum(WORK.map((k) => period[k]));
const SERIES = Object.fromEntries(Object.entries({
  work: { name: 'All work', one: 'action', values: monthly.commits.map((_, i) => sum(WORK.map((k) => monthly[k][i]))), now: all(ecosystem.year), before: all(ecosystem.before) },
  commits: { name: 'Commits', one: 'commit' },
  pulls: { name: 'Pull requests', one: 'pull request' },
  issues: { name: 'Issues', one: 'issue' },
  reviews: { name: 'Reviews', one: 'review' },
  comments: { name: 'Comments', one: 'comment' },
  people: { name: 'Active people', one: 'person', more: 'people' },
  stars: { name: 'Stars', one: 'star' },
  forks: { name: 'Forks', one: 'fork' },
  installs: { name: 'Installs', one: 'install', values: INSTALLS, start: installMonths[0], now: sum(INSTALLS.slice(-12)), before: sum(INSTALLS.slice(-24, -12)) },
}).map(([key, series]) => [key, { values: monthly[key], start: monthly.start, now: ecosystem.year[key], before: ecosystem.before[key], ...series }]));

const time = () => part('time', plain ? 'Per month' : 'How active are the tools, month by month?', '<p class="answer"><b id="time-title"></b> The buttons show the sum of the past year, and how it compares with the year before.</p>',
  `<div class="cell"><div class="figures" role="group" aria-label="What the chart shows">${Object.entries(SERIES).map(([key, s]) => `<button type="button" data-series="${key}" aria-pressed="${key === 'work'}"><span>${s.name}</span><b class="fig">${num(s.now)}</b><small>${change(s.now, s.before)}</small></button>`).join('')}</div><div id="series"></div></div>`);
/** What the last month of installs says next to the month before, and which tool leads. */
const lastInstalls = () => {
  const [before, now] = INSTALLS.slice(-2), last = month(installMonths.at(-1)), some = TOOLS.filter((t) => t.installs), top = some.reduce((a, b) => ((b.installs.at(-1) ?? 0) > (a.installs.at(-1) ?? 0) ? b : a));
  return `In ${last} there were ${num(now)}, ${versus(now, before, 'the month before')}. ${esc(top.name)} had the most (${num(top.installs.at(-1))}). We have monthly numbers for ${some.length} tools, and they add up to ${num(sum(INSTALLS))} since ${month(installMonths[0])}.`;
};
const drawTime = (root, key) => {
  const { name, one, more, values, start, now, before } = SERIES[key], most = Math.max(...values), end = addMonths(start, values.length - 1), open = end === site.end.slice(0, 7);
  $('#time-title', root).textContent = `${name}: ${change(now, before)} in the past year.`;
  $('#series', root).innerHTML = `${bars(values, { axis: `${name} per month`, label: (i) => month(addMonths(start, i)), text: (v) => many(v, one, more), says: `${name} per month from ${month(start)} to ${month(end)}`, marks: monthMarks(start, values.length), tall: 260, part: open })}
  <p class="note">The highest month is ${month(addMonths(start, values.indexOf(most)))} with ${many(most, one, more)}. ${key === 'installs' ? lastInstalls() : open ? `The last month ends on ${day(site.end)}.` : ''}</p>`;
};

// ------------------------------------------------------------------ The people

/** People per country, for everyone or for one sector. */
const perCountry = (type) => (type === 'all' ? users.countries : Object.fromEntries(Object.entries(ecosystem.countryTypes).map(([code, types]) => [code, types[type] ?? 0]).filter(([, n]) => n)));
const [MOST, HOW_MANY] = Object.entries(users.types).filter(([type]) => TYPES[type]).sort((a, b) => b[1] - a[1])[0];

const people = () => part('people', plain ? 'People' : 'Who uses and builds the tools?', `<p class="answer"><b>${num(users.total)} people</b> in ${Object.keys(users.countries).length} countries starred, forked or worked on at least one of the ${ecosystem.tracked} tools that we can follow. ${TYPES[MOST]} are the largest known group with ${num(HOW_MANY)} people.</p>
  <div class="keys" role="group" aria-labelledby="by-sector"><h3 id="by-sector">People on the map</h3>${Object.entries({ all: 'Everyone', ...TYPES }).map(([k, name]) => `<button type="button" data-type="${k}" aria-pressed="${k === 'all'}"><span>${name}</span><span>${num(sum(Object.values(perCountry(k))))}</span></button>`).join('')}</div>`,
  `<div class="cell"><div id="map"><svg class="world" viewBox="22 8 956 440"></svg></div></div>
  <p class="note">The area of a circle shows the number of people in a country. ${num(users.located)} people say where they live and ${num(users.employed)} where they work. We read the sector from their profile, so some end up in the wrong one.</p><div id="crowd"></div>`);

// ------------------------------------------------------------------ How the work and the installs divide

const divide = (value) => {
  const some = TOOLS.map((t) => ({ t, v: value(t) })).filter(({ v }) => v).sort((a, b) => b.v - a.v), total = sum(some.map(({ v }) => v));
  let run = 0;
  return { some, total, half: some.findIndex(({ v }) => (run += v) >= total / 2) + 1 };
};
const cut = ({ some, total, half }, name, one, note) => {
  const share = (v) => `${((v / total) * 100).toFixed(1)}%`, shown = some.filter(({ v }, i) => i < half || v / total > .004), rest = some.length - shown.length, left = total - sum(shown.map(({ v }) => v));
  return `<div class="cell cut"><h3>${name}</h3><p class="def">${note}</p><div class="cut-bar">${shown.map(({ t, v }, i) => `<a href="#tool-${t.slug}" tabindex="-1" aria-hidden="true" class="${i < half ? 'big' : ''}" style="flex:${v}" data-tip="${esc(`${t.name}\n${many(v, one)}, ${share(v)} of all`)}"></a>`).join('')}${rest ? `<span style="flex:${left}" data-tip="${esc(`${rest} smaller tools\n${percent(left / total)} of all`)}"></span>` : ''}</div>
  <ol class="cut-list">${some.slice(0, half).map(({ t, v }) => `<li><a href="#tool-${t.slug}">${esc(t.name)}</a> ${share(v)}</li>`).join('')}</ol></div>`;
};
const shares = () => {
  const work = divide((t) => t.work), installs = divide((t) => sum((t.installs ?? []).slice(-12)));
  return part('shares', plain ? 'Concentration' : 'How much rests on a few tools?', `<p class="answer"><b>Half of the work goes into ${many(work.half, 'tool')}, and half of the installs to ${installs.half}.</b> They stand at the left of each bar, in the stronger colour. A smaller tool may still fit your study better.</p>`,
    `${cut(work, 'Work', 'action', `${num(work.total)} actions in the past year on ${work.some.length} tools`)}${cut(installs, 'Installs', 'install', `${num(installs.total)} installs in the 12 months to ${month(installMonths.at(-1))} of ${installs.some.length} tools`)}`);
};

// ------------------------------------------------------------------ All tools in groups

const count = (test) => TOOLS.filter(test).length;
/** Put each tool in the group with the highest floor that it reaches. */
const floors = (value, steps, none) => ({ of: (t) => { const v = value(t); return v == null ? none : steps.findLast(([from]) => v >= from)[1]; }, order: [...steps.map(([, name]) => name), none] });
const LANGUAGES = ['Python', 'Julia', 'C++', 'GAMS', 'MATLAB', 'Java'];
const security = MEASURES.security.value, middle = TOOLS.map(security).filter((v) => v != null).sort((a, b) => a - b);

const SORTS = {
  language: { name: 'Language', of: (t) => (t.language ? (LANGUAGES.includes(t.language) ? t.language : 'Other') : 'Not detected'), order: [...LANGUAGES, 'Other', 'Not detected'], says: () => `${count((t) => t.language === 'Python')} of ${TOOLS.length} tools are written in Python` },
  licence: { name: 'Licence', of: (t) => LICENCE_GROUPS[t.licenceGroup].name, order: Object.values(LICENCE_GROUPS).map((g) => g.name), says: () => `${count((t) => t.licenceGroup === 'permissive')} of ${TOOLS.length} tools have a permissive licence` },
  age: { name: 'First year', ...floors((t) => +t.created.slice(0, 4), [[0, 'to 2014'], ...Array.from({ length: +site.end.slice(0, 4) - 2014 }, (_, i) => [2015 + i, String(2015 + i)])], ''), says: () => { const n = {}; TOOLS.forEach((t) => { const y = t.created.slice(0, 4); n[y] = (n[y] ?? 0) + 1; }); const [y, v] = Object.entries(n).sort((a, b) => b[1] - a[1])[0]; return `Most new tools appeared in ${y}: ${v}`; } },
  windows: { name: 'Activity', ...floors((t) => (t.tracked ? t.lit : null), [[0, 'None'], [1, 'Some weeks'], [9, 'A third'], [18, 'Most weeks'], [26, 'All year']], 'Unknown'), says: () => `Nobody worked on ${count((t) => t.tracked && !t.work)} tools in the past year` },
  carriers: { name: 'Team', ...floors((t) => (t.year.commits ? t.carriers : null), [[1, '1 person'], [2, '2 people'], [3, '3 people'], [4, '4 or more']], 'No commits'), says: () => `One person writes half of the commits of ${count((t) => t.carriers === 1)} tools` },
  security: { name: 'Security', ...floors(security, [[0, 'Below 2'], [2, '2 to 3'], [3, '3 to 4'], [4, '4 to 5'], [5, '5 to 6'], [6, '6 to 7'], [7, '7 and up']], 'Not judged'), says: () => `Half of the tools score ${middle[Math.floor(middle.length / 2)].toFixed(1)} of 10 or less for security` },
};

const groups = () => part('groups', plain ? 'All tools' : 'What kinds of tools are there?', '<p class="answer"><b id="groups-title"></b></p>',
  `<div class="cell"><div class="picks">${choice('sort', 'Group the tools by', Object.fromEntries(Object.entries(SORTS).map(([k, s]) => [k, s.name])), 'language')}</div><div class="plot tall" id="groups"></div>${legend(Object.entries(FAMILIES).map(([k, { name }]) => ({ name, colour: COLOURS[k], cls: k })))}
  <details class="more"><summary>The tools in each group</summary><dl id="members"></dl></details></div>`);
const drawGroups = (root, key) => {
  const { of, order, name, says } = SORTS[key], some = order.map((group) => ({ group, all: TOOLS.filter((t) => of(t) === group) })).filter(({ all }) => all.length), kinds = Object.keys(FAMILIES);
  $('#groups-title', root).textContent = `${says()}.`;
  columns($('#groups', root), some.map(({ group, all }) => ({ name: group, value: all.length, parts: kinds.map((k) => ({ v: all.filter((t) => t.family === k).length, colour: COLOURS[k], cls: k })), tip: `${name}: ${group}\n${many(all.length, 'tool')}\n${kinds.map((k) => [FAMILIES[k].name, all.filter((t) => t.family === k).length]).filter(([, n]) => n).map(([k, n]) => `${k}: ${n}`).join('\n')}` })), { axis: 'Number of tools', thick: 44, whole: true, says: `Tools by ${name.toLowerCase()}: ${some.map(({ group, all }) => `${group} ${all.length}`).join(', ')}` });
  $('#members', root).innerHTML = some.map(({ group, all }) => `<div><dt>${esc(group)}, ${all.length}</dt><dd>${all.map((t) => `<a href="#tool-${t.slug}">${esc(t.name)}</a>`).join(', ')}</dd></div>`).join('');
};

// ------------------------------------------------------------------ Security

const habits = () => {
  const checks = Object.entries(ecosystem.security).filter(([check]) => CHECKS[check]).map(([check, [mean, judged, zeros]]) => ({ check, mean, judged, zeros, share: zeros / judged })), policy = ecosystem.security['Security-Policy'];
  const missing = checks.filter((c) => c.share >= .5).sort((a, b) => b.share - a.share), fine = checks.filter((c) => c.mean >= 7.5).sort((a, b) => b.mean - a.mean);
  const row = (c, value) => ({ name: CHECKS[c.check].short, value, tip: `${CHECKS[c.check].name}\n${c.zeros} of ${c.judged} tools score zero\n${c.mean.toFixed(1)} of 10 on average` });
  return part('habits', plain ? 'Security' : 'Which security habits are missing?', `<p class="answer"><b>${policy[2]} of ${policy[1]} tools do not say how to report a security problem.</b> The OpenSSF Scorecard checks the habits of each project. Some of the missing ones are easy to add, such as a short file that says whom to tell about a problem.</p>`,
    `<div class="two-up"><div class="cell"><h3>Most often missing</h3><p class="def">Share of the tools that score zero</p>${rows(missing.map((c) => row(c, c.share)), { top: 1, text: (r) => percent(r.value) })}</div>
    <div class="cell"><h3>Most often in place</h3><p class="def">Average score, from 0 to 10</p>${rows(fine.map((c) => row(c, c.mean)), { top: 10, text: (r) => r.value.toFixed(1) })}
    <div class="go"><a class="btn second" href="#tools-safe">Rank the tools by security and team</a></div></div></div>`);
};

// ------------------------------------------------------------------ Everything together

export const title = () => 'Ecosystem';
export let ready = null;

export const show = (main) => {
  main.innerHTML = `<div class="eco">${contents('<h1>Ecosystem</h1>')}${perYear()}${time()}${people()}${shares()}${groups()}${habits()}</div>`;
  const root = main.firstElementChild, jump = jumps(root), years = $('.scroll', root);
  // On a phone the table starts with the newest year. The first column takes the room that is left, so that none is cut.
  const newest = () => {
    const table = $('table', years), [first, ...others] = $$('thead th', years), wide = (cell) => cell.getBoundingClientRect().width;
    table.style.setProperty('--room', '0px');
    let room = years.clientWidth - wide(first);
    while (others.length && room >= wide(others.at(-1))) room -= wide(others.pop());
    if (others.length) table.style.setProperty('--room', `${room}px`);
    years.scrollLeft = years.scrollWidth;
  };
  newest();
  jump.name({ years: 'Per year', time: 'Per month', people: 'People', shares: 'Concentration', groups: 'All tools', habits: 'Security' });
  let map = null, drawn = null, type = 'all', sort = 'language';
  watch(root, (e) => drawn?.near(e));
  const drawMap = () => { const place = $('#map', root); drawn = worldMap(map, perCountry(type), { across: Math.max(300, place.clientWidth) }); place.innerHTML = drawn.markup; };
  ready = world().then((data) => {
    if (!root.isConnected) return;
    map = data;
    drawMap();
    $('#crowd', root).innerHTML = lists(users, map);
  }).catch((error) => { console.error(error); if (root.isConnected) $('#map', root).innerHTML = '<p class="wait">The map did not load. Check your connection and load the page again.</p>'; });
  drawTime(root, 'work');
  drawGroups(root, sort);
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button')?.dataset ?? {};
    if (b.type && map) { type = b.type; press(root, 'type', type); drawMap(); }
    if (b.series) { press(root, 'series', b.series); drawTime(root, b.series); }
    if (b.sort) { sort = b.sort; press(root, 'sort', sort); drawGroups(root, sort); }
  });
  let wide = root.clientWidth;
  const sizes = new ResizeObserver(() => { if (Math.abs(root.clientWidth - wide) < 3) return; wide = root.clientWidth; newest(); drawGroups(root, sort); if (map) drawMap(); });
  sizes.observe(root);
  return () => { jump.stop(); sizes.disconnect(); };
};
