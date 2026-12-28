// SPDX-FileCopyrightText: openmod-tracker contributors
//
// SPDX-License-Identifier: MIT

// The home page: the city of tools, like a map with its key, and what to think about before you choose.

import { $, $$, calm, day, esc, many, num, opens, part, textWidth, tips, toolAt } from './ui.js';
import { about, BY, FAMILIES, site, TASKS, TOOLS } from './data.js';
import { lights } from './charts.js';
import { box, city, street } from './iso.js';

const REPO = 'https://github.com/open-energy-transition/openmod-tracker';
const count = (test) => TOOLS.filter(test).length;

// ------------------------------------------------------------------ The city

const CRANE = '<svg viewBox="0 0 30 27" aria-hidden="true"><path d="M8 27V6M1 3l7 3 20 10M8 1L1 3M8 1l14 12M8 6V1M22 13v7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

const keys = (id, name, items) => `<div class="keys" role="group" aria-labelledby="${id}"><h2 id="${id}">${name}</h2>${items.map(([only, label, n, icon = '']) => `<button type="button" data-only="${only}" aria-pressed="false">${icon}<span>${label}</span><span>${n}</span></button>`).join('')}</div>`;

const hero = () => `<section class="hero" aria-label="The city of tools">
  <div class="panel">
    <div><h1>${TOOLS.length} open source tools for energy system modelling</h1>
    <p>Each tower is one tool. Its height shows the stars on GitHub or GitLab. A lit window means that people worked on the tool in those two weeks of the past year.</p></div>
    ${keys('by-task', 'Task', Object.entries(TASKS).map(([k, { name }]) => [`task ${k}`, name, count((t) => t.tasks.includes(k))]))}
    ${keys('by-work', 'Activity', [['growing yes', 'Work at least doubled', count((t) => t.growing), CRANE]])}
    <p class="date">Data from ${day(site.updated)}<br><a href="#method">How to read the city</a></p>
  </div>
  <div class="stage">
    <svg class="city" id="city" tabindex="0" role="group" aria-label="A city of ${TOOLS.length} towers, one per tool. Walk with the arrow keys and press Enter to open a tool."></svg>
    <aside class="card" id="plaque" aria-live="polite"></aside>
    ${keys('by-language', 'Language', Object.entries(FAMILIES).map(([k, { name }]) => [`family ${k}`, name, count((t) => t.family === k), `<svg class="tower ${k}" viewBox="-13 -18 26 27" aria-hidden="true">${box(0, 0, 12, 11)}</svg>`]))}
  </div>
</section>`;

const plaque = (t) => `<h2><a href="#tool-${t.slug}">${esc(t.name)}</a></h2>
  <p>${esc(about(t))}</p>
  <dl>
    <div><dt>Stars</dt><dd>${num(t.stars)}</dd></div>
    <div><dt>Language</dt><dd>${esc(t.language ?? 'Not detected')}</dd></div>
    <div><dt>Past year</dt><dd>${t.tracked ? `${lights(t)}<span class="vh">Work in ${t.lit} of 26 fortnights</span>` : 'No data'}</dd></div>
  </dl>
  <div class="go"><a class="btn" href="#tool-${t.slug}">Open profile</a><a class="btn quiet" href="#compare-${t.slug}">Compare</a></div>`;

