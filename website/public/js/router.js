// SPDX-FileCopyrightText: openmod-tracker contributors
//
// SPDX-License-Identifier: MIT

// Shows the page that belongs to the address, and runs the header that all pages share.

import { $, $$, calm, hideTip } from './ui.js';
import { TOOLS } from './data.js';
import { forget } from './charts.js';
import { footer } from './footer.js';
import { combobox } from './search.js';
import * as basket from './basket.js';
import * as compare from './compare.js';
import * as ecosystem from './ecosystem.js';
import * as home from './home.js';
import * as method from './method.js';
import * as tool from './tool.js';
import * as tools from './tools.js';

const PAGES = { __proto__: null, home, tools, tool, compare, ecosystem, method };
const main = $('#main');
let places = {}; // How far each entry of the browser history was scrolled, for the way back.
let entry = null; // The number of the entry that is open. A link makes a new entry, which has no number yet.
let leave = null;
let shown = null;

/** "#tool-pypsa" gives the page `tool` with the argument `pypsa`. */
const read = () => {
  const [, page, rest = ''] = location.hash.match(/^#([a-z]+)-?(.*)$/) ?? [, 'home'];
  return PAGES[page] ? { page, rest } : { page: 'home', rest: '' };
};

/** Number the entry in the browser history and maybe change its address. This can fail: Safari allows 100 changes in half a minute. */
const write = (hash) => { try { history.replaceState({ entry }, '', hash); return true; } catch { return false; } };

/** A page changes its own address, for example when a filter changes. */
const replace = (hash) => { if (location.hash !== hash && write(hash)) shown = location.hash; };

const show = () => {
  const { page, rest } = read();
  if (shown === location.hash) return;
  if (shown != null) places[entry] = scrollY;
  const first = shown == null;
  shown = location.hash;
  const place = places[history.state?.entry] ?? 0;
  entry = history.state?.entry ?? Date.now();
  write();
  leave?.();
  hideTip();
  forget();
  document.body.dataset.page = page;
  $$('header.site nav a').forEach((a) => { const here = a.hash === `#${page}` || (page === 'tool' && a.hash === '#tools'); if (here) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  leave = PAGES[page].show(main, rest, replace);
  document.title = [PAGES[page].title?.(rest), 'openmod-tracker'].filter(Boolean).join(', ');
  scrollTo(0, place);
  if (place) PAGES[page].ready?.then(() => scrollTo(0, place)); // The page was shorter until its data came.
  if (!first) main.focus({ preventScroll: true });
};

const search = () => {
  const input = combobox('find', (slug) => { input.blur(); location.hash = `tool-${slug}`; });
  addEventListener('keydown', (e) => { if (e.key === '/' && !/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)) { e.preventDefault(); input.focus(); } });
};

/** The button in the header that turns the page dark and back. */
const theme = () => {
  const root = document.documentElement, button = $('#mode'), dark = () => root.dataset.mode === 'dark';
  const draw = () => button.setAttribute('aria-pressed', dark());
  button.addEventListener('click', () => {
    if (dark()) delete root.dataset.mode; else root.dataset.mode = 'dark';
    try { if (dark()) localStorage.setItem('mode', 'dark'); else localStorage.removeItem('mode'); } catch { /* The choice lasts until the page closes. */ }
    draw();
  });
  draw();
};

export const start = () => {
  // Links to the previous version of the site named the repository: ?tool=https://github.com/pypsa/pypsa
  const old = new URLSearchParams(location.search).get('tool')?.toLowerCase();
  const match = old && TOOLS.find((t) => t.url.toLowerCase() === old || t.repo?.toLowerCase() === old);
  if (match) history.replaceState(null, '', `${location.pathname}#tool-${match.slug}`);
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  try { places = JSON.parse(sessionStorage.getItem('places')) ?? {}; } catch { /* Then every page starts at the top. */ }
  addEventListener('pagehide', () => { places[entry] = scrollY; try { sessionStorage.setItem('places', JSON.stringify(places)); } catch { /* As above. */ } });
  addEventListener('hashchange', show);
  $('.skip').addEventListener('click', (e) => { e.preventDefault(); main.focus(); }); // The address is the name of the page, so it stays.
  addEventListener('keydown', (e) => { if (e.key === 'Escape') hideTip(); });
  $('footer.site').innerHTML = footer;
  theme();
  search();
  basket.start();
  show();
  document.documentElement.classList.toggle('calm', calm.matches);
};
