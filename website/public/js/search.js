// SPDX-FileCopyrightText: openmod-tracker contributors
//
// SPDX-License-Identifier: MIT

// A search field with a list of tools below it. It works with the mouse, the keyboard and a screen reader.

import { $, $$, esc, many } from './ui.js';
import { BY, findTools, TOOLS } from './data.js';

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