const startCity = (root) => {
  const svg = $('#city', root), hero = $('.hero', root), town = city(TOOLS);
  svg.setAttribute('viewBox', town.viewBox.join(' '));
  svg.innerHTML = `${town.ground}<g>${town.at.map(({ t, markup }) => `<g class="tower ${t.family}" data-tool="${t.slug}">${markup}</g>`).join('')}</g><g class="flags"></g>`;
  const place = Object.fromEntries(town.at.map((p) => [p.t.slug, p]));
  const towers = Object.fromEntries($$('.tower', svg).map((g) => [g.dataset.tool, g]));
  let only = '', pick = '';

  const matches = (t) => { const [kind, value] = only.split(' '); return !only || (kind === 'task' ? t.tasks.includes(value) : kind === 'family' ? t.family === value : t.growing); };

  // Flags name the towers. They keep their size on the screen, and move up until they hide no other flag.
  const flags = () => {
    const px = 1 / Math.min(svg.clientWidth / town.viewBox[2], svg.clientHeight / town.viewBox[3]) || 1;
    svg.style.setProperty('--px', px);
    const names = px > 2 ? [] : (only ? TOOLS.filter(matches).slice(0, 5) : TOOLS.filter((t) => t.stars > 1000)).filter((t) => t.slug !== pick);
    const taken = [];
    const flag = (t, cls) => {
      const { x, y } = town.top(place[t.slug]), wide = (textWidth(t.name, 11.5) + 13) * px, high = 20 * px;
      const left = cls ? x - wide / 2 : x < -5 ? x - wide + .5 : x > 5 ? x - .5 : x - wide / 2;
      let up = (t.growing ? 58 : 22) + high;
      const hits = () => taken.some((b) => left < b.x + b.w + 4 && left + wide + 4 > b.x && y - up < b.y + b.h + 4 && y - up + high + 4 > b.y);
      while (hits()) up += 12;
      taken.push({ x: left, y: y - up, w: wide, h: high });
      return `<g class="flag ${cls}"><path d="M${x} ${y - 6}V${y - up + 4}"/><rect x="${left}" y="${y - up}" width="${wide}" height="${high}"/><text x="${left + wide / 2}" y="${y - up + high * .7}" text-anchor="middle" style="font-size:${11.5 * px}px">${esc(t.name)}</text></g>`;
    };
    const mine = pick ? flag(BY[pick], 'mine') : '';
    $('.flags', svg).innerHTML = names.map((t) => flag(t, '')).join('') + mine;
  };
  const choose = (slug) => {
    if (slug === pick) return;
    towers[pick]?.classList.remove('picked');
    pick = slug;
    towers[slug].classList.add('picked');
    $('#plaque', root).innerHTML = plaque(BY[slug]);
    flags();
  };
  const filter = (value) => {
    only = only === value ? '' : value;
    $$('[data-only]', hero).forEach((b) => b.setAttribute('aria-pressed', b.dataset.only === only));
    for (const [slug, g] of Object.entries(towers)) g.classList.toggle('dim', !matches(BY[slug]));
    const best = TOOLS.find(matches);
    if (best && best.slug !== pick) choose(best.slug); else flags();
  };

  svg.addEventListener('pointerover', (e) => { const slug = toolAt(e); if (slug && e.pointerType !== 'touch') choose(slug); });
  svg.addEventListener('click', (e) => { const slug = toolAt(e); if (slug) choose(slug); });
  opens(svg, toolAt);
  svg.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (e.key === 'Enter') location.hash = `tool-${pick}`;
    if (!step) return;
    e.preventDefault();
    const row = TOOLS.filter(matches);
    choose(row[(row.findIndex((t) => t.slug === pick) + step + row.length) % row.length].slug);
  });
  hero.addEventListener('click', (e) => { const b = e.target.closest('[data-only]'); if (b) filter(b.dataset.only); });
  choose(TOOLS[0].slug);

  let seen = calm.matches;
  try { seen ||= !!sessionStorage.getItem('seen'); sessionStorage.setItem('seen', '1'); } catch { /* The city rises on every visit. */ }
  if (!seen) {
    svg.classList.add('rise');
    for (const { t, x, y } of town.at) { towers[t.slug].style.cssText = `transform-origin:${x}px ${y}px;animation-delay:${Math.round(y * .9)}ms`; }
  }
  const watch = new ResizeObserver(flags);
  watch.observe(svg);
  return () => watch.disconnect();
};

// ------------------------------------------------------------------ One street per task

