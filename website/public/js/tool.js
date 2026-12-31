// SPDX-FileCopyrightText: openmod-tracker contributors
//
// SPDX-License-Identifier: MIT

// The profile of one tool: what it is, where it stands among all tools, and then the numbers behind it.

import { $, addDays, addMonths, change, contents, day, esc, jumps, many, month, monthShort, num, part, percent, round, sum, versus } from './ui.js';
import { about, ANSWERS, BY, CHECKS, checkUrl, commands, days, details, ecosystem, findTools, installMonths, LICENCE_GROUPS, licenceName, links, placeOf, PRESETS, rank, site, standing, TASKS, TOOLS, WEIGHTS, world } from './data.js';
import { bars, choice, disclosed, KINDS, legend, lists, monthMarks, press, rows, spread, strip, watch, worldMap } from './charts.js';
import { AXES, COLOURS, GROUPS, missing, point, state as chosen } from './list.js';
import { MEANS } from './questions.js';
import { compareButton } from './pick.js';

const REPO = 'https://github.com/open-energy-transition/openmod-tracker';
const LAST_MONTH = site.end.slice(0, 7);

// ------------------------------------------------------------------ The head of the page

const highlight = (t) => `<button type="button" class="btn second" data-mine aria-pressed="${chosen.mine === t.slug}">${chosen.mine === t.slug ? 'Highlighted in all charts' : 'Highlight in all charts'}</button>`;
const hero = (t) => {
  const place = rank(PRESETS.balanced.weights).find((r) => r.t === t).place;
  const facts = [
    ['Language', esc(t.language ?? 'Not detected')], ['Licence', esc(licenceName(t))], t.tasks.length && ['Task', t.tasks.map((k) => `<a href="#tools-${k}">${TASKS[k].name}</a>`).join(', ')],
    ['Public since', month(t.created)], t.release && ['Last release', day(t.release)], ['Balanced score', `<a href="#tools-balanced">place ${place} of ${TOOLS.length}</a>`],
  ].filter(Boolean);
  return `<div class="intro"><div class="panel"><h1><i class="chip ${t.family}"></i>${esc(t.name)}</h1><div class="go">${highlight(t)}${compareButton(t.slug)}</div></div>
  <div class="who"><p>${esc(about(t))}</p><dl class="facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}<div><dt>Links</dt><dd>${links(t).map(({ name, url }) => `<a href="${url}">${name}</a>`).join(', ')}</dd></div></dl></div></div>`;
};

// ------------------------------------------------------------------ Where it stands

/** The tools to compare with: those for the same kind of study, or else those in the same language. */
const peers = (t) => {
  const same = TOOLS.filter((x) => x.tasks.some((k) => t.tasks.includes(k)));
  if (same.length > 2) return { all: same, name: t.tasks.length > 1 ? 'Same tasks' : TASKS[t.tasks[0]].name };
  const other = t.language ? TOOLS.filter((x) => x.language === t.language) : [];
  return other.length > 2 ? { all: other, name: `${esc(t.language)} tools` } : null;
};
const stands = (t) => {
  const near = peers(t), place = (at) => (at ? `<b>${at.place}</b> of ${at.of}` : '');
  const row = (k) => { const a = AXES[k], v = a.value(t); return `<tr><th scope="row">${a.name}<small>${a.unit}</small></th><td class="fig">${v == null ? `<span class="none">${missing(k, t)}</span>` : a.text(v)}</td><td>${v == null ? '' : place(placeOf(k, t))}</td>${near ? `<td>${v == null ? '' : place(placeOf(k, t, near.all))}</td>` : ''}<td class="line">${v == null ? '' : strip(k, [{ t, colour: COLOURS[t.family] }], { ends: false })}</td></tr>`; };
  const groups = Object.values(GROUPS).slice(0, 3);
  return part('stands', 'Where it stands', `<p>The place of ${esc(t.name)} on every number, among all ${TOOLS.length} tools${near ? ` and among the ${near.all.length} ${t.tasks.length && near.all.some((x) => !x.language || x.language !== t.language) ? 'tools for the same kind of study' : `tools in ${esc(t.language)}`}` : ''}.<span class="line-note"> Each thin line in the last column is a tool.</span></p>`,
    `<div class="cell"><table class="stands ${near ? '' : 'alone'}"><thead><tr><th scope="col">Number</th><th scope="col">Value</th><th scope="col">All tools</th>${near ? `<th scope="col">${near.name}</th>` : ''}<th scope="col" class="line">From the lowest to the highest</th></tr></thead>${groups.map((g) => `<tbody><tr class="group"><th scope="rowgroup" colspan="${near ? 5 : 4}">${g.name}</th></tr>${g.keys.map(row).join('')}</tbody>`).join('')}</table></div>`);
};

