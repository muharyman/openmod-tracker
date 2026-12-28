// SPDX-FileCopyrightText: openmod-tracker contributors
//
// SPDX-License-Identifier: MIT

// All tools together: where the people live, how the work changes, and how the tools divide.

import { $, $$, addMonths, calm, change, day, esc, many, month, num, opens, part, percent, round, sum, toolAt } from './ui.js';
import { BY, ecosystem, FAMILIES, installMonths, LICENCE_GROUPS, site, TOOLS, WORK, world } from './data.js';
import { MEASURES } from './score.js';
import { bars, legend, choice, monthMarks, press, rows, watch } from './charts.js';
import { CHECKS } from './checks.js';
import { box } from './iso.js';
import { jumpBar, jumps } from './jump.js';
import { RATIO, worldMap } from './map.js';
import { lists, TYPES } from './people.js';

const { users } = ecosystem;

// ------------------------------------------------------------------ The world

/** People per country, for everyone or for one sector. */
const perCountry = (type) => (type === 'all' ? users.countries : Object.fromEntries(Object.entries(ecosystem.countryTypes).map(([code, types]) => [code, types[type] ?? 0]).filter(([, n]) => n)));

const globe = () => `<section class="globe" aria-label="People per country">
  <div class="panel">
    <div><h1>Ecosystem</h1>
    <p>${num(users.total)} people starred, forked or worked on at least one of the ${TOOLS.length} tools. Each tower on the map counts the people in one country. ${num(users.located)} of them say where they live.</p></div>
    <div class="keys" role="group" aria-labelledby="by-sector"><h2 id="by-sector">People on the map</h2>${Object.entries({ all: 'Everyone', ...TYPES }).map(([k, name]) => `<button type="button" data-type="${k}" aria-pressed="${k === 'all'}"><span>${name}</span><span>${num(sum(Object.values(perCountry(k))))}</span></button>`).join('')}</div>
  </div>
  <div class="red" id="map"><svg class="world" viewBox="22 0 956 480"></svg></div></section>`;

const crowd = (map) => {
  const [most, n] = Object.entries(users.types).filter(([type]) => TYPES[type]).sort((a, b) => b[1] - a[1])[0];
  return part('crowd', 'People', `<p><strong>${TYPES[most]} are the largest known group, with ${num(n)} people.</strong> ${num(users.employed)} people say where they work. We read the sector from their profile, so some end up in the wrong one.</p>`, lists(users, map));
};

// ------------------------------------------------------------------ Work over time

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

const time = () => part('time', 'Activity', `<p><strong id="time-title"></strong> The first number is for the past year, the second compares it with the year before.</p><p>Only the ${ecosystem.tracked} repositories that we can follow today count, so tools that disappeared are missing from the early years.</p>`,
  `<div class="figures" role="group" aria-label="What the chart shows">${Object.entries(SERIES).map(([key, s]) => `<button type="button" data-series="${key}" aria-pressed="${key === 'work'}"><span>${s.name}</span><b class="fig">${num(s.now)}</b><small>${change(s.now, s.before)}</small></button>`).join('')}</div><div id="series"></div>`);
const drawTime = (root, key) => {
  const { name, one, more, values, start, now, before } = SERIES[key], most = Math.max(...values), end = addMonths(start, values.length - 1), open = end === site.end.slice(0, 7);
  $('#time-title', root).textContent = `${name}: ${change(now, before)} in the past year.`;
  $('#series', root).innerHTML = `${bars(values, { label: (i) => month(addMonths(start, i)), text: (v) => many(v, one, more), says: `${name} per month from ${month(start)} to ${month(end)}`, marks: monthMarks(start, values.length), tall: 240, part: open })}
  <p class="note">${name} per month since ${month(start)}. The highest bar is ${month(addMonths(start, values.indexOf(most)))} with ${many(most, one, more)}. ${open ? `The last month ends on ${day(site.end)}.` : `The package indexes give us numbers until ${month(end)}.`}</p>`;
};

// ------------------------------------------------------------------ How the work and the installs divide

