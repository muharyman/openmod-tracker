// SPDX-FileCopyrightText: openmod-tracker contributors
//
// SPDX-License-Identifier: MIT

// The tools that someone collects for a comparison. A tray at the bottom of the page shows them.

import { $, esc } from './ui.js';
import { BY } from './data.js';

export const MOST = 4;
let picked = [];
try { picked = (JSON.parse(sessionStorage.getItem('compare')) ?? []).filter((slug) => BY[slug]).slice(0, MOST); } catch { /* Start with an empty tray. */ }

const has = (slug) => picked.includes(slug);
export const address = (slugs) => `#compare-${slugs.join('--')}`;
const label = (slug) => (has(slug) ? 'Remove from comparison' : picked.length === MOST ? 'Tray is full' : 'Add to comparison');

/** A button that adds a tool to the tray or takes it out again. */
export const button = (slug) => `<button type="button" class="btn second" data-basket="${slug}" aria-pressed="${has(slug)}">${label(slug)}</button>`;

const draw = () => {
  const tray = $('#tray');
  tray.hidden = !picked.length;
  tray.innerHTML = picked.length ? `<ul>${picked.map((slug) => `<li>${esc(BY[slug].name)}<button type="button" data-basket="${slug}" aria-label="Take ${esc(BY[slug].name)} out"><svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button></li>`).join('')}</ul>${picked.length > 1 ? `<a class="btn" href="${address(picked)}">Compare ${picked.length} tools</a>` : '<span>Add one more to compare</span>'}` : '';
  for (const b of document.querySelectorAll('.btn[data-basket]')) { b.textContent = label(b.dataset.basket); b.setAttribute('aria-pressed', has(b.dataset.basket)); }
  try { sessionStorage.setItem('compare', JSON.stringify(picked)); } catch { /* The tray lasts until the page closes. */ }
};

export const all = () => picked;
/** Take over the tools that the comparison shows. */
export const set = (slugs) => { picked = [...slugs]; draw(); };

export const start = () => {
  document.addEventListener('click', (e) => {
    const slug = e.target.closest('[data-basket]')?.dataset.basket;
    if (!slug) return;
    if (has(slug)) picked = picked.filter((s) => s !== slug);
    else if (picked.length < MOST) picked = [...picked, slug];
    draw();
  });
  draw();
};