/** The work of each week in the past year. */
const pulse = (t) => {
  if (!t.tracked) return '';
  const first = addDays(site.end, -364), at = (i) => addDays(first, i * 7 + 1), marks = t.weeks.map((_, i) => [i, at(i)]).filter(([, d]) => +d.slice(8, 10) <= 7).map(([i, d]) => [i, monthShort(d).slice(0, 3)]), busiest = Math.max(...t.weeks);
  return part('weeks', 'The past year, week by week', `<p class="answer"><b>${many(t.work, 'action')}</b>${t.people ? ` by ${many(t.people, 'person', 'people')}` : ''} in the past year, ${versus(t.work, t.workBefore)}. ${busiest ? `The busiest week had ${num(busiest)}.` : ''}</p>`,
    `<div class="cell">${bars(t.weeks, { axis: 'Actions per week', label: (i) => `Week of ${day(at(i))}`, text: (v) => many(v, 'action'), says: `Work per week in the past year, ${num(busiest)} actions at most`, marks, tall: 190 })}<p class="note">${MEANS.activity[1].replace(' in the last 26 weeks', '')} Bots do not count.</p></div>`);
};

// ------------------------------------------------------------------ The summary

const licenceBar = (t) => {
  const groups = Object.entries(LICENCE_GROUPS).map(([k, g]) => ({ k, name: g.name, n: TOOLS.filter((x) => x.licenceGroup === k).length }));
  return `<div class="shares">${groups.map(({ k, name, n }) => `<span style="flex:${n}" class="${k === t.licenceGroup ? 'mine' : ''}" data-tip="${name}\n${many(n, 'tool')}"><i></i>${k === t.licenceGroup ? `<b>${name}, like ${n - 1} other tools</b>` : ''}</span>`).join('')}</div>`;
};
const starter = (t) => `<div class="starter">${commands(t).map(({ name, url, line }) => (line ? `<div class="line"><code tabindex="0">${esc(line)}</code><button type="button" data-copy="${esc(line)}">Copy</button></div>` : `<a class="btn second" href="${esc(url)}">Open it on ${name}</a>`)).join('')}${t.docs ? `<a class="btn second" href="${esc(t.docs)}">Read the documentation</a>` : ''}${commands(t).length || t.docs ? '' : `<a class="btn second" href="${esc(t.repo)}">Open the repository</a>`}</div>`;

const answers = (t) => part('glance', 'In words', '<p>What the numbers mean for somebody who wants to use the tool or to work on it.</p>',
  `<ul class="answers">${Object.entries(ANSWERS).map(([k, { name, key, note, about: answer }]) => {
    const [verdict, why] = answer(t);
    const picture = k === 'free' ? licenceBar(t) : k === 'begin' ? starter(t) : strip(key, [{ t, colour: COLOURS[t.family] }], { named: true });
    return `<li><h3>${name}</h3><div><strong>${esc(verdict)}</strong><p>${esc(why)}${note ? ` ${note}` : ''}</p></div>${picture}</li>`;
  }).join('')}</ul>`);

// ------------------------------------------------------------------ Work over time