const tasks = () => part('tasks', 'Tools by task', `<p>The tools with the most stars for each kind of study. Only ${count((t) => t.tasks.length)} of the ${TOOLS.length} tools have a task so far. If you maintain one, <a href="${REPO}/edit/main/inventory/categories.csv">add yours</a>.</p>`,
  `<div class="streets">${Object.entries(TASKS).map(([k, { name, asks }]) => { const some = TOOLS.filter((t) => t.tasks.includes(k)); return `<div><h3><a href="#tools-${k}">${name}</a></h3><p class="soft">${asks}</p><svg data-street="${k}" role="img" aria-label="${name}: ${esc(some.slice(0, 6).map((t) => `${t.name}, ${t.stars} stars`).join('; '))}"></svg><p><a href="#tools-${k}">Rank ${some.length === 2 ? 'both tools' : `all ${some.length} tools`}</a></p></div>`; }).join('')}</div>`);

const drawStreets = (root) => $$('[data-street]', root).forEach((svg) => {
  const wide = svg.parentNode.clientWidth, s = street(TOOLS.filter((t) => t.tasks.includes(svg.dataset.street)).slice(0, Math.floor((wide - 24) / 28)));
  svg.setAttribute('viewBox', `-1 ${s.top} ${wide} ${-s.top + 14}`);
  svg.innerHTML = s.markup;
});

// ------------------------------------------------------------------ Before you choose

const choose = () => {
  const top = TOOLS.slice(0, 50), quiet = top.filter((t) => t.tracked && !t.year.commits).length;
  const known = TOOLS.filter((t) => t.contributors != null), small = known.filter((t) => t.contributors < 10).length;
  const facts = [
    [`${quiet} of the 50`, 'most starred tools had no commit in the past year. A quiet tool can still be finished and in daily use, so look at stars and activity together.'],
    [`${small} of ${known.length}`, 'tools with a known team size have fewer than ten contributors. If you depend on a small project, plan to support it with time or money.'],
    [`${count((t) => !Object.keys(t.packages).length)} of ${TOOLS.length}`, 'tools are in no package index that we know of, such as PyPI or conda-forge. You have to install them from source.'],
    [`${count((t) => t.licenceGroup === 'none')} of ${TOOLS.length}`, 'tools have no licence that we could find. You can read their code, but you have no right to use it.'],
  ];
  const asks = [
    ['Documentation', 'We can tell that a tool has documentation, not whether it is complete or up to date.'],
    ['Support', 'Look for a forum, a mailing list or an issue tracker where questions get answers.'],
    ['Published studies', 'Has someone used the tool for a study like yours? This says more about the fit than any number here.'],
    ['Licence', 'A permissive licence such as MIT allows almost everything. A copyleft licence such as GPL asks you to share your changes.'],
    ['Connections', 'Many tools cover one step only, so they have to exchange data with the rest of your tools. Check that you can also contribute changes.'],
  ];
  return part('choose', 'Before you choose', '<p>The numbers help you to narrow down the list. Whether a tool fits your study is up to you to check.</p>',
    `<div class="two-up"><div><h3>What the data shows</h3><ul class="notes">${facts.map(([n, p]) => `<li><strong>${n}</strong> ${p}</li>`).join('')}</ul></div>
    <div><h3>What to check yourself</h3><ul class="notes">${asks.map(([what, p]) => `<li><strong>${what}.</strong> ${p}</li>`).join('')}</ul></div></div>`);
};

const add = () => part('add', 'Add a tool', '', `<p>Is a tool missing? Propose it on GitHub, or add it to the list yourself. We collect the numbers once a month.</p>
  <div class="go"><a class="btn" href="${REPO}/issues/new?template=TOOLS.yml">Propose a tool</a><a class="btn quiet" href="#method-tools">How we collect tools</a></div>`);

export const show = (main) => {
  main.innerHTML = hero() + tasks() + choose() + add();
  const stop = startCity(main);
  drawStreets(main);
  const resize = () => drawStreets(main);
  addEventListener('resize', resize);
  for (const svg of $$('[data-street]', main)) opens(svg, toolAt);
  tips($('.streets', main), '[data-tool]', (el) => { const t = BY[el.dataset.tool]; return `<b>${esc(t.name)}</b><br>${many(t.stars, 'star')}, ${t.tracked ? `work in ${t.lit} of 26 fortnights` : 'activity unknown'}`; });
  return () => { stop(); removeEventListener('resize', resize); };
};
