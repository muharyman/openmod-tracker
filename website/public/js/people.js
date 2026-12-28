// SPDX-FileCopyrightText: openmod-tracker contributors
//
// SPDX-License-Identifier: MIT

// The people around one tool or around all of them: their sector, their country and their employer.

import { many, num } from './ui.js';
import { rows } from './charts.js';

export const TYPES = { academic: 'Universities', industry: 'Industry', professional: 'Consultants and other firms', utility: 'Utilities and grid operators', research: 'Research institutes', government: 'Government', financial: 'Finance' };

/** "1,045 of them say where they live, and 733 where they work." */
export const disclosed = (u) => {
  const says = (n, what) => `${n === 1 ? 'one' : n ? num(n) : 'none'} of them say${n === 1 ? 's' : ''} ${what}`, text = `${says(u.located, 'where they live')}, and ${says(u.employed, 'where they work')}.`;
  return text[0].toUpperCase() + text.slice(1);
};

const MOST = 10;

/** Three lists: sector, country, employer. `note` is a sentence under the first. */
export const lists = (u, { countries }, note = '') => {
  const kinds = Object.keys(TYPES).filter((k) => u.types[k]).sort((a, b) => u.types[b] - u.types[a]), places = Object.entries(u.countries).sort((a, b) => b[1] - a[1]);
  const list = (items) => rows(items.map(([name, value]) => ({ name, value })));
  return `<div class="three-up"><div><h3>Sector</h3>${list(kinds.map((k) => [TYPES[k], u.types[k]]))}${u.types.unknown ? `<p class="note">${kinds.length ? `Unknown for ${num(u.types.unknown)} more.` : 'Unknown.'} ${note}</p>` : ''}</div>
  <div>${places.length ? `<h3>Country</h3>${list(places.slice(0, MOST).map(([code, n]) => [countries[code]?.[0] ?? code, n]))}${places.length > MOST ? `<p class="note">and ${many(places.length - MOST, 'more country', 'more countries')}</p>` : ''}` : ''}</div>
  <div>${u.organisations.length ? `<h3>Employer</h3>${list(u.organisations.slice(0, MOST))}` : ''}</div></div>`;
};