const PER = { month: 'Per month', year: 'Per year', added: 'Added up' };
const SPANS = { m12: '1 year', m36: '3 years', m0: 'Since the start' };
const CHARTS = [...KINDS, { key: 'stars', name: 'New stars' }, { key: 'forks', name: 'New forks' }];
const of = (period, key) => (key === 'talk' ? period.comments + period.reviews : period[key]);
const series = (d, key) => {
  const n = Math.max(...Object.values(d.monthly).filter(Array.isArray).map((a) => a.length)), get = (k) => d.monthly[k] ?? Array(n).fill(0);
  return key === 'talk' ? get('comments').map((v, i) => v + get('reviews')[i]) : get(key);
};

const OPEN = [{ key: 'issues', name: 'Open issues' }, { key: 'pulls', name: 'Open pull requests' }];

/**
 * What the bars show of a series of months that begins in `start`: the last `n` months, each calendar year, or the
 * running total. `level` says that the values are not amounts, so that a year has the value at its end. `ends` lists the
 * last month of each bar.
 */
const view = (start, all, per, n = all.length, level = false) => {
  if (per === 'year') {
    const years = {}, ends = {};
    all.forEach((v, i) => { const y = addMonths(start, i).slice(0, 4); years[y] = level ? v : (years[y] ?? 0) + v; ends[y] = i; });
    const names = Object.keys(years);
    return { shown: Object.values(years), label: (i) => names[i], when: (i) => names[i], marks: names.map((name, i) => [i, name]), ends: Object.values(ends) };
  }
  let total = 0;
  const from = all.length - n, at = (i) => addMonths(start, from + i);
  return { shown: (per === 'added' && !level ? all.map((v) => (total += v)) : all).slice(from), label: (i) => month(at(i)), when: (i) => monthShort(at(i)), marks: monthMarks(at(0), n), ends: Array.from({ length: n }, (_, i) => from + i) };
};

const workTitle = (t, d) => {
  if (t.work > t.workBefore * 1.1) return 'Busier than the year before';
  if (t.work && t.work < t.workBefore * .9) return 'Quieter than the year before';
  if (t.work) return 'As busy as the year before';
  const all = [...KINDS].map(({ key }) => series(d, key)), last = all[0].map((_, i) => sum(all.map((s) => s[i]))).findLastIndex(Boolean);
  return last < 0 ? 'No work that we can see' : `Quiet since ${month(addMonths(d.monthly.start, last))}`;
};

const work = (t, d, span) => part('work', 'Work over time', `<p class="answer"><b>${workTitle(t, d)}.</b> We leave out bots. The bars are calendar months or years, and ${month(LAST_MONTH)} ends on the ${+site.end.slice(8)}th.</p>`,
  `<div class="picks">${choice('per', 'Count', PER, 'month')}${choice('span', 'Period', SPANS, `m${span}`)}</div>
  <div class="charts" id="charts"></div>${d.open ? `<div class="charts half" id="open"></div>${d.open.known < series(d, 'commits').length ? `<p class="note">Fainter columns show the most there can be. Since ${month(addMonths(d.monthly.start, d.open.known))} our data does not see when an older issue or pull request gets closed.</p>` : ''}` : ''}
  <details class="numbers" id="numbers"><summary>All months as a table</summary><div class="scroll" tabindex="0" role="region" aria-label="Work in each month"></div></details>`);

