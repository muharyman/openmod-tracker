// SPDX-FileCopyrightText: openmod-tracker contributors
//
// SPDX-License-Identifier: MIT

// The creative corner: the data as a city, as mountain ridges and as streets.

import { $, $$, addDays, addMonths, calm, day, esc, many, monthShort, num, opens, part, round, textWidth, tips, toolAt } from './ui.js';
import { about, BY, FAMILIES, site, TASKS, TOOLS } from './data.js';
import { box, city, lights, street, watch } from './charts.js';
import { howToRead } from './method.js';

const count = (test) => TOOLS.filter(test).length;
const VIEWS = { __proto__: null, city: 'City', ridges: 'Ridges', streets: 'Streets' };
const tabs = (now) => `<div class="jump titled"><div class="now"><h1>Creative corner</h1></div><nav aria-label="Pictures">${Object.entries(VIEWS).map(([k, name]) => `<a href="#corner${k === 'city' ? '' : `-${k}`}" ${k === now ? 'aria-current="page"' : ''}>${name}</a>`).join('')}</nav></div>`;
const keys = (id, name, items) => `<div class="keys" role="group" aria-labelledby="${id}"><h3 id="${id}">${name}</h3>${items.map(([only, label, n, icon = '']) => `<button type="button" data-only="${only}" aria-pressed="false">${icon}<span>${label}</span><span>${n}</span></button>`).join('')}</div>`;

// ------------------------------------------------------------------ The city

const CRANE = '<svg viewBox="0 0 30 27" aria-hidden="true"><path d="M8 27V6M1 3l7 3 20 10M8 1L1 3M8 1l14 12M8 6V1M22 13v7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

const hero = () => `<section class="hero" aria-label="The city of tools">
  <div class="panel">
    <div><h2>City</h2>
    <p>Each tower is one tool. Its height shows the stars on GitHub or GitLab. A lit window means that people worked on the tool in those two weeks of the past year.</p></div>
    ${keys('by-task', 'Task', Object.entries(TASKS).map(([k, { name }]) => [`task ${k}`, name, count((t) => t.tasks.includes(k))]))}
    ${keys('by-work', 'Activity', [['growing yes', 'Work at least doubled', count((t) => t.growing), CRANE]])}
    <p class="date">Data from ${day(site.updated)}<br><button type="button" class="link" data-read>How to read a tower</button></p>
  </div>
  <div class="stage">
    <svg class="city" id="city" tabindex="0" role="group" aria-label="A city of ${TOOLS.length} towers, one per tool. Walk with the arrow keys and press Enter to open a tool."></svg>
    <aside class="plaque" id="plaque" aria-live="polite"></aside>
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
  <div class="go"><a class="btn" href="#tool-${t.slug}">Open profile</a><a class="btn second" href="#compare-${t.slug}">Compare</a></div>`;

const startCity = (root) => {
  const svg = $('#city', root), stage = $('.hero', root), town = city(TOOLS);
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
    $$('[data-only]', stage).forEach((b) => b.setAttribute('aria-pressed', b.dataset.only === only));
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
  stage.addEventListener('click', (e) => { const b = e.target.closest('[data-only]'); if (b) filter(b.dataset.only); });
  choose(TOOLS[0].slug);

  let seen = calm.matches;
  try { seen ||= !!sessionStorage.getItem('seen'); sessionStorage.setItem('seen', '1'); } catch { /* The city rises on every visit. */ }
  if (!seen) {
    svg.classList.add('rise');
    for (const { t, x, y } of town.at) { towers[t.slug].style.cssText = `transform-origin:${x}px ${y}px;animation-delay:${Math.round(y * .9)}ms`; }
  }
  const sizes = new ResizeObserver(flags);
  sizes.observe(svg);
  return () => sizes.disconnect();
};

// ------------------------------------------------------------------ The ridges

const RIDGES = 11, SHADES = Array.from({ length: RIDGES }, (_, i) => `var(--ridge-${i + 1})`);
/** The busiest tools, for everyone or for one kind of study. */
const busiest = (task) => TOOLS.filter((t) => t.work && (!task || t.tasks.includes(task))).sort((a, b) => b.work - a.work).slice(0, RIDGES);
const ridges = () => `<section class="hero" aria-label="The work of the past year as mountain ridges">
  <div class="panel"><div><h2>Ridges</h2><p>Each ridge is one tool, and its height is the work of each week in the past year. The busiest tool stands at the back.</p></div>
  ${keys('by-task', 'Tools', [['', 'All tools', count((t) => t.work)], ...Object.entries(TASKS).map(([k, { name }]) => [k, name, count((t) => t.work && t.tasks.includes(k))])])}
  <p class="date">Year to ${day(site.end)}</p></div>
  <div class="stage land"><svg id="land" role="group" aria-label="Weekly work, one ridge per tool"></svg></div></section>`;

