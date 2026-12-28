// SPDX-FileCopyrightText: openmod-tracker contributors
//
// SPDX-License-Identifier: MIT

// The profile of one tool: the head, a summary, and then the numbers behind it.

import { $, addDays, addMonths, change, day, esc, many, month, monthShort, num, part, percent, round, sum, versus } from './ui.js';
import { about, BY, details, ecosystem, findTools, installMonths, LICENCE_GROUPS, licenceName, site, TASKS, TOOLS, world } from './data.js';
import { PRESETS, rank } from './score.js';
import { ANSWERS, commands, days, links, standing } from './answers.js';
import { area, bars, choice, KINDS, legend, monthMarks, press, rows, spread, strip, watch } from './charts.js';
import { CHECKS, checkUrl, WEIGHTS } from './checks.js';
import { height, tower } from './iso.js';
import { worldMap } from './map.js';
import { disclosed, lists } from './people.js';
import { button as compareButton } from './basket.js';
import { jumpBar, jumps } from './jump.js';

const REPO = 'https://github.com/open-energy-transition/openmod-tracker';
const LAST_MONTH = site.end.slice(0, 7);

// ------------------------------------------------------------------ The head of the page

const TALL = TOOLS[0]; // The tallest tower gives the scale for all others.

const stand = (t) => {
  const k = 6.2, w = 46, h = height(t) * k, top = height(TALL) * k;
  const ghost = t === TALL ? '' : `<path class="ghost" d="M${-w} 0V${-top}L0 ${-top - w / 2}L${w} ${-top}V0M${-w} ${-top}L0 ${-top + w / 2}L${w} ${-top}M0 ${-top + w / 2}V${Math.min(-h - w / 2, 0)}"/>`;
  return `<figure class="stand"><svg viewBox="-170 ${-top - 30} 340 ${top + 128}" aria-hidden="true"><path class="kerb" d="M-164 0L0 82 164 0v13L0 95-164 13z"/><path class="ground" d="M0-82L164 0 0 82-164 0z"/>${ghost}<g class="tower">${tower(t, 0, 0, w, k, { minimum: 74 })}</g></svg>
  <figcaption>${many(t.stars, 'star')}${t === TALL ? ', the most of all tools' : `. Dashed line: ${esc(TALL.name)}, ${num(TALL.stars)}`}</figcaption></figure>`;
};

const hero = (t) => {
  const place = rank(PRESETS.balanced.weights).find((r) => r.t === t).place, busiest = Math.max(...t.weeks);
  const facts = [
    ['Language', esc(t.language ?? 'Not detected')], ['Licence', esc(licenceName(t))], ['Public since', month(t.created)], t.release && ['Last release', day(t.release)],
    t.tasks.length && ['Task', t.tasks.map((k) => `<a href="#tools-${k}">${TASKS[k].name}</a>`).join('<br>')], ['Balanced ranking', `<a href="#tools">${place} of ${TOOLS.length}</a>`],
  ].filter(Boolean);
  const start = addMonths(LAST_MONTH, -11), days = Date.parse(site.end) - Date.parse(addDays(site.end, -364));
  const marks = Array.from({ length: 12 }, (_, i) => addMonths(start, i)).map((m) => [((Date.parse(`${m}-01`) - Date.parse(addDays(site.end, -364))) / days) * 100, m]).filter(([at]) => at >= 0);
  return `<section class="intro red">
  ${stand(t)}
  <div class="who">
    <h1>${esc(t.name)}</h1>
    <p>${esc(about(t))}</p>
    <div class="go">${links(t).map(({ name, url }) => `<a class="btn" href="${url}">${name}</a>`).join('')}${compareButton(t.slug)}</div>
    <dl>${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
  </div>
  ${t.tracked ? `<div class="weeks" id="weeks"><p>${busiest ? `Work per week, ${num(busiest)} at most` : 'No work in the past 52 weeks'}</p>${area(t.weeks, { width: 1000, height: 100 })}<i hidden></i></div>` : ''}
</section>
${t.tracked ? `<div class="months" aria-hidden="true">${marks.map(([at, m]) => `<span style="left:${round(at, 2)}%">${monthShort(m).slice(0, 3)}${m.endsWith('-01') ? ` ${m.slice(0, 4)}` : ''}</span>`).join('')}</div>` : ''}`;
};