const drawWork = (root, t, d, { span, per }) => {
  const { start } = d.monthly, months = series(d, 'commits').length, n = Math.min(months, span || months), added = per === 'added', yearly = per === 'year', [today] = day(site.end).split(/ (?=\d{4})/);
  $('[data-span]', root).parentElement.hidden = yearly; // Years always show the whole history.
  $('#charts', root).innerHTML = CHARTS.map(({ key, name }) => {
    const { shown, label, when, marks } = view(start, series(d, key), per, n), full = shown.at(-2), past = !yearly && !added && span === 12;
    const number = past ? of(t.year, key) : yearly ? full ?? shown[0] : added ? shown.at(-1) : sum(shown);
    const period = past ? `in the past year, ${versus(number, of(t.before, key))}` : !yearly ? `since ${added ? month(start) : label(0)}` : full == null ? `in ${label(0)} until ${today}` : `in ${label(shown.length - 2)}, ${versus(full, shown.at(-3), `in ${label(shown.length - 2) - 1}`)}`;
    const most = Math.max(...shown);
    return `<div class="cell"><h3>${name}</h3><p class="def"><b class="fig">${num(number)}</b> ${period}</p>${bars(shown, { axis: added ? `${name}, added up` : `${name} per ${per}`, label: (i) => `${label(i)}${yearly && i === shown.length - 1 ? `, until ${today}` : ''}`, text: (v) => `${num(v)}${added ? ' in all' : ''}`, says: `${name}: ${num(number)} ${period}`, marks, tall: 130, part: !added })}${most && !added ? `<small>Most in a ${per}: ${num(most)} in ${when(shown.indexOf(most))}</small>` : ''}</div>`;
  }).join('');
  if (d.open) $('#open', root).innerHTML = OPEN.filter(({ key }) => d.open[key]).map(({ key, name }) => {
    const all = d.open[key], { known } = d.open, { shown, label, when, marks, ends } = view(start, all, per, n, true), sure = shown.filter((_, i) => ends[i] < known), most = Math.max(0, ...sure);
    const last = addMonths(start, known - 1), now = `${last === LAST_MONTH ? `on ${day(site.end)}` : `at the end of ${month(last)}`}, ${versus(all[known - 1], all[known - 13], `at the end of ${monthShort(addMonths(last, -12))}`)}`;
    return `<div class="cell"><h3>${name}</h3><p class="def">${known ? `<b class="fig">${num(all[known - 1])}</b> ${now}` : 'Too new for a number that we can trust.'}</p>${bars(shown, { axis: `Open at the end of the ${yearly ? 'year' : 'month'}`, label: (i) => (i === shown.length - 1 ? day(site.end) : `End of ${label(i)}`), text: (v, i) => `${ends[i] < known ? '' : 'at most '}${num(v)} open`, says: `${name}${known ? `: ${num(all[known - 1])} ${now}` : ''}`, marks, tall: 130, part: ends.flatMap((end, i) => (end < known ? [] : [i])) })}${most ? `<small>Most: ${num(most)} in ${when(sure.lastIndexOf(most))}</small>` : ''}</div>`;
  }).join('');
};
const fillTable = (box, d) => {
  const open = OPEN.filter(({ key }) => d.open?.[key]), all = [...CHARTS.map(({ key }) => series(d, key)), ...open.map(({ key }) => d.open[key])], n = all[0].length;
  box.innerHTML = `<table><thead><tr><th scope="col">Month</th>${[...CHARTS, ...open].map((c) => `<th scope="col">${c.name}</th>`).join('')}</tr></thead><tbody>${Array.from({ length: n }, (_, i) => n - 1 - i).map((i) => `<tr><th scope="row">${month(addMonths(d.monthly.start, i))}</th>${all.map((s, j) => (j >= CHARTS.length && i >= d.open.known ? `<td class="none">at most ${num(s[i])}</td>` : `<td>${num(s[i])}</td>`)).join('')}</tr>`).join('')}</tbody></table>`;
};

// ------------------------------------------------------------------ How fast people get an answer

