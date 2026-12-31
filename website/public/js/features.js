// SPDX-FileCopyrightText: openmod-tracker contributors
//
// SPDX-License-Identifier: MIT

// The Feature Tracker in the look of the tracker: how much each tool covers, how well it fits a use case, and the matrix
// with the evidence for every entry. A feature counts when the tool has it today; one in development is shown but not counted.

import { $, calm, contents, day, esc, jumps, many, part, percent, plain } from './ui.js';
import { choice, watch } from './charts.js';
import { closePop, openPop } from './list.js';
import { columns, settle } from './plots.js';

const REPO = 'https://github.com/open-energy-transition/openmod-features';
const SHORT = { 'bidding-zone-review': 'Bidding zone review', 'integrated-resource-planning': 'Resource planning', 'network-development-plan': 'Network plan', 'policy-target-setting': 'Policy targets', 'portfolio-plan': 'Asset portfolio' };
const WORDS = { y: 'In the tool', dev: 'In development', n: 'Not in the tool', '?': 'Not known' };
const VERDICTS = { y: 'has this feature', dev: 'is working on this feature', n: 'does not have this feature', '?': 'has no entry for this feature' };
const phone = matchMedia('(max-width: 700px)');

let data = null;
let file = null;
const load = () => (file ??= fetch('assets/features.json').then((r) => { if (!r.ok) throw new Error(`features.json answered with status ${r.status}`); return r.json(); }));

const view = { use: 'integrated-resource-planning', tool: 'pypsa', open: new Set(), hidden: new Set(), order: ['pypsa', 'calliope', 'genx'], q: '', need: '', only: 'all', own: null, pulls: false };

// ------------------------------------------------------------------ The numbers

const has = (t, id) => t.values[id]?.[0] ?? '?';
const met = (t, ids, value = 'y') => ids.filter((id) => has(t, id) === value).length;
const everything = () => data.categories.flatMap((c) => c.features);
const ids = () => everything().map((f) => f.id);
/** All tools, the open ones first and by what they cover. The proprietary one stands at the front, for reference. */
const tools = () => data.tools.filter((t) => view.pulls || !t.pull).sort((a, b) => a.open - b.open || met(b, ids()) - met(a, ids()));
const seen = () => tools().filter((t) => !view.hidden.has(t.id));
const colour = (t) => (t.open ? 'var(--data)' : 'var(--paid)'), pale = (t) => (t.open ? 'var(--data-2)' : 'var(--paid-2)');
const uses = () => [...data.uses, ...(view.own ? [{ id: 'own', name: 'Your own list', about: 'The features that you ticked in the matrix.', assumes: [], needs: [...view.own] }] : [])];
const use = (id = view.use) => uses().find((u) => u.id === id) ?? data.uses[0];

// ------------------------------------------------------------------ The first view

const cover = (host) => columns(host, tools().map((t) => {
  const all = ids(), n = all.length, y = met(t, all), dev = met(t, all, 'dev');
  return { name: t.name, value: y / n, parts: [{ v: y / n, colour: t.pull ? 'url(#hatch)' : colour(t) }, { v: dev / n, colour: pale(t) }], tip: `${t.full}\n${y} of ${n} features\n${dev ? `${dev} more in development` : 'None in development'}${t.pull ? '\nOpen pull request' : ''}` };
}), { axis: 'Share of the features', top: 1, text: percent, tick: percent, thick: 40, says: 'Share of all features that each tool has' });

const meter = (t, needs, write = percent) => { const y = met(t, needs) / needs.length, dev = met(t, needs, 'dev') / needs.length; return `<td class="n ${t.open ? '' : 'paid'}" style="--p:${(y * 100).toFixed(1)}%;--d:${((y + dev) * 100).toFixed(1)}%">${write(y)}</td>`; };
const fits = () => `<table class="fits"><thead><tr><td></td>${data.uses.map((u) => `<th scope="col"><button type="button" class="by" data-use="${u.id}" title="${esc(u.name)}">${SHORT[u.id] ?? esc(u.name)}</button><small>of ${u.needs.length}</small><span class="scale"><i style="left:0">0</i><i style="left:100%">100</i></span></th>`).join('')}</tr></thead>
  <tbody>${tools().map((t) => `<tr><th scope="row">${esc(t.name)}</th>${data.uses.map((u) => meter(t, u.needs, (y) => String(Math.round(y * 100))).replace('<td', `<td data-go="${u.id} ${t.id}"`)).join('')}</tr>`).join('')}</tbody></table>`;