/** The week under the pointer, as a tooltip for the wave. */
const readWeeks = (t) => (e) => {
  const box = e.target.closest('#weeks'), line = $('#weeks i');
  if (line) line.hidden = !box;
  if (!box) return null;
  const b = box.getBoundingClientRect(), i = Math.max(0, Math.min(51, Math.floor(((e.clientX - b.x) / b.width) * 52)));
  line.style.left = `${((i + .5) / 52) * 100}%`;
  return `<b>Week of ${day(addDays(site.end, -7 * (51 - i) - 6))}</b><br>${many(t.weeks[i], 'action')}`;
};

// ------------------------------------------------------------------ The summary

const licenceBar = (t) => {
  const groups = Object.entries(LICENCE_GROUPS).map(([k, g]) => ({ k, name: g.name, n: TOOLS.filter((x) => x.licenceGroup === k).length }));
  return `<div class="shares">${groups.map(({ k, name, n }) => `<span style="flex:${n}" class="${k === t.licenceGroup ? 'mine' : ''}" data-tip="${name}\n${many(n, 'tool')}"><i></i>${k === t.licenceGroup ? `<b>${name}, like ${n - 1} other tools</b>` : ''}</span>`).join('')}</div>`;
};
const starter = (t) => `<div class="starter">${commands(t).map(({ name, url, line }) => (line ? `<div class="line"><code tabindex="0">${esc(line)}</code><button type="button" data-copy="${esc(line)}">Copy</button></div>` : `<a class="btn quiet" href="${esc(url)}">Open it on ${name}</a>`)).join('')}${t.docs ? `<a class="btn quiet" href="${esc(t.docs)}">Read the documentation</a>` : ''}${commands(t).length || t.docs ? '' : `<a class="btn quiet" href="${esc(t.repo)}">Open the repository</a>`}</div>`;

const answers = (t) => part('glance', 'At a glance', `<p>Each thin line in the charts is one of the ${TOOLS.length} tools, from the lowest number to the highest. Point at a line to see its name.</p>`,
  `<ul class="answers">${Object.entries(ANSWERS).map(([k, { name, key, note, about: answer }]) => {
    const [verdict, why] = answer(t);
    const picture = k === 'free' ? licenceBar(t) : k === 'begin' ? starter(t) : strip(key, [{ t, colour: 'var(--m-1)' }], { named: true });
    return `<li><h3>${name}</h3><div><strong>${esc(verdict)}</strong><p>${esc(why)}${note ? ` ${note}` : ''}</p></div><div>${picture}</div></li>`;
  }).join('')}</ul>`);

// ------------------------------------------------------------------ Work over time

const SPANS = { m12: '1 year', m36: '3 years', m0: 'Since the start' };
const CHARTS = [...KINDS, { key: 'stars', name: 'New stars' }, { key: 'forks', name: 'New forks' }];
const of = (period, key) => (key === 'talk' ? period.comments + period.reviews : period[key]);
const series = (d, key) => {
  const n = Math.max(...Object.values(d.monthly).filter(Array.isArray).map((a) => a.length)), get = (k) => d.monthly[k] ?? Array(n).fill(0);
  return key === 'talk' ? get('comments').map((v, i) => v + get('reviews')[i]) : get(key);
};

const workTitle = (t, d) => {
  if (t.work > t.workBefore * 1.1) return 'Busier than the year before';
  if (t.work && t.work < t.workBefore * .9) return 'Quieter than the year before';
  if (t.work) return 'As busy as the year before';
  const all = [...KINDS].map(({ key }) => series(d, key)), last = all[0].map((_, i) => sum(all.map((s) => s[i]))).findLastIndex(Boolean);
  return last < 0 ? 'No work that we can see' : `Quiet since ${month(addMonths(d.monthly.start, last))}`;
};