const DAYS = ['1 day', '1 week', '1 month', '3 months', '1 year', 'longer']; // Each one is the longest time in its group.
const TALK = ['none', '1 or 2', '3 to 5', '6 to 10', '11 to 20', 'more'];
const TIMES = { year: 'Past year', all: 'All years' };
const REPLIES = [
  { key: 'merge', name: 'Time until a pull request is merged', names: DAYS, one: 'merged pull request', along: 'Merged within', half: (v) => `Half within ${days(v).replace('less than ', '')}` },
  { key: 'close', name: 'Time until an issue is closed', names: DAYS, one: 'closed issue', along: 'Closed within', half: (v) => `Half within ${days(v).replace('less than ', '')}` },
  { key: 'pullTalk', name: 'Answers to a pull request', names: TALK, one: 'pull request', along: 'Number of answers', half: (v) => `Median: ${round(v)}` },
  { key: 'issueTalk', name: 'Answers to an issue', names: TALK, one: 'issue', along: 'Number of answers', half: (v) => `Median: ${round(v)}` },
];

const upTo = (v) => days(v).replace(/^(?!less).*/, '$& or less');
const repliesTitle = (p) => (p.merge?.n >= 5 ? `Half of the merged pull requests took ${upTo(p.merge.median)}.` : p.close?.n >= 5 ? `Half of the closed issues took ${upTo(p.close.median)}.` : '');
const replies = (time) => part('replies', 'Response times', '<p class="answer"><b id="replies-title"></b> This is what you can expect when you report a mistake or offer a change.</p>',
  `<div class="picks">${choice('time', 'Period', TIMES, time)}${legend([{ name: 'This tool', colour: 'var(--data)' }, { name: 'All tools, all years', colour: 'var(--rest)' }])}</div>
  <div class="spreads" id="spreads"></div>`);
const drawReplies = (root, d, time) => {
  const p = d[time], { typical } = ecosystem, few = time === 'year' ? 'in the past year' : 'so far';
  $('#replies-title', root).textContent = repliesTitle(p);
  $('#spreads', root).innerHTML = REPLIES.map(({ key, name, names, one, along, half }) => `<div class="cell"><h3>${name}</h3>${p[key]?.n >= 5 ? `<p class="def">${half(p[key].median)}, all tools: ${key === 'merge' || key === 'close' ? days(typical[key].median) : round(typical[key].median)}</p>${spread(p[key], typical[key], names, { up: `Share of ${one}s, out of ${num(p[key].n)}`, along })}` : `<p class="def">${p[key] ? `Only ${many(p[key].n, one)}` : `No ${one}`} ${few}, too few to draw.</p>`}</div>`).join('')
    + (p.reviewed ? `<div class="cell reviewed"><h3>Share of finished pull requests with a review</h3>${rows([{ name: 'This tool', value: p.reviewed.n / p.reviewed.of }, { name: 'All tools', value: typical.reviewed.n / typical.reviewed.of }], { top: 1, text: (r) => percent(r.value) })}<small>${num(p.reviewed.n)} of ${num(p.reviewed.of)}</small></div>` : '');
};

// ------------------------------------------------------------------ The people

const people = (time) => part('people', 'People', '<p class="answer"><b id="people-title"></b> The names are those on the platform that hosts the code.</p>',
  `<div class="picks">${choice('time', 'Period', TIMES, time)}${legend(KINDS)}</div><div class="two-up" id="people"></div>`);
const drawPeople = (root, d, time) => {
  const p = d[time], total = (values) => num(sum(values));
  $('#people-title', root).textContent = `${many(p.people, 'person', 'people')} took part ${time === 'year' ? 'in the past year' : `since ${d.monthly.start.slice(0, 4)}`}.`;
  $('#people', root).innerHTML = `<div class="cell"><h3>${p.people > 10 ? 'The ten most active' : 'Contributors'}</h3>${p.contributors.length ? rows(p.contributors.map(([name, ...values]) => ({ name, values })), { kinds: KINDS, text: (r) => total(r.values) }) : '<p class="def">Nobody in this period.</p>'}${p.contributors.some(([name]) => name.endsWith('@…')) ? '<p class="note">A name with @… is the start of the email address in a commit without an account.</p>' : ''}</div>
  <div class="cell"><h3>Organisations</h3>${p.organisations.length ? rows(p.organisations.map(([name, n, ...values]) => ({ name, values, n })), { kinds: KINDS, text: (r) => total(r.values), cls: 'wide' }) : '<p class="def">None of them says where they work.</p>'}<p class="note">Only people who name their employer count here.</p></div>`;
};