const startRidges = (root) => {
  const svg = $('#land', root);
  let task = '';
  const draw = () => {
    const W = svg.clientWidth, H = svg.clientHeight, small = W < 700, list = busiest(task), n = list.length, foot = 26, colours = SHADES.slice(RIDGES - n);
    if (!W || !H) return;
    const most = Math.sqrt(Math.max(...list.flatMap((t) => t.weeks))), tall = (H - foot) * .46, first = (H - foot) * .5, gap = (H - foot - first - 16) / Math.max(1, n - 1);
    const lines = list.map((t, i) => t.weeks.map((v, j) => [-10 + (j / 51) * (W + 20), first + i * gap - (Math.sqrt(v) / most) * tall * (1 - i * .03)]));
    const curve = (p) => p.reduce((d, [x, y], i) => { if (!i) return `M${round(x)} ${round(y)}`; const [a, b] = p[i - 1], m = round((a + x) / 2); return `${d}C${m} ${round(b)} ${m} ${round(y)} ${round(x)} ${round(y)}`; }, '');
    const at = (p, x) => { const j = Math.max(0, Math.min(50.999, ((x + 10) / (W + 20)) * 51)), a = Math.floor(j), k = j - a, s = k * k * (3 - 2 * k); return p[a][1] * (1 - s) + p[a + 1][1] * s; };
    const placed = [];
    // Each name stands where its own slope is open: below its ridge and above the ridges in front of it.
    const names = list.map((t, i) => {
      const w = textWidth(t.name, small ? 12 : 13.5) + 12;
      let best = [-1e9];
      for (let x = 14; x < W - w - 14; x += 9) {
        let roof = -1e9, floor = H - foot - 2;
        for (let q = 0; q <= w; q += 7) { roof = Math.max(roof, at(lines[i], x + q)); for (let k = i + 1; k < n; k++) floor = Math.min(floor, at(lines[k], x + q)); }
        const room = Math.min(floor - roof, 40), near = placed.some((p) => Math.abs(p - x) < (small ? 50 : 150)) ? 11 : 0;
        if (room - near > best[0]) best = [room - near, x, roof, floor];
      }
      placed.push(best[1]);
      return best[3] - best[2] < 15 ? '' : `<text x="${round(best[1] + 6)}" y="${round(best[2] + Math.min(20, (best[3] - best[2]) / 2 + 5))}" class="${RIDGES - n + i < 5 ? 'deep' : ''}">${esc(t.name)}</text>`;
    });
    const months = Array.from({ length: 12 }, (_, i) => addMonths(site.end.slice(0, 7), i - 11)), start = Date.parse(addDays(site.end, -52 * 7)), x = (m) => ((Date.parse(`${m}-01`) - start) / (52 * 7 * 864e5)) * W;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = `<circle class="sun" cx="${W * .78}" cy="${H * .2}" r="${small ? 34 : 62}"/>${list.map((t, i) => `<g data-tool="${t.slug}"><path d="${curve(lines[i])}V${H - foot}H-10Z" fill="${colours[i]}"/>${names[i]}</g>`).join('')}<rect class="foot" y="${H - foot}" width="${W}" height="${foot}"/>${months.filter((_, i) => !small || i % 3 === 0).map((m) => `<path class="mark" d="M${round(x(m))} ${H - foot}v5"/><text class="month" x="${round(x(m)) + 5}" y="${H - 9}">${m.endsWith('-01') || m === months[0] ? monthShort(m) : monthShort(m).slice(0, 3)}</text>`).join('')}`;
  };
  const press = () => $$('[data-only]', root).forEach((b) => b.setAttribute('aria-pressed', b.dataset.only === task));
  root.addEventListener('click', (e) => { const b = e.target.closest('[data-only]'); if (b) { task = b.dataset.only; press(); draw(); } });
  opens(svg, toolAt);
  tips(svg, '[data-tool]', (g) => { const t = BY[g.dataset.tool]; return `<b>${esc(t.name)}</b><br>${many(t.work, 'action')} in the past year<br>Busiest week: ${num(Math.max(...t.weeks))}`; });
  press(); draw();
  document.fonts?.ready.then(draw);
  const sizes = new ResizeObserver(draw);
  sizes.observe(svg.parentNode);
  return () => sizes.disconnect();
};

// ------------------------------------------------------------------ The streets

const streets = () => part('tasks', 'Streets', `<p>The tools with the most stars for each kind of study. Only ${count((t) => t.tasks.length)} of the ${TOOLS.length} tools have a task so far.</p>`, `<div class="streets">${Object.entries(TASKS).map(([k, { name, asks }]) => { const some = TOOLS.filter((t) => t.tasks.includes(k)); return `<div class="cell"><h3><a href="#tools-${k}">${name}</a></h3><p class="def">${asks}</p><svg data-street="${k}" role="img" aria-label="${name}: ${esc(some.slice(0, 6).map((t) => `${t.name}, ${t.stars} stars`).join('; '))}"></svg><p><a href="#tools-${k}">Show ${some.length === 2 ? 'both tools' : `all ${some.length} tools`}</a></p></div>`; }).join('')}</div>`);
const startStreets = (root) => {
  const draw = () => $$('[data-street]', root).forEach((svg) => {
    const wide = svg.clientWidth, s = street(TOOLS.filter((t) => t.tasks.includes(svg.dataset.street)).slice(0, Math.floor((wide - 24) / 28)));
    svg.setAttribute('viewBox', `-1 ${s.top} ${wide} ${-s.top + 14}`);
    svg.innerHTML = s.markup;
  });
  draw();
  addEventListener('resize', draw);
  for (const svg of $$('[data-street]', root)) opens(svg, toolAt);
  tips($('.streets', root), '[data-tool]', (el) => { const t = BY[el.dataset.tool]; return `<b>${esc(t.name)}</b><br>${many(t.stars, 'star')}, ${t.tracked ? `work in ${t.lit} of 26 fortnights` : 'activity unknown'}`; });
  return () => removeEventListener('resize', draw);
};

export const title = () => 'Creative corner';
export const show = (main, rest) => {
  const view = VIEWS[rest] ? rest : 'city', [html, begin] = { city: [hero, startCity], ridges: [ridges, startRidges], streets: [streets, startStreets] }[view];
  main.innerHTML = `<div class="corners">${tabs(view)}${html()}${view === 'city' ? howToRead() : ''}</div>`;
  scrollTo({ top: 0, behavior: 'instant' });
  const root = main.firstElementChild, read = $('#s-read', root);
  $('[data-read]', root)?.addEventListener('click', () => read.scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth' }));
  if (read) watch(read);
  return begin(root);
};
