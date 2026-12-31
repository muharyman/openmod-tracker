// SPDX-FileCopyrightText: openmod-tracker contributors
//
// SPDX-License-Identifier: MIT

// Two ways to pick tools: a search field, and the tray that collects tools for a comparison.

import { $, $$, esc, many } from './ui.js';
import { BY, findTools, TOOLS } from './data.js';

// ================================================================== The search field

// A search field with a list of tools below it. It works with the mouse, the keyboard and a screen reader.

/** The field and its list. `id` must be unique on the page. */
export const field = (id, label, hint = '') => `<label class="vh" for="${id}">${label}</label><input class="box" id="${id}" type="search" placeholder="${label}" autocomplete="off" spellcheck="false" role="combobox" aria-expanded="false" aria-controls="${id}-list" aria-autocomplete="list">${hint}<ul id="${id}-list" class="found" role="listbox" aria-label="Tools" hidden></ul>`;

/** Bring a field to life. `pick` gets the slug of the tool that someone chose. */
export const combobox = (id, pick) => {
  const input = $(`#${id}`), box = $(`#${id}-list`);
  let hits = [], at = -1;
  const close = () => { box.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); };
  const mark = () => {
    $$('li', box).forEach((li, i) => li.setAttribute('aria-selected', i === at));
    if (at >= 0) { input.setAttribute('aria-activedescendant', `${id}-${at}`); $(`#${id}-${at}`).scrollIntoView({ block: 'nearest' }); }
  };
  const open = () => {
    hits = findTools(input.value);
    at = hits.length ? 0 : -1;
    box.innerHTML = hits.map((t, i) => `<li role="option" id="${id}-${i}" data-tool="${t.slug}"><b>${esc(t.name)}</b><span>${esc(t.owner)}</span><span>${many(t.stars, 'star')}</span></li>`).join('') || `<li class="none">No tool has this name. ${TOOLS.length} tools are listed; you can <a href="#method-help">add one</a> or see <a href="#method-tools">which ones we left out</a>.</li>`;
    box.hidden = !input.value.trim();
    input.setAttribute('aria-expanded', String(!box.hidden));
    mark();
  };
  const choose = (slug) => { if (!BY[slug]) return; input.value = ''; close(); pick(slug); };
  input.addEventListener('input', open);
  input.addEventListener('focus', open);
  input.addEventListener('blur', () => setTimeout(close, 150));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (hits.length) { at = (at + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length; mark(); } }
    if (e.key === 'Enter' && hits[at]) { e.preventDefault(); choose(hits[at].slug); }
    if (e.key === 'Escape') { input.value = ''; close(); input.blur(); }
  });
  box.addEventListener('pointerdown', (e) => { const li = e.target.closest('[data-tool]'); if (li) { e.preventDefault(); choose(li.dataset.tool); } });
  return input;
};

// ================================================================== The tray

// The tools that someone collects for a comparison. A tray at the bottom of the page shows them.

export const MOST = 4;
let picked = [];
try { picked = (JSON.parse(sessionStorage.getItem('compare')) ?? []).filter((slug) => BY[slug]).slice(0, MOST); } catch { /* Start with an empty tray. */ }

const has = (slug) => picked.includes(slug);
export const address = (slugs) => `#compare-${slugs.join('--')}`;
const label = (slug) => (has(slug) ? 'Remove from comparison' : picked.length === MOST ? 'Tray is full' : 'Add to comparison');

/** A button that adds a tool to the tray or takes it out again. */
export const compareButton = (slug) => `<button type="button" class="btn second" data-basket="${slug}" aria-pressed="${has(slug)}">${label(slug)}</button>`;

const draw = () => {
  const tray = $('#tray');
  tray.hidden = !picked.length;
  tray.innerHTML = picked.length ? `<ul>${picked.map((slug) => `<li>${esc(BY[slug].name)}<button type="button" data-basket="${slug}" aria-label="Take ${esc(BY[slug].name)} out"><svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button></li>`).join('')}</ul>${picked.length > 1 ? `<a class="btn" href="${address(picked)}">Compare ${picked.length} tools</a>` : '<span>Add one more to compare</span>'}` : '';
  for (const b of document.querySelectorAll('.btn[data-basket]')) { b.textContent = label(b.dataset.basket); b.setAttribute('aria-pressed', has(b.dataset.basket)); }
  for (const b of document.querySelectorAll('.add[data-basket]')) b.setAttribute('aria-pressed', has(b.dataset.basket));
  try { sessionStorage.setItem('compare', JSON.stringify(picked)); } catch { /* The tray lasts until the page closes. */ }
};

export const collected = () => picked;
/** Take over the tools that the comparison shows. */
export const collect = (slugs) => { picked = [...slugs]; draw(); };

export const startTray = () => {
  document.addEventListener('click', (e) => {
    const slug = e.target.closest('[data-basket]')?.dataset.basket;
    if (!slug) return;
    if (has(slug)) picked = picked.filter((s) => s !== slug);
    else if (picked.length < MOST) picked = [...picked, slug];
    draw();
  });
  draw();
};