const MAPPED = 10; // Fewer people do not make a map.
const users = (u, map, drawn) => {
  const n = Object.keys(u.countries).length;
  return part('users', 'Users', `<p class="answer"><b>${many(u.total, 'person', 'people')}${n > 1 ? ` in ${n} countries` : ''}</b> starred, forked or worked on the repository. ${disclosed(u)}</p>`,
    `${drawn ? `<div class="cell" id="map">${drawn.markup}</div>` : ''}${lists(u, map)}`);
};

// ------------------------------------------------------------------ Installs

/** The ten most installed tools of each month, on average. */
const TEN = installMonths.map((_, i) => sum(TOOLS.map((t) => t.installs?.[i] ?? 0).sort((a, b) => b - a).slice(0, 10)) / 10);

const installs = (t) => {
  const mine = t.installs.map((v) => v ?? 0), now = sum(mine.slice(-12)), before = sum(mine.slice(-24, -12));
  return part('installs', 'Installs', `<p class="answer"><b>${now ? `Installs ${change(now, before).replace(/^none before$/, 'began this year')}` : 'No installs in the past year'}.</b> Package installs until ${month(installMonths.at(-1))}. Each chart has its own scale.</p>`,
    `<div class="picks">${choice('pace', 'Count of installs', PER, 'month')}</div><div class="charts half" id="paces"></div>
    ${t.downloads ? `<p class="note">A second source reports ${many(t.downloads, 'install')} for the latest month. The table of tools uses that number.</p>` : ''}`);
};
const drawInstalls = (box, t, per) => {
  const [first, last] = [installMonths[0], installMonths.at(-1)], added = per === 'added', yearly = per === 'year', name3 = (m) => monthShort(m).slice(0, 3);
  box.innerHTML = [[esc(t.name), t.installs.map((v) => v ?? 0), 'var(--data)'], ['Average of the ten most installed tools', TEN, 'var(--rest)']].map(([name, values, colour]) => {
    const { shown, label, marks } = view(first, values, per), year = sum(values.slice(-12)), end = shown.length - 1, ends = { 0: `from ${name3(first)}`, [end]: `to ${name3(last)}` };
    const head = added ? `<b class="fig">${num(shown[end])}</b> since ${month(first)}` : `<b class="fig">${num(year)}</b> in 12 months, ${versus(year, sum(values.slice(-24, -12)), 'the 12 months before')}`;
    return `<div class="cell"><h3>${name}</h3><p class="def">${head}</p>${bars(shown, { axis: added ? 'Installs, added up' : `Installs per ${per}`, label: (i) => `${label(i)}${yearly && ends[i] ? `, ${ends[i]}` : ''}`, text: (v) => `${many(v, 'install')}${added ? ' in all' : ''}`, says: `${name}: ${num(year)} installs in 12 months`, marks: yearly ? marks.map(([i, y]) => [i, `${y}\n${ends[i] ?? ''}`]) : marks, tall: 170, part: yearly ? [0, end] : false, written: yearly, colour, pale: `color-mix(in srgb, ${colour} 45%, var(--page))` })}<small>${month(last)}: ${num(values.at(-1))}, ${versus(values.at(-1), values.at(-2), `in ${month(installMonths.at(-2))}`)}</small></div>`;
  }).join('');
};

// ------------------------------------------------------------------ Security

