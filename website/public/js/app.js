// SPDX-FileCopyrightText: openmod-tracker contributors
//
// SPDX-License-Identifier: MIT

// Shows the page that belongs to the address, and runs the header that all pages share.

import { $, $$, calm, hideTip, theme } from './ui.js';
import { TOOLS } from './data.js';
import { forget } from './charts.js';
import { combobox, startTray } from './pick.js';
import { bar } from './review.js';
import * as charts from './home-charts.js';
import * as plot from './home-plot.js';
import * as table from './home-table.js';
import * as overview from './home-overview.js';
import * as corner from './corner.js';
import * as features from './features.js';
import * as tool from './tool.js';
import * as compare from './compare.js';
import * as ecosystem from './ecosystem.js';
import * as method from './method.js';

const home = { a: charts, b: plot, c: table, d: overview }[document.documentElement.dataset.design]; // For the review only.
const PAGES = { __proto__: null, home, corner, features, tool, compare, ecosystem, method };
const main = $('#main');
let places = {}; // How far each entry of the browser history was scrolled, for the way back.
let entry = null; // The number of the entry that is open. A link makes a new entry, which has no number yet.
let leave = null;
let shown = null;

/** "#tool-pypsa" gives the page `tool` with the argument `pypsa`. The home page has a second name, "#tools", which goes to its table. */
const read = () => {
  const [, page, rest = ''] = location.hash.match(/^#([a-z]+)-?(.*)$/) ?? [, 'home', ''];
  return PAGES[page] && page !== 'home' ? { page, rest } : { page: 'home', rest: page === 'tools' ? rest || 'all' : '' };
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
  $('header.site').classList.remove('open');
  document.body.dataset.page = page;
  $$('header.site nav a').forEach((a) => { const here = a.hash === `#${page}` || (['home', 'tool'].includes(page) && a.hash === '#tools'); if (here) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  leave = PAGES[page].show(main, rest, replace);
  document.title = [PAGES[page].title?.(rest), 'openmod-tracker'].filter(Boolean).join(', ');
  if (!rest || page === 'tool' || page === 'compare') scrollTo({ top: place, behavior: 'instant' });
  if (place) PAGES[page].ready?.then(() => scrollTo(0, place)); // The page was shorter until its data came.
  if (!first) main.focus({ preventScroll: true });
  bar(page, rest); // For the review only.
};

const search = () => {
  const input = combobox('find', (slug) => { input.blur(); location.hash = `tool-${slug}`; });
  addEventListener('keydown', (e) => { if (e.key === '/' && !/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)) { e.preventDefault(); input.focus(); } });
};

/** On a small screen the pages stand in a menu. */
const menu = () => {
  const head = $('header.site'), button = $('#menu'), draw = () => button.setAttribute('aria-expanded', head.classList.contains('open'));
  button.addEventListener('click', () => { head.classList.toggle('open'); draw(); });
  document.addEventListener('click', (e) => { if (!head.contains(e.target) || e.target.closest('nav a')) { head.classList.remove('open'); draw(); } });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && head.classList.contains('open')) { head.classList.remove('open'); draw(); button.focus(); } });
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
  $('footer.site').hidden = false;
  theme();
  menu();
  search();
  startTray();
  show();
  document.documentElement.classList.toggle('calm', calm.matches);
};