const front = () => { const open = tools().filter((t) => t.open), [best] = open, y = met(best, ids()); return part('cover', plain ? 'Coverage' : 'Which tool covers the most features?', `<p class="answer">${plain ? '' : `<b>${esc(best.name)}</b> covers the most of the open source tools: ${y} of ${ids().length} features, ${percent(y / ids().length)}. `}PLEXOS is a commercial tool and stands here as a reference.</p><p>We check each tool against ${ids().length} features in ${data.categories.length} groups, and every entry links to its evidence. Data from ${day(data.updated)}, taxonomy ${esc(data.taxonomy)}.</p>`,
  `<div class="duo"><div class="cell"><h3>Coverage</h3><p class="def">Share of all ${ids().length} features that a tool has today.</p><div class="plot" id="cover"></div></div>
    <div class="cell"><h3>Fit for a use case</h3><p class="def">Share of the features that a use case needs, in %. Open one to see what is missing.</p><div class="frame" id="fits" tabindex="0" role="region" aria-label="Fit for each use case"></div></div></div>
  <ul class="legend"><li><i style="background:var(--data)"></i>In an open source tool</li><li><i style="background:var(--data-2)"></i>In development</li><li><i style="background:var(--paid)"></i>In PLEXOS, which needs a paid licence</li><li class="only-pulls"><i class="pull"></i>Open pull request</li></ul>
  <svg class="aside" width="0" height="0" aria-hidden="true"><pattern id="hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path class="ground" d="M0 0h5v5H0z"/><path class="stripe" d="M0 0h2.2v5H0z"/></pattern></svg>`); };

// ------------------------------------------------------------------ One use case

