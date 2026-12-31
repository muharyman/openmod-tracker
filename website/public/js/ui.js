// SPDX-FileCopyrightText: openmod-tracker contributors
//
// SPDX-License-Identifier: MIT

// Small helpers that every page uses: finding elements, writing numbers and dates, the tooltip, the list of sections.

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

export const esc = (text) => String(text ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** A name that may break inside a long word, such as PowerSimulations.jl, where a column is narrow. */
export const breakable = (name) => String(name).split(/(?<=[a-z])(?=[A-Z.])|(?<=_)/).map(esc).join('<wbr>');
export const sum = (values) => values.reduce((total, v) => total + (v || 0), 0);
export const round = (v, digits = 1) => +v.toFixed(digits);

export const num = (v) => (v == null ? 'No data' : Math.round(v).toLocaleString('en-GB'));
export const many = (n, one, more = `${one}s`) => `${num(n)} ${n === 1 ? one : more}`;
export const percent = (v) => `${Math.round(v * 100)}%`;

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** "2026-09" to "September 2026". */
export const month = (m) => `${MONTHS[m.slice(5, 7) - 1]} ${m.slice(0, 4)}`;
export const monthShort = (m) => `${MONTHS[m.slice(5, 7) - 1].slice(0, 3)} ${m.slice(0, 4)}`;
/** "2026-09-26" to "26 Sep 2026". */
export const day = (d) => (d ? `${+d.slice(8, 10)} ${monthShort(d)}` : 'No data');
/** The month that lies `n` months after `m`, both as "2026-09". */
export const addMonths = (m, n) => { const i = +m.slice(0, 4) * 12 + (m.slice(5, 7) - 1) + n; return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`; };
export const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

/** "up 23%" or "down 4%", or words when a percentage would say little. */
export const change = (now, before) => {
  if (!before) return now ? 'none before' : 'none at all';
  if (now >= before * 3) return `${round(now / before, 0)} times as many`;
  const p = Math.round((now / before - 1) * 100);
  return p === 0 ? 'no change' : `${p > 0 ? 'up' : 'down'} ${Math.abs(p)}%`;
};

/** "90% more than the year before", for use after a number. */
export const versus = (now, before, then = 'the year before') => {
  if (!before || !now) return `after ${before ? num(before) : 'none'} ${then}`;
  if (now >= before * 3) return `${round(now / before, 0)} times as many as ${then}`;
  const p = Math.round((now / before - 1) * 100);
  return p === 0 ? `as many as ${then}` : `${Math.abs(p)}% ${p > 0 ? 'more' : 'fewer'} than ${then}`;
};

/** "a, b and c". */
export const list = (words) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`);

/** For the review only: design D gives its parts plain names. In the other designs, a part asks a question and answers it. */
export const plain = document.documentElement.dataset.design === 'd';

/** A part of a page: its name with a note in the side column, and what it shows on the stage next to it. */
export const part = (id, name, note, content, cls = '') => `<section class="part ${cls}" id="s-${id}"><header><div><h2>${name}</h2>${note}</div></header><div class="body">${content}</div></section>`;

/** "Name\nsecond line" as a tooltip, with the first line in bold. */
export const lines = (text) => { const [first, ...more] = text.split('\n'); return `<b>${esc(first)}</b>${more.map((line) => `<br>${esc(line)}`).join('')}`; };

const pen = document.createElement('canvas').getContext('2d'), FONT = getComputedStyle(document.body).fontFamily;
/** How wide a word on a chart is, in pixels at the given size. */
export const textWidth = (text, size, weight = 500) => { pen.font = `${weight} ${size}px ${FONT}`; return pen.measureText(text).width; };

export const calm = matchMedia('(prefers-reduced-motion: reduce)');

/** The button in the head that turns the page dark and back. The choice holds for every page of the site that is open. */
export const theme = () => {
  const root = document.documentElement, button = $('#mode'), dark = () => root.dataset.mode === 'dark';
  const draw = (on) => { if (on) root.dataset.mode = 'dark'; else delete root.dataset.mode; button.setAttribute('aria-pressed', on); };
  const read = () => { try { draw(localStorage.getItem('mode') === 'dark'); } catch { /* It stays as it is. */ } };
  button.addEventListener('click', () => {
    draw(!dark());
    try { if (dark()) localStorage.setItem('mode', 'dark'); else localStorage.removeItem('mode'); } catch { /* The choice lasts until the page closes. */ }
  });
  addEventListener('storage', read);
  addEventListener('pageshow', read); // On the way back, a browser may show the page as somebody left it.
  draw(dark());
};

const tip = $('#tip');
/** Show a tooltip next to the pointer, or above an element that has the keyboard focus. */
const showTip = (event, html) => {
  tip.innerHTML = html;
  tip.hidden = false;
  let { clientX: x, clientY: y } = event;
  if (x == null || (event.type === 'focusin')) { const b = event.target.getBoundingClientRect(); x = b.x + b.width / 2; y = b.y; }
  const { offsetWidth: w, offsetHeight: h } = tip;
  tip.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, x + 14))}px`;
  tip.style.top = `${y - h - 14 < 6 ? y + 22 : y - h - 14}px`;
};
export const hideTip = () => { tip.hidden = true; };

let finger = false; // Whether a finger touched the page last. It cannot hover.
addEventListener('pointerdown', (e) => { finger = e.pointerType === 'touch'; hideTip(); }, true);
addEventListener('scroll', hideTip, { passive: true });

/**
 * Explain what the pointer is on: `read` gets the event and returns markup, or nothing. A drawing inside `root` may
 * explain itself; its words then stay.
 * A finger leaves as soon as it lifts, so what it touched stays explained until the next touch or until the page scrolls.
 */
export const explain = (root, read, leave = () => {}) => {
  const on = (e) => { const html = read(e); if (html) { e.told = true; showTip(e, html); } else if (!e.told) hideTip(); };
  root.addEventListener('pointermove', on);
  root.addEventListener('pointerdown', on);
  root.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch') { leave(); hideTip(); } });
};

/** The tool that is drawn under the pointer. */
export const toolAt = (e) => e.target.closest('[data-tool]')?.dataset.tool;

/** A click on a drawing opens the tool that `find` returns. With a finger, the first touch explains it and the second one opens it. */
export const opens = (root, find) => {
  let last = null;
  root.addEventListener('click', (e) => {
    const slug = find(e);
    if (slug && (!finger || slug === last)) location.hash = `tool-${slug}`;
    last = slug;
  });
};

/** Explain the elements inside `root` that match `selector`, also when they get the keyboard focus. */
export const tips = (root, selector, html) => {
  const read = (e) => { const el = e.target.closest?.(selector); return el && root.contains(el) ? html(el) : null; };
  explain(root, read);
  root.addEventListener('focusin', (e) => { const words = read(e); if (words) showTip(e, words); });
  root.addEventListener('focusout', hideTip);
};

// ================================================================== The list of sections

// Every long page has a bar below the head that stays in sight. It names the page on the left and then its sections,
// jumps to them and marks the one in view.

/** The bar. `left` is the name of the page or, with another `cls` than "titled", what a small screen can do without. */
export const contents = (left, cls = 'titled') => `<div class="jump ${cls}"><div class="now">${left}</div><nav id="jump" aria-label="On this page"></nav></div>`;

/** Bring the bar to life. `went` hears the name of the section that someone jumps to. */
export const jumps = (root, went = null) => {
  const bar = $('#jump', root);
  let seen = null;
  const mark = (id) => $$('button', bar).forEach((b) => {
    const here = b.dataset.to === id;
    b.classList.toggle('here', here);
    if (here && bar.scrollWidth > bar.clientWidth) bar.scrollTo({ left: b.offsetLeft - bar.offsetLeft - 40 });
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