const work = (t, d, span) => part('work', 'Work', `<p><strong>${workTitle(t, d)}.</strong> We leave out bots. The bars are calendar months, and ${month(LAST_MONTH)} ends on the ${+site.end.slice(8)}th.</p>`,
  `<div class="picks">${choice('span', 'Period', SPANS, `m${span}`)}${choice('added', 'Count', { no: 'Per month', yes: 'Added up' }, 'no')}</div>
  <div class="charts" id="charts"></div>
  <details class="numbers" id="numbers"><summary>All months as a table</summary><div class="scroll" tabindex="0" role="region" aria-label="Work per month"></div></details>`);

const drawWork = (box, t, d, { span, added }) => {
  const months = series(d, 'commits').length, n = Math.min(months, span || months), from = months - n, start = addMonths(d.monthly.start, from);
  box.innerHTML = CHARTS.map(({ key, name }) => {
    let total = 0;
    const all = series(d, key), shown = (added ? all.map((v) => (total += v)) : all).slice(from), year = span === 12 && !added;
    const number = added ? shown.at(-1) : year ? of(t.year, key) : sum(shown);
    const period = year ? `in the past year, ${versus(number, of(t.before, key))}` : `since ${month(added ? d.monthly.start : start)}`;
    const most = Math.max(...shown), when = shown.indexOf(most);
    return `<div><h3>${name}</h3><p><b class="fig">${num(number)}</b> ${period}</p>${bars(shown, { label: (i) => month(addMonths(start, i)), text: (v) => `${num(v)}${added ? ' in all' : ''}`, says: `${name}: ${num(number)} ${period}`, marks: monthMarks(start, n), tall: 80, part: !added })}<small>${most && !added ? `Most in a month: ${num(most)} in ${monthShort(addMonths(start, when))}` : '&nbsp;'}</small></div>`;
  }).join('');
};
const fillTable = (box, d) => {
  const all = CHARTS.map(({ key }) => series(d, key)), n = all[0].length;
  box.innerHTML = `<table><thead><tr><th scope="col">Month</th>${CHARTS.map((c) => `<th scope="col">${c.name}</th>`).join('')}</tr></thead><tbody>${Array.from({ length: n }, (_, i) => n - 1 - i).map((i) => `<tr><th scope="row">${month(addMonths(d.monthly.start, i))}</th>${all.map((s) => `<td>${num(s[i])}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
};

// ------------------------------------------------------------------ How fast people get an answer

const DAYS = ['1 day', '1 week', '1 month', '3 months', '1 year', 'longer'];
const TALK = ['none', '1 or 2', '3 to 5', '6 to 10', '11 to 20', 'more'];
const TIMES = { year: 'Past year', all: 'All years' };
const REPLIES = [
  { key: 'merge', name: 'Time until a pull request is merged', names: DAYS, one: 'merged pull request', half: (v) => `Half within ${days(v)}` },
  { key: 'close', name: 'Time until an issue is closed', names: DAYS, one: 'closed issue', half: (v) => `Half within ${days(v)}` },
  { key: 'pullTalk', name: 'Answers to a pull request', names: TALK, one: 'pull request', half: (v) => `Typical: ${round(v)}` },
  { key: 'issueTalk', name: 'Answers to an issue', names: TALK, one: 'issue', half: (v) => `Typical: ${round(v)}` },
];

const repliesTitle = (p) => (p.merge?.n >= 5 ? `Half of the pull requests get merged within ${days(p.merge.median)}.` : p.close?.n >= 5 ? `Half of the closed issues took less than ${days(p.close.median)}.` : '');
const replies = (time) => part('replies', 'Response times', '<p><strong id="replies-title"></strong> This is what you can expect when you report a mistake or offer a change.</p>',
  `<div class="picks">${choice('time', 'Period', TIMES, time)}${legend([{ name: 'This tool', colour: 'var(--m-1)' }, { name: 'All tools, all years', colour: 'var(--stone-3)' }])}</div>
  <div class="spreads" id="spreads"></div>`);
const drawReplies = (root, d, time) => {
  const p = d[time], { typical } = ecosystem, few = time === 'year' ? 'in the past year' : 'so far';
  $('#replies-title', root).textContent = repliesTitle(p);
  $('#spreads', root).innerHTML = REPLIES.map(({ key, name, names, one, half }) => `<div><h3>${name}</h3>${p[key]?.n >= 5 ? `<p>${half(p[key].median)}, all tools: ${key === 'merge' || key === 'close' ? days(typical[key].median) : round(typical[key].median)}</p>${spread(p[key], typical[key], names)}<small>${many(p[key].n, one)}</small>` : `<p class="soft">${p[key] ? `Only ${many(p[key].n, one)}` : `No ${one}`} ${few}, too few to draw.</p>`}</div>`).join('')
    + (p.reviewed ? `<div class="reviewed"><h3>Share of finished pull requests with a review</h3>${rows([{ name: 'This tool', value: p.reviewed.n / p.reviewed.of }, { name: 'All tools', value: typical.reviewed.n / typical.reviewed.of }], { top: 1, text: (r) => percent(r.value) })}<small>${num(p.reviewed.n)} of ${num(p.reviewed.of)}</small></div>` : '');
};

// ------------------------------------------------------------------ The people

const people = (time) => part('people', 'People', '<p><strong id="people-title"></strong> The names are those on the platform that hosts the code.</p>',
  `<div class="picks">${choice('time', 'Period', TIMES, time)}${legend(KINDS)}</div><div class="two-up" id="people"></div>`);
const drawPeople = (root, d, time) => {
  const p = d[time], total = (values) => num(sum(values));
  $('#people-title', root).textContent = `${many(p.people, 'person', 'people')} took part ${time === 'year' ? 'in the past year' : `since ${d.monthly.start.slice(0, 4)}`}.`;
  $('#people', root).innerHTML = `<div><h3>${p.people > 10 ? 'The ten most active' : 'Contributors'}</h3>${p.contributors.length ? rows(p.contributors.map(([name, ...values]) => ({ name, values })), { kinds: KINDS, text: (r) => total(r.values) }) : '<p class="soft">Nobody in this period.</p>'}${p.contributors.some(([name]) => name.endsWith('@…')) ? '<p class="note">A name with @… is the start of the email address in a commit without an account.</p>' : ''}</div>
  <div><h3>Organisations</h3>${p.organisations.length ? rows(p.organisations.map(([name, n, ...values]) => ({ name, values, n })), { kinds: KINDS, text: (r) => total(r.values), cls: 'wide' }) : '<p class="soft">None of them says where they work.</p>'}<p class="note">Only people who name their employer count here.</p></div>`;
};

const MAPPED = 10; // Fewer people do not make a map.
const users = (u, map, drawn) => {
  const n = Object.keys(u.countries).length;
  return part('users', 'Users', `<p><strong>${many(u.total, 'person', 'people')}${n > 1 ? ` in ${n} countries` : ''}</strong> starred, forked or worked on the repository. ${disclosed(u)}</p>`,
    `${drawn ? `<div id="map">${drawn.markup}</div>` : ''}${lists(u, map)}`);
};

// ------------------------------------------------------------------ Installs

/** The ten most installed tools of each month, on average. */
const TEN = installMonths.map((_, i) => sum(TOOLS.map((t) => t.installs?.[i] ?? 0).sort((a, b) => b - a).slice(0, 10)) / 10);

const installs = (t) => {
  const mine = t.installs.map((v) => v ?? 0), now = sum(mine.slice(-12)), before = sum(mine.slice(-24, -12)), last = month(installMonths.at(-1));
  const chart = (name, values, colour) => { const a = sum(values.slice(-12)), b = sum(values.slice(-24, -12)); return `<div><h3>${name}</h3><p><b class="fig">${num(a)}</b> in 12 months, ${versus(a, b, 'the 12 months before')}</p>${bars(values, { label: (i) => month(installMonths[i]), text: (v) => many(v, 'install'), says: `${name}: ${num(a)} installs in 12 months`, marks: monthMarks(installMonths[0], values.length), tall: 130, colour })}</div>`; };
  return part('installs', 'Installs', `<p><strong>${now ? `Installs ${change(now, before).replace(/^none before$/, 'began this year')}` : 'No installs in the past year'}.</strong> Package installs per month until ${last}. Each chart has its own scale.</p>`,
    `<div class="charts half">${chart(esc(t.name), mine, 'var(--m-1)')}${chart('Average of the ten most installed tools', TEN, 'var(--stone-3)')}</div>
    ${t.downloads ? `<p class="note">A second source reports ${many(t.downloads, 'install')} for the latest month. The ranking uses that number.</p>` : ''}`);
};

// ------------------------------------------------------------------ Security

const LEVELS = [['Needs work', (v) => v <= 3], ['Could be better', (v) => v > 3 && v < 8], ['Good', (v) => v >= 8]];
const RISKS = ['Critical', 'High', 'Medium', 'Low'];
const security = (t, d) => {
  const all = d.security.filter(([check]) => CHECKS[check]).map(([check, score, why]) => ({ check, score, why, ...CHECKS[check] })).sort((a, b) => RISKS.indexOf(a.risk) - RISKS.indexOf(b.risk) || a.score - b.score);
  const open = all.filter((c) => c.score == null), good = all.filter((c) => c.score >= 8).length, judged = all.length - open.length;
  const item = (c) => { const [mean] = ecosystem.security[c.check]; return `<li><a href="${checkUrl(c.check)}">${c.name}</a><span class="ten" data-tip="${esc(`${c.name}\nThis tool: ${c.score} of 10\nAll tools: ${mean.toFixed(1)} on average`)}"><i style="width:${c.score * 10}%"></i><u style="left:${mean * 10}%"></u></span><b>${c.score}</b><p>${esc((c.why ?? '').replace(/ -- score normalized to \d+$/, ''))}<small>${WEIGHTS[c.risk]}</small></p></li>`; };
  return part('security', 'Security', `<p><strong>${good} of ${judged} checks go well.</strong> The OpenSSF Scorecard gives this repository ${t.security.toFixed(1)} of 10. ${standing('security', t)} The line on each bar is the average of all tools.</p>`,
    `${LEVELS.map(([name, test]) => { const some = all.filter((c) => c.score != null && test(c.score)); return some.length ? `<h3>${name}</h3><ul class="checks">${some.map(item).join('')}</ul>` : ''; }).join('')}
    ${open.length ? `<p class="note">The Scorecard could not judge ${open.length === 1 ? 'one check' : `${open.length} checks`}: ${open.map((c) => c.short.toLowerCase()).join(', ')}.</p>` : ''}`);
};

// ------------------------------------------------------------------ Tools with the same people

const neighbours = (t, d) => {
  const all = d.related.map(([slug, n]) => ({ t: BY[slug], n })), k = 2.8, up = Math.max(...all.map((r) => height(r.t) * k + (r.t.growing ? 46 : 0))) + 12;
  return part('near', 'Related tools', `<p>They share the most people with ${esc(t.name)}, relative to the size of each group. Often they are alternatives, or they work together.</p>`,
    `<ul class="near-by">${all.map((r) => `<li><a href="#tool-${r.t.slug}"><svg viewBox="-22 ${round(-up)} 60 ${round(up + 12)}" aria-hidden="true"><g class="tower ${r.t.family}">${tower(r.t, 0, 0, 22, k, { shadow: false, minimum: 44 })}</g></svg><b>${esc(r.t.name)}</b><span>${num(r.n)} people in common</span></a></li>`).join('')}</ul>
    <a class="btn quiet" href="#compare-${[t.slug, ...all.slice(0, 2).map((r) => r.t.slug)].join('--')}">Compare ${esc(t.name)} with ${all.slice(0, 2).map((r) => esc(r.t.name)).join(' and ')}</a>`);
};

const wrong = (t) => part('wrong', 'Report a mistake', '', `<p>We collect these numbers automatically. If something about ${esc(t.name)} is wrong, please open an issue.</p><div class="go"><a class="btn" href="${REPO}/issues/new?title=${encodeURIComponent(`Data of ${t.name}`)}">Open an issue</a><a class="btn quiet" href="#method-work">How we count</a></div>`);

// ------------------------------------------------------------------ Everything together

const lost = (rest) => { const close = findTools(rest.replaceAll('-', ' ').split(' ')[0], 5); return `<section class="lost"><h1>Tool not found</h1><p>There is no tool at this address. It may have a new name.${close.length ? ` Did you mean ${close.map((t) => `<a href="#tool-${t.slug}">${esc(t.name)}</a>`).join(', ')}?` : ''}</p><div class="go"><a class="btn" href="#tools">See all tools</a><a class="btn quiet" href="#method-help">Add a tool</a></div></section>`; };

export const title = (rest) => BY[rest]?.name ?? 'Tool not found';
/** Settles when the long history is on the page. */
export let ready = null;

export const show = (main, rest) => {
  const t = BY[rest];
  if (!t) { main.innerHTML = lost(rest); return null; }
  main.innerHTML = `<div class="profile">${hero(t)}${jumpBar(esc(t.name))}${answers(t)}<div id="evidence"><p class="wait">Loading the history of ${esc(t.name)}…</p></div>${wrong(t)}</div>`;
  const root = main.firstElementChild, evidence = $('#evidence', root), jump = jumps(root);
  let map = null;
  watch(root, readWeeks(t), (e) => map?.near(e));

  jump.name({ glance: 'At a glance' });

  const state = { span: t.work ? 12 : 0, added: false, time: 'year' };
  ready = Promise.all([details(t), world()]).then(([d, places]) => {
    if (!root.isConnected) return;
    if (d.users.located >= MAPPED) map = worldMap(places, d.users.countries, { across: innerWidth > 1000 ? Math.min(innerWidth * .75, 1170) : innerWidth - 36 });
    const some = d.monthly.start != null, group = d.all.people > 0, answered = REPLIES.some(({ key }) => d.all[key]?.n >= 5);
    if (!d.year.people) state.time = 'all';
    evidence.innerHTML = (some ? work(t, d, state.span) : '') + (answered ? replies(state.time) : '') + (group ? people(state.time) : '') + (d.users.total ? users(d.users, places, map) : '') + (t.installs ? installs(t) : '') + (d.security && t.security != null ? security(t, d) : '') + (d.related.length > 1 ? neighbours(t, d) : '');
    jump.name({ glance: 'At a glance', work: 'Work', replies: 'Response times', people: 'People', users: 'Users', installs: 'Installs', security: 'Security', near: 'Related tools' });
    if (some) drawWork($('#charts', root), t, d, state);
    if (answered) drawReplies(root, d, state.time);
    if (group) drawPeople(root, d, state.time);
    root.addEventListener('click', (e) => {
      const { span, added, time } = e.target.closest('button')?.dataset ?? {};
      if (span) { state.span = +span.slice(1); press(root, 'span', span); drawWork($('#charts', root), t, d, state); }
      if (added) { state.added = added === 'yes'; press(root, 'added', added); drawWork($('#charts', root), t, d, state); }
      if (time) { state.time = time; press(root, 'time', time); if (answered) drawReplies(root, d, time); drawPeople(root, d, time); }
    });
    $('#numbers', root)?.addEventListener('toggle', (e) => { const box = $('.scroll', e.target); if (!box.innerHTML) fillTable(box, d); });
  }).catch((error) => {
    console.error(error);
    if (root.isConnected) evidence.innerHTML = `<div class="wait"><h2>The history did not load</h2><p>Check your connection, then <a href="${esc(location.href)}" data-again>load the page again</a>.</p></div>`;
  });

  root.addEventListener('click', async (e) => {
    const { copy } = e.target.closest('button')?.dataset ?? {};
    if (e.target.closest('[data-again]')) { e.preventDefault(); location.reload(); }
    if (copy) {
      const button = e.target.closest('button');
      try { await navigator.clipboard.writeText(copy); button.textContent = 'Copied'; } catch { getSelection().selectAllChildren(button.previousElementSibling); button.textContent = 'Selected'; }
    }
  });
  return jump.stop;
};
