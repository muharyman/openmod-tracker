// SPDX-FileCopyrightText: openmod-tracker contributors
//
// SPDX-License-Identifier: MIT

// The bar below the head of a long page. It says what the page is about, jumps to a section and marks the one in view.

import { $, $$, calm } from './ui.js';

export const jumpBar = (name) => `<nav class="jump" aria-label="On this page"><b>${name}</b><div id="jump"></div></nav>`;

/** Bring the bar to life. `went` hears the name of the section that someone jumps to. */
export const jumps = (root, went = null) => {
  const bar = $('#jump', root);
  let seen = null;
  const mark = (id) => $$('button', bar).forEach((b) => {
    const here = b.dataset.to === id;
    b.classList.toggle('here', here);
    if (here && bar.scrollWidth > bar.clientWidth) bar.scrollTo({ left: b.offsetLeft - 40 });
  });
  bar.addEventListener('click', (e) => {
    const { to } = e.target.closest('button')?.dataset ?? {};
    if (!to) return;
    $(`#s-${to}`, root).scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth' });
    went?.(to);
  });
  return {
    /** Name the sections, as { id: name }. A section has the element id `s-<id>`; names without a section are left out. */
    name(sections) {
      const there = Object.entries(sections).filter(([id]) => $(`#s-${id}`, root));
      seen?.disconnect();
      bar.innerHTML = there.map(([id, name]) => `<button type="button" data-to="${id}">${name}</button>`).join('');
      seen = new IntersectionObserver((all) => { for (const { target, isIntersecting } of all) if (isIntersecting) mark(target.id.slice(2)); }, { rootMargin: '-30% 0px -65% 0px' });
      for (const [id] of there) seen.observe($(`#s-${id}`, root));
    },
    stop: () => seen?.disconnect(),
  };
};