const fit = () => {
  const u = use(), list = [...tools()].sort((a, b) => met(b, u.needs) - met(a, u.needs)), t = list.find((x) => x.id === view.tool) ?? list.find((x) => x.open), n = u.needs.length || 1;
  const missing = data.categories.map((c) => ({ c, fs: c.features.filter((f) => u.needs.includes(f.id) && has(t, f.id) !== 'y') })).filter(({ fs }) => fs.length), lack = missing.reduce((sum, { fs }) => sum + fs.length, 0), dev = met(t, u.needs, 'dev');
  return `<div class="picks">${choice('use', 'Use case', { ...Object.fromEntries(data.uses.map((x) => [x.id, SHORT[x.id] ?? x.name])), own: 'Your own list' }, u.id)}</div>
  <label class="pick-one"><span>Use case</span><select class="box" data-use-pick>${[...data.uses, { id: 'own', name: 'Your own list' }].map((x) => `<option value="${x.id}" ${x.id === u.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
  <div class="two-up"><div class="cell"><h3>${esc(u.name)}</h3><p class="def">${esc(u.about)}</p>
    <ol class="ladder">${list.map((x) => { const y = met(x, u.needs), d = met(x, u.needs, 'dev'); return `<li><button type="button" data-fit="${x.id}" aria-pressed="${x === t}"><span>${esc(x.name)}</span><span class="run"><i style="width:${(y / n) * 100}%;background:${colour(x)}"></i><i style="width:${(d / n) * 100}%;background:${pale(x)}"></i></span><b>${y}</b></button></li>`; }).join('')}</ol>
    <p class="ruler-below"><span>0</span><span>${u.needs.length} needed features</span></p>
    ${u.assumes.length ? `<details class="more"><summary>Assumptions of this use case</summary><ul class="notes">${u.assumes.map((a) => `<li>${esc(a)}</li>`).join('')}</ul></details>` : ''}
    ${u.id === 'own' ? '<p class="note">Tick features in the matrix below to change this list. <button type="button" class="link" data-yaml>Copy as YAML</button> <button type="button" class="link" data-empty>Empty the list</button></p>' : ''}</div>
  <div class="cell"><h3>${lack ? `What ${esc(t.name)} misses` : `${esc(t.name)} has everything`}</h3><p class="def">${lack ? `${many(lack, 'feature')} of the ${u.needs.length}${dev ? `, ${dev} of them in development` : ''}. Open one to see the evidence.` : `All ${u.needs.length} features that this use case needs are in the tool.`}</p>
    <dl class="misses">${missing.map(({ c, fs }) => `<div><dt>${esc(c.name)}</dt><dd>${fs.map((f) => `<button type="button" class="link ${has(t, f.id)}" data-proof="${t.id} ${f.id}">${esc(f.name)}</button>`).join('')}</dd></div>`).join('')}</dl></div></div>`;
};

// ------------------------------------------------------------------ The matrix

const SIGNS = {
  y: '<svg class="sign y" viewBox="0 0 16 16" aria-hidden="true"><path class="field" d="M0 0h16v16H0z"/><path class="tickmark" d="M4 8.3l2.7 2.7L12 5.4"/></svg>',
  dev: '<svg class="sign dev" viewBox="0 0 16 16" aria-hidden="true"><path class="half" d="M1 15L15 1v14z"/><path class="edge" d="M.75.75h14.5v14.5H.75z"/></svg>',
  n: '<svg class="sign n" viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 8h7"/></svg>',
  '?': '<svg class="sign n" viewBox="0 0 16 16" aria-hidden="true"><path d="M5.5 6a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.1.9-1.1 1.8M8 12.4v.6"/></svg>',
};
const key = () => `<ul class="signs">${Object.entries({ y: 'Yes', dev: 'In development', n: 'No' }).map(([v, name]) => `<li>${SIGNS[v]}${name}</li>`).join('')}</ul>`;

/** The features that the filters of the matrix leave, by category. */
const left = (cols) => data.categories.map((c) => ({ c, fs: c.features.filter((f) => (!view.need || use(view.need).needs.includes(f.id)) && (!view.q || `${f.name} ${f.path.join(' ')} ${c.name}`.toLowerCase().includes(view.q)) && (view.only !== 'differ' || new Set(cols.map((t) => has(t, f.id) === 'y')).size > 1)) })).filter(({ fs }) => fs.length);

/** The width of the first column of the matrix, as in the stylesheet: the side column of the page, or less on a small screen. */
const SIDE = () => (innerWidth > 1080 ? Math.max(232, Math.min(300, innerWidth * .196)) : innerWidth > 940 ? 220 : 200);
/** The tools in the columns: all of them, or as many as fit. In that case every column can change its tool. */
const inColumns = (wide) => {
  const all = seen(), n = phone.matches ? 3 : Math.max(3, Math.floor((wide - SIDE()) / 96));
  if (all.length <= n) return { cols: all, swap: phone.matches };
  view.order = [...new Set([...view.order, ...all.map((t) => t.id)])];
  return { cols: view.order.map((id) => all.find((t) => t.id === id)).filter(Boolean).slice(0, n), swap: true };
};

const TITLE = plain ? 'All features' : 'Which features does each tool have?';
const matrix = () => {
  const wide = $('#matrix')?.clientWidth || 1000, small = phone.matches, all = tools(), { cols, swap } = inColumns(wide), rows = left(cols), own = view.use === 'own' && view.own, n = rows.reduce((sum, { fs }) => sum + fs.length, 0), found = !!view.q;
  const write = small ? (y) => String(Math.round(y * 100)) : percent;
  const head = (t, i) => (swap ? `<th scope="col"><label class="swap"><b>${esc(t.name)}</b><small>Change</small><select data-swap="${t.id}" aria-label="Tool ${i + 1}">${seen().map((x) => `<option value="${x.id}" ${x === t ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label></th>`
    : `<th scope="col"><b>${esc(t.name)}</b><small>${t.pull ? 'pull request' : esc(t.version ?? '')}</small><span class="to">${t.docs ? `<a href="${esc(t.docs)}">Docs</a>` : ''}${t.source ? `<a href="${esc(t.source)}">Source</a>` : ''}</span></th>`);
  const group = ({ c, fs }) => {
    const open = found || view.open.has(c.id), list = fs.map((f) => f.id);
    let path = null;
    return `<tr class="group"><th scope="row"><button type="button" data-open-group="${c.id}" aria-expanded="${open}">${esc(c.name)} <small>${fs.length}</small></button></th>${cols.map((t) => meter(t, list, write)).join('')}</tr>${open ? fs.map((f) => {
      const p = f.path.join(', '), line = p && p !== path ? `<tr class="path"><th scope="rowgroup" colspan="${cols.length + 1}">${esc(p[0].toUpperCase() + p.slice(1))}</th></tr>` : '';
      path = p;
      return `${line}<tr class="feature"><th scope="row">${own ? `<label class="tick"><input type="checkbox" data-own="${f.id}" ${view.own.has(f.id) ? 'checked' : ''}><span>${esc(f.name)}</span></label>` : `<span title="${esc(f.about)}">${esc(f.name)}</span>`}</th>${cols.map((t) => `<td class="${t.open ? '' : 'paid'}"><button type="button" data-proof="${t.id} ${f.id}" aria-label="${esc(`${t.name}, ${f.name}: ${WORDS[has(t, f.id)]}`)}">${SIGNS[has(t, f.id)]}</button></td>`).join('')}</tr>`;
    }).join('') : ''}`;
  };
  const list = rows.flatMap(({ fs }) => fs.map((f) => f.id));
  return `<div class="sieve grid-bar"><div class="tally"><p class="count" role="status"><b>${n}</b> of ${ids().length} features</p></div><button type="button" class="box drop fold" aria-expanded="${view.fold ? 'true' : 'false'}">Filters</button><div class="all">
    <input class="box" id="feature-q" type="search" placeholder="Search the features" aria-label="Search the features" autocomplete="off" spellcheck="false" value="${esc(view.q)}">
    <select class="box ${view.need ? 'set' : ''}" data-need aria-label="Needed for">${`<option value="">For any use case</option>${uses().map((u) => `<option value="${u.id}" ${u.id === view.need ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}`}</select>
    <button type="button" class="box drop ${view.hidden.size ? 'set' : ''}" data-pick-tools aria-expanded="false">${view.hidden.size ? `${seen().length} of ${all.length} tools` : 'All tools'}</button>
    ${choice('only', 'Which features', { all: 'All', differ: 'Differences' }, view.only)}<button type="button" class="link" data-unfold>${view.open.size === data.categories.length ? 'Close all groups' : 'Open all groups'}</button>${key()}</div></div>
  <div class="frame"><table class="matrix"><thead><tr><th scope="col" class="corner">${small ? 'Feature<small>Share, in %</small>' : `<h2>${TITLE}</h2><p>Open a sign to see its evidence.</p>`}</th>${cols.map(head).join('')}</tr></thead>
  <tbody>${n ? `<tr class="group total"><th scope="row">${view.need || view.q || view.only !== 'all' ? 'All features in the list' : 'All features'} <small>${n}</small></th>${cols.map((t) => meter(t, list, write)).join('')}</tr>${rows.map(group).join('')}` : `<tr><td class="nothing" colspan="${cols.length + 1}">No feature matches.</td></tr>`}</tbody></table></div>`;
};

/** The evidence for one entry, in a panel next to its sign. On a phone it is a sheet at the bottom. */
const place = (url) => { try { const u = new URL(url), path = decodeURIComponent(u.pathname + u.hash).replace(/\/$/, ''); return `${u.host.replace(/^www\./, '')}${path.length > 46 ? `/…${path.slice(-42)}` : path}`; } catch { return url; } };
const proof = (toolId, id) => {
  const t = data.tools.find((x) => x.id === toolId), c = data.categories.find((x) => x.features.some((f) => f.id === id)), f = c.features.find((x) => x.id === id), [value, sources] = t.values[id] ?? ['?', []], web = sources.filter((s) => /^https?:/.test(s));
  return `<p class="path">${esc([c.name, ...f.path].join(', '))}</p><h3>${esc(f.name)}</h3><p>${esc(f.about)}</p>
  <p class="verdict">${SIGNS[value]}<span><b>${esc(t.name)}</b> ${VERDICTS[value]}</span></p>
  ${web.length ? `<ul class="links">${web.map((s) => `<li><a href="${esc(s)}">${esc(place(s))}</a></li>`).join('')}</ul>` : `<p class="soft">${value === 'n' ? 'No source is needed for a feature that the tool lacks.' : 'Nobody added a source yet.'}</p>`}
  <p class="others">${tools().filter((x) => x !== t).map((x) => `<button type="button" data-proof="${x.id} ${id}" class="${x.open ? '' : 'paid'}">${SIGNS[has(x, id)]}${esc(x.name)}</button>`).join('')}</p>`;
};

// ------------------------------------------------------------------ Add a tool

const add = () => part('add', 'Add a tool', '<p>Anyone who knows a tool well can add it. The new column then appears in every chart and table on this page.</p>',
  `<div class="two-up"><ol class="steps cell"><li><strong>Start from the template.</strong><p>Run <code>pixi run add-tool &lt;name&gt;</code>. It writes one file with all ${ids().length} features.</p></li><li><strong>Fill in what you know.</strong><p>Each feature gets yes, no or in development, and a link to the documentation or the code.</p></li><li><strong>Open a pull request.</strong><p>The people you name as maintainers approve it, and one of us reviews it.</p></li></ol>
  <div class="cell"><h3>What a tool needs</h3><ul class="notes"><li><strong>One file.</strong> Everything about a tool is in <code>features.yaml</code>. No change to the website is needed.</li><li><strong>A version.</strong> The entries hold for one release of the tool, so readers know what they look at.</li><li><strong>Sources.</strong> An entry without a source is allowed, and marked as such.</li></ul><div class="go"><a class="btn" href="${REPO}/blob/main/CONTRIBUTING.md">Read the guide</a><a class="btn second" href="${REPO}">Open the repository</a></div></div></div>`);

// ------------------------------------------------------------------ Everything together

export const title = () => 'Features';
export let ready = null;

export const show = (main, rest) => {
  main.innerHTML = '<p class="wait">Loading the features…</p>';
  let stop = () => {}, gone = false;
  view.pulls = rest.includes('pulls');
  ready = load().then((d) => {
    if (gone) return;
    data = d;
    if (data.uses.some((u) => u.id === rest)) view.use = rest;
    stop = begin(main, rest);
  }).catch((error) => { console.error(error); if (!gone) main.innerHTML = '<div class="wait"><h2>The features did not load</h2><p>Check your connection and load the page again.</p></div>'; });
  return () => { gone = true; closePop(); stop(); };
};

const begin = (main, rest) => {
  main.innerHTML = `<div class="tracker ${view.pulls ? 'pulls' : ''}">${contents(`<h1>Features of ${tools().length} modelling tools</h1>`)}${front()}${part('uses', plain ? 'Use cases' : 'Which tool fits a use case, and what is missing?', '<p>Pick a use case and a tool. Features in development are fainter and do not count yet.</p>', '<div id="fit"></div>')}
  <section class="wide" id="s-matrix"><header><h2>${TITLE}</h2><p>Open a group to see its features. Open a sign to see its evidence.</p></header><div id="matrix"></div></section>${add()}</div>`;
  const root = main.firstElementChild, jump = jumps(root), grid = $('#matrix', root);
  const drawFront = () => { cover($('#cover', root)); const host = $('#fits', root); host.innerHTML = fits(); settle(host); };
  const drawFit = () => { $('#fit', root).innerHTML = fit(); };
  const drawMatrix = () => { const frame = $('.frame', grid), x = frame?.scrollLeft ?? 0, y = frame?.scrollTop ?? 0; grid.innerHTML = matrix(); $('.sieve', grid).classList.toggle('open', !!view.fold); const now = $('.frame', grid); settle(now); now.scrollLeft = x; now.scrollTop = y; };
  drawFront(); drawFit(); drawMatrix();
  jump.name({ cover: 'Coverage', uses: 'Use cases', matrix: 'All features', add: 'Add a tool' });
  watch(root);
  const go = (id) => $(`#s-${id}`, root).scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth' });
  const pick = (id) => { if (id === 'own' && !view.own) view.own = new Set(use().needs); view.use = id; if (id === 'own') view.open.add('processes'); drawFit(); drawMatrix(); };

  const click = async (e) => {
    const b = e.target.closest('button, [data-go]');
    if (!b) return;
    const d = b.dataset;
    if (d.go) { const [u, t] = d.go.split(' '); view.use = u; view.tool = t; drawFit(); go('uses'); }
    if (d.use) { pick(d.use); if (b.closest('#fits')) go('uses'); else $(`[data-use="${d.use}"]`, $('#fit', root))?.focus(); }
    if (d.fit) { view.tool = d.fit; drawFit(); $(`[data-fit="${d.fit}"]`, root).focus(); }
    if (d.proof) { const [t, id] = d.proof.split(/ (.*)/); if (b.closest('#pop')) $('#pop .in').innerHTML = proof(t, id); else openPop(b, proof(t, id), { cls: 'pop-proof', label: 'Evidence' }); }
    if (d.openGroup) { if (view.open.has(d.openGroup)) view.open.delete(d.openGroup); else view.open.add(d.openGroup); drawMatrix(); $(`[data-open-group="${d.openGroup}"]`, root).focus({ preventScroll: true }); }
    if (d.only) { view.only = d.only; drawMatrix(); }
    if ('unfold' in d) { view.open = view.open.size === data.categories.length ? new Set() : new Set(data.categories.map((c) => c.id)); drawMatrix(); }
    if ('pickTools' in d) openPop(b, `<div class="ticks">${tools().map((t) => `<label class="tick"><input type="checkbox" data-seen="${t.id}" ${view.hidden.has(t.id) ? '' : 'checked'}><span>${esc(t.name)}</span></label>`).join('')}</div>`, { cls: 'pop-menu', label: 'Tools in the matrix' });
    if ('empty' in d) { view.own = new Set(); drawFit(); drawMatrix(); }
    if ('yaml' in d) { const text = [...view.own].map((id) => `${id.replaceAll('/', '.')}: y`).join('\n'); try { await navigator.clipboard.writeText(text); b.textContent = `Copied ${many(view.own.size, 'feature')}`; } catch { b.textContent = 'Copying is not allowed here'; } }
    if (b.classList.contains('fold')) { view.fold = !view.fold; drawMatrix(); }
  };
  const change = (e) => {
    const { swap, need, own, seen: id, usePick } = e.target.dataset, { value, checked } = e.target;
    if (swap) { const a = view.order.indexOf(swap), b = view.order.indexOf(value); if (a >= 0 && b >= 0) { view.order[a] = value; view.order[b] = swap; drawMatrix(); $(`[data-swap="${value}"]`, root)?.focus({ preventScroll: true }); } }
    if (need != null) { view.need = value; drawMatrix(); }
    if (usePick != null) pick(value);
    if (own) { if (checked) view.own.add(own); else view.own.delete(own); drawFit(); }
    if (id) { if (checked) view.hidden.delete(id); else if (seen().length > 1) view.hidden.add(id); else e.target.checked = true; drawMatrix(); }
  };
  const input = (e) => { if (e.target.id === 'feature-q') { view.q = e.target.value.trim().toLowerCase(); const at = e.target.selectionStart; drawMatrix(); const q = $('#feature-q', root); q.focus(); q.setSelectionRange(at, at); } };
  const pop = $('#pop');
  root.addEventListener('click', click); root.addEventListener('change', change); root.addEventListener('input', input);
  pop.addEventListener('click', click); pop.addEventListener('change', change);
  phone.addEventListener('change', drawMatrix);
  let wide = root.clientWidth;
  const sizes = new ResizeObserver(() => { if (Math.abs(root.clientWidth - wide) > 2) { wide = root.clientWidth; drawFront(); drawMatrix(); } });
  sizes.observe(root);
  if (['uses', 'matrix', 'add'].includes(rest)) requestAnimationFrame(() => $(`#s-${rest}`, root).scrollIntoView({ behavior: 'instant' }));
  else if (data.uses.some((u) => u.id === rest)) requestAnimationFrame(() => $('#s-uses', root).scrollIntoView({ behavior: 'instant' }));
  return () => { jump.stop(); sizes.disconnect(); phone.removeEventListener('change', drawMatrix); pop.removeEventListener('click', click); pop.removeEventListener('change', change); };
};