const divide = (value) => {
  const some = TOOLS.map((t) => ({ t, v: value(t) })).filter(({ v }) => v).sort((a, b) => b.v - a.v), total = sum(some.map(({ v }) => v));
  let run = 0;
  return { some, total, half: some.findIndex(({ v }) => (run += v) >= total / 2) + 1 };
};
const cut = ({ some, total, half }, name, one, note) => {
  const share = (v) => `${((v / total) * 100).toFixed(1)}%`, shown = some.filter(({ v }, i) => i < half || v / total > .004), rest = some.length - shown.length, left = total - sum(shown.map(({ v }) => v));
  return `<div class="cut"><h3>${name}</h3><p class="soft">${note}</p><div class="cut-bar">${shown.map(({ t, v }, i) => `<a href="#tool-${t.slug}" tabindex="-1" aria-hidden="true" class="${i < half ? 'big' : ''}" style="flex:${v}" data-tip="${esc(`${t.name}\n${many(v, one)}, ${share(v)} of all`)}"></a>`).join('')}${rest ? `<span style="flex:${left}" data-tip="${esc(`${rest} smaller tools\n${percent(left / total)} of all`)}"></span>` : ''}</div>
  <ol class="cut-list">${some.slice(0, half).map(({ t, v }) => `<li><a href="#tool-${t.slug}">${esc(t.name)}</a> ${share(v)}</li>`).join('')}</ol></div>`;
};
const shares = () => {
  const work = divide((t) => t.work), installs = divide((t) => sum((t.installs ?? []).slice(-12)));
  return part('shares', 'Concentration', `<p><strong>Half of the work goes into ${many(work.half, 'tool')}, half of the installs to ${installs.half}.</strong> They are the red parts of the bars. A smaller tool may still fit your study better.</p>`,
    `${cut(work, 'Work', 'action', `${num(work.total)} actions in the past year on ${work.some.length} tools`)}${cut(installs, 'Installs', 'install', `${num(installs.total)} installs in the 12 months to ${month(installMonths.at(-1))} of ${installs.some.length} tools`)}`);
};

// ------------------------------------------------------------------ All tools as blocks, stacked in one way or another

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

const stacks = () => part('stacks', 'All tools', '<p><strong id="stacks-title"></strong> Each block is one tool, in the colour of its language. Point at a block to see its name.</p>',
  `<div class="picks">${choice('sort', 'Group the tools by', Object.fromEntries(Object.entries(SORTS).map(([k, s]) => [k, s.name])), 'language')}</div>
  <svg id="blocks" role="img"></svg>${legend(Object.entries(FAMILIES).map(([k, { name }]) => ({ name, colour: `var(--${k}-2)` })))}`);

const SIDE = 13, FLOOR = 10;
/** The places on one floor of `n` by `n` blocks, from the back to the front. */
const plot = (n) => Array.from({ length: n * n }, (_, k) => [k % n, Math.floor(k / n)]).sort((a, b) => a[0] + a[1] - b[0] - b[1]).map(([i, j]) => [(i - j) * SIDE, ((i + j - n + 1) * SIDE) / 2]);
/** Where each block goes: group next to group, in as many rows as the width needs. */
const arrange = (key, width) => {
  const { of, order } = SORTS[key], groups = order.map((name) => ({ name, tools: TOOLS.filter((t) => of(t) === name).sort((a, b) => Object.keys(FAMILIES).indexOf(a.family) - Object.keys(FAMILIES).indexOf(b.family)) })).filter((g) => g.tools.length);
  const n = groups.length > 8 ? 2 : 3, spot = plot(n), across = Math.max(1, Math.min(groups.length, Math.floor(width / (n * 2 * SIDE + 14)))), step = Math.min(width / across, 168);
  let y = 0;
  const places = [], labels = [];
  for (let from = 0; from < groups.length; from += across) {
    const line = groups.slice(from, from + across);
    y += Math.max(...line.map((g) => Math.ceil(g.tools.length / spot.length))) * FLOOR + (n * SIDE) / 2;
    line.forEach((g, i) => {
      const x = i * step + n * SIDE;
      g.tools.forEach((t, k) => { const [dx, dy] = spot[k % spot.length]; places.push({ t, x: x + dx, y: y + dy - Math.floor(k / spot.length) * FLOOR }); });
      labels.push({ x, y: y + (n * SIDE) / 2 + 20, name: g.name, n: g.tools.length });
    });
    y += (n * SIDE) / 2 + 60;
  }
  return { places, labels, height: y - 14 };
};
const drawStacks = (root, key, move) => {
  const svg = $('#blocks', root), { places, labels, height } = arrange(key, svg.clientWidth), old = Object.fromEntries($$('[data-tool]', svg).map((g) => [g.dataset.tool, g.style.transform])), first = !Object.keys(old).length;
  $('#stacks-title', root).textContent = `${SORTS[key].says()}.`;
  svg.setAttribute('height', round(height));
  svg.setAttribute('aria-label', labels.map((l) => `${l.name}: ${l.n}`).join(', '));
  if (first) svg.innerHTML = `<g class="all">${places.map(({ t }) => `<g class="tower ${t.family}" data-tool="${t.slug}">${box(0, 0, SIDE, FLOOR)}</g>`).join('')}</g><g class="spot"></g>`;
  const block = Object.fromEntries($$('[data-tool]', svg).map((g) => [g.dataset.tool, g]));
  $$('.stack-name', svg).forEach((g) => g.remove());
  places.forEach(({ t, x, y }, i) => {
    const g = block[t.slug], to = `translate(${round(x)}px, ${round(y)}px)`;
    g.parentNode.append(g); // The order in the file decides which block hides which.
    g.style.transform = to;
    if (move && !calm.matches) g.animate([{ transform: old[t.slug] }, { transform: to }], { duration: 520, delay: (i % 60) * 5, easing: 'cubic-bezier(.3,.7,.2,1)', fill: 'backwards' });
  });
  svg.insertAdjacentHTML('beforeend', labels.map((l) => `<g class="stack-name"><text x="${round(l.x)}" y="${round(l.y)}">${esc(l.name)}</text><text class="n" x="${round(l.x)}" y="${round(l.y + 17)}">${l.n}</text></g>`).join(''));
};