const LEVELS = [['Needs work', (v) => v <= 3], ['Could be better', (v) => v > 3 && v < 8], ['Good', (v) => v >= 8]];
const RISKS = ['Critical', 'High', 'Medium', 'Low'];
const security = (t, d) => {
  const all = d.security.filter(([check]) => CHECKS[check]).map(([check, score, why]) => ({ check, score, why, ...CHECKS[check] })).sort((a, b) => RISKS.indexOf(a.risk) - RISKS.indexOf(b.risk) || a.score - b.score);
  const open = all.filter((c) => c.score == null), good = all.filter((c) => c.score >= 8).length, judged = all.length - open.length;
  const item = (c) => { const [mean] = ecosystem.security[c.check]; return `<li><a href="${checkUrl(c.check)}">${c.name}</a><span class="ten" data-tip="${esc(`${c.name}\nThis tool: ${c.score} of 10\nAll tools: ${mean.toFixed(1)} on average`)}"><i style="width:${c.score * 10}%"></i><u style="left:${mean * 10}%"></u></span><b>${c.score}</b><p>${esc((c.why ?? '').replace(/ -- score normalized to \d+$/, ''))}<small>${WEIGHTS[c.risk]}</small></p></li>`; };
  return part('security', 'Security', `<p class="answer"><b>${good} of ${judged} checks go well.</b> The OpenSSF Scorecard gives this repository ${t.security.toFixed(1)} of 10. ${standing('security', t)} The line on each bar is the average of all tools.</p>`,
    `${LEVELS.map(([name, test]) => { const some = all.filter((c) => c.score != null && test(c.score)); return some.length ? `<div class="cell"><h3>${name}</h3><ul class="checks">${some.map(item).join('')}</ul></div>` : ''; }).join('')}
    ${open.length ? `<p class="note">The Scorecard could not judge ${open.length === 1 ? 'one check' : `${open.length} checks`}: ${open.map((c) => c.short.toLowerCase()).join(', ')}.</p>` : ''}`);
};

// ------------------------------------------------------------------ Tools with the same people