/** The block under the pointer stands in front of all others, which turn pale. */
const readBlocks = (root, key, e) => {
  const svg = $('#blocks', root), g = e.target.closest('#blocks [data-tool]');
  svg.classList.toggle('points', !!g);
  $('.spot', svg).innerHTML = g ? `<g class="${g.getAttribute('class')}" style="transform:${g.style.transform}">${g.innerHTML}</g>` : '';
  if (!g) return null;
  const t = BY[g.dataset.tool], exact = { language: t.language ?? 'not detected', age: month(t.created), windows: t.tracked && `work in ${t.lit} of 26 fortnights`, security: t.security?.toFixed(1) ?? 'not judged' };
  return `<b>${esc(t.name)}</b><br>${SORTS[key].name}: ${esc(exact[key] || SORTS[key].of(t))}`;
};

// ------------------------------------------------------------------ Security

const habits = () => {
  const checks = Object.entries(ecosystem.security).filter(([check]) => CHECKS[check]).map(([check, [mean, judged, zeros]]) => ({ check, mean, judged, zeros, share: zeros / judged })), policy = ecosystem.security['Security-Policy'];
  const missing = checks.filter((c) => c.share >= .5).sort((a, b) => b.share - a.share), fine = checks.filter((c) => c.mean >= 7.5).sort((a, b) => b.mean - a.mean);
  const row = (c, value) => ({ name: CHECKS[c.check].name, value, tip: `${CHECKS[c.check].name}\n${c.zeros} of ${c.judged} tools score zero\n${c.mean.toFixed(1)} of 10 on average` });
  return part('habits', 'Security', `<p><strong>${policy[2]} of ${policy[1]} tools do not say how to report a security problem.</strong> The OpenSSF Scorecard checks the habits of each project. Some of the missing ones are easy to add, such as a short file that says whom to tell about a problem.</p>`,
    `<div class="two-up"><div><h3>Most often missing</h3><p class="soft">Share of the tools that score zero</p>${rows(missing.map((c) => row(c, c.share)), { top: 1, text: (r) => percent(r.value) })}</div>
    <div class="fine"><h3>Most often in place</h3><p class="soft">Average score, from 0 to 10</p>${rows(fine.map((c) => row(c, c.mean)), { top: 10, text: (r) => r.value.toFixed(1) })}
    <div class="go"><a class="btn" href="#tools-safe">Rank the tools by security and team</a></div></div></div>`);
};

// ------------------------------------------------------------------ Everything together

export const title = () => 'Ecosystem';
export let ready = null;

export const show = (main) => {
  main.innerHTML = `<div class="eco">${globe()}${jumpBar('Ecosystem')}<div id="crowd"></div>${time()}${shares()}${stacks()}${habits()}</div>`;
  const root = main.firstElementChild, jump = jumps(root);
  const name = () => jump.name({ crowd: 'People', time: 'Activity', shares: 'Concentration', stacks: 'All tools', habits: 'Security' });
  let map = null, drawn = null, sort = 'language';
  watch(root, (e) => drawn?.near(e), (e) => readBlocks(root, sort, e));

  const drawMap = (type) => {
    const place = $('#map', root), { clientWidth: wide, clientHeight: high } = place.firstElementChild;
    drawn = worldMap(map, perCountry(type), { names: 14, high: 140, across: Math.max(300, Math.min(wide, high * RATIO)) });
    place.innerHTML = drawn.markup;
  };
  ready = world().then((data) => {
    if (!root.isConnected) return;
    map = data;
    drawMap('all');
    $('#crowd', root).innerHTML = crowd(map);
    name();
  }).catch((error) => { console.error(error); if (root.isConnected) $('#map', root).innerHTML = '<p class="wait">The map did not load. Check your connection and load the page again.</p>'; });
  name();
  drawTime(root, 'work');
  drawStacks(root, sort);

  root.addEventListener('click', (e) => {
    const { type, series, sort: by } = e.target.closest('button')?.dataset ?? {};
    if (type && map) { press(root, 'type', type); drawMap(type); }
    if (series) { press(root, 'series', series); drawTime(root, series); }
    if (by) { press(root, 'sort', by); sort = by; drawStacks(root, by, true); }
  });
  opens($('#blocks', root), toolAt);
  const type = () => $('[data-type][aria-pressed="true"]', root).dataset.type;
  let wide = innerWidth, high = innerHeight;
  const resize = () => {
    if (innerWidth !== wide) drawStacks(root, sort);
    if (map && (innerWidth !== wide || (innerHeight !== high && innerWidth > 1000))) drawMap(type());
    wide = innerWidth; high = innerHeight;
  };
  addEventListener('resize', resize);
  return () => { jump.stop(); removeEventListener('resize', resize); };
};