const neighbours = (t, d) => {
  const all = d.related.map(([slug, n]) => ({ t: BY[slug], n })), keys = ['stars', 'downloads', 'carriers', 'commits', 'contributors'];
  return part('near', 'Related tools', `<p>They share the most people with ${esc(t.name)}, relative to the size of each group. Often they are alternatives, or they work together.</p>`,
    `<div class="cell"><div class="scroll" tabindex="0" role="region" aria-label="Related tools"><table class="small"><thead><tr><th scope="col">Tool</th><th scope="col">People in common</th>${keys.map((k) => `<th scope="col">${AXES[k].name}</th>`).join('')}</tr></thead><tbody>${[{ t }, ...all].map((r) => `<tr class="${r.t === t ? 'mine' : ''}"><th scope="row"><i class="chip ${r.t.family}"></i><a href="#tool-${r.t.slug}">${esc(r.t.name)}</a></th><td>${r.n == null ? '' : num(r.n)}</td>${keys.map((k) => { const v = AXES[k].value(r.t); return `<td>${v == null ? `<span class="none">${missing(k, r.t)}</span>` : AXES[k].text(v)}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>
    <div class="go"><a class="btn second" href="#compare-${[t.slug, ...all.slice(0, 2).map((r) => r.t.slug)].join('--')}">Compare ${esc(t.name)} with ${all.slice(0, 2).map((r) => esc(r.t.name)).join(' and ')}</a></div></div>`);
};

const wrong = (t) => part('wrong', 'Report a mistake', '', `<div class="cell"><p>We collect these numbers automatically. If you know ${esc(t.name)} better, please tell us what is wrong.</p><div class="go"><a class="btn second" href="${REPO}/issues/new?title=${encodeURIComponent(`Data of ${t.name}`)}">Open an issue</a><a class="btn second" href="#method-work">How we count</a></div></div>`);

// ------------------------------------------------------------------ Everything together

const lost = (rest) => { const close = findTools(rest.replaceAll('-', ' ').split(' ')[0], 5); return `<section class="lost"><h1>Tool not found</h1><p>There is no tool at this address. It may have a new name.${close.length ? ` Did you mean ${close.map((t) => `<a href="#tool-${t.slug}">${esc(t.name)}</a>`).join(', ')}?` : ''}</p><div class="go"><a class="btn" href="#tools">See all tools</a><a class="btn second" href="#method-help">Add a tool</a></div></section>`; };

export const title = (rest) => BY[rest]?.name ?? 'Tool not found';
/** Settles when the long history is on the page. */
export let ready = null;

export const show = (main, rest) => {
  const t = BY[rest];
  if (!t) { main.innerHTML = lost(rest); return null; }
  main.innerHTML = `<div class="profile">${hero(t)}${contents(`<b class="name">${esc(t.name)}</b>`, '')}${pulse(t)}${stands(t)}${answers(t)}<div id="evidence"><p class="wait">Loading the history of ${esc(t.name)}…</p></div>${wrong(t)}</div>`;
  const root = main.firstElementChild, evidence = $('#evidence', root), jump = jumps(root);
  let map = null;
  watch(root, (e) => map?.near(e));

  const first = { weeks: 'Past year', stands: 'Where it stands', glance: 'In words' };
  jump.name(first);

  const state = { span: t.work ? 12 : 0, per: 'month', time: 'year' };
  ready = Promise.all([details(t), world()]).then(([d, places]) => {
    if (!root.isConnected) return;
    if (d.users.located >= MAPPED) map = worldMap(places, d.users.countries, { across: Math.max(300, $('.stands', root).clientWidth) }); // As wide as the stage.
    const some = d.monthly.start != null, group = d.all.people > 0, answered = REPLIES.some(({ key }) => d.all[key]?.n >= 5);
    if (!d.year.people) state.time = 'all';
    evidence.innerHTML = (some ? work(t, d, state.span) : '') + (answered ? replies(state.time) : '') + (group ? people(state.time) : '') + (d.users.total ? users(d.users, places, map) : '') + (t.installs ? installs(t) : '') + (d.security && t.security != null ? security(t, d) : '') + (d.related.length > 1 ? neighbours(t, d) : '');
    jump.name({ ...first, work: 'Work over time', replies: 'Response times', people: 'People', users: 'Users', installs: 'Installs', security: 'Security', near: 'Related tools', wrong: 'Report a mistake' });
    if (some) drawWork(root, t, d, state);
    if (t.installs) drawInstalls($('#paces', root), t, 'month');
    if (answered) drawReplies(root, d, state.time);
    if (group) drawPeople(root, d, state.time);
    root.addEventListener('click', (e) => {
      const { span, per, pace, time } = e.target.closest('button')?.dataset ?? {};
      if (span) { state.span = +span.slice(1); press(root, 'span', span); drawWork(root, t, d, state); }
      if (per) { state.per = per; press(root, 'per', per); drawWork(root, t, d, state); }
      if (pace) { press(root, 'pace', pace); drawInstalls($('#paces', root), t, pace); }
      if (time) { state.time = time; press(root, 'time', time); if (answered) drawReplies(root, d, time); drawPeople(root, d, time); }
    });
    $('#numbers', root)?.addEventListener('toggle', (e) => { const box = $('.scroll', e.target); if (!box.innerHTML) fillTable(box, d); });
  }).catch((error) => {
    console.error(error);
    if (root.isConnected) evidence.innerHTML = `<div class="wait"><h2>The history did not load</h2><p>Check your connection, then <a href="${esc(location.href)}" data-again>load the page again</a>.</p></div>`;
  });

  root.addEventListener('click', async (e) => {
    const { copy, mine } = e.target.closest('button')?.dataset ?? {};
    if (mine != null) { point(chosen.mine === t.slug ? null : t.slug); e.target.closest('button').outerHTML = highlight(t); $('[data-mine]', root).focus(); }
    if (e.target.closest('[data-again]')) { e.preventDefault(); location.reload(); }
    if (copy) {
      const button = e.target.closest('button');
      try { await navigator.clipboard.writeText(copy); button.textContent = 'Copied'; } catch { getSelection().selectAllChildren(button.previousElementSibling); button.textContent = 'Selected'; }
    }
  });
  return jump.stop;
};
