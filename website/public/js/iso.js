// SPDX-FileCopyrightText: openmod-tracker contributors
//
// SPDX-License-Identifier: MIT

// Draws the city. Every tool is a tower: its height shows the stars, its colour the language,
// and each of its 26 windows is two weeks of the past year, lit when people worked on the tool.

import { esc, round, textWidth } from './ui.js';

const f = (v) => round(v, 1);

/** A block that stands on the point (x, y), `w` wide to each side and `h` high. */
export const box = (x, y, w, h) => {
  const q = w / 2, top = y - h;
  return `<path class="l" d="M${f(x - w)} ${f(y)}V${f(top)}L${f(x)} ${f(top + q)}V${f(y + q)}Z"/><path class="s" d="M${f(x + w)} ${f(y)}V${f(top)}L${f(x)} ${f(top + q)}V${f(y + q)}Z"/><path class="r" d="M${f(x)} ${f(top - q)}L${f(x + w)} ${f(top)}L${f(x)} ${f(top + q)}L${f(x - w)} ${f(top)}Z"/>`;
};

/** Where window `i` is: the lower left corner of its floor, its width and the height of the floor. */
export const pane = (i, x, y, w, h) => {
  const floor = (h - w * .22) / 13, along = w * (.17 + (i % 2) * .4);
  return { x: x - w + along, y: y - w * .1 - Math.floor(i / 2) * floor + along / 2, wide: w * .27, floor };
};

/** 26 windows on the sunlit side, two per floor, the oldest at the bottom. */
export const windows = (t, x, y, w, h) => {
  let on = '', off = '';
  t.lights.forEach((v, i) => {
    const p = pane(i, x, y, w, h);
    const d = `M${f(p.x)} ${f(p.y - p.floor * .2)}v${f(-p.floor * .58)}l${f(p.wide)} ${f(p.wide / 2)}v${f(p.floor * .58)}Z`;
    if (v) on += d; else off += d;
  });
  return `<path class="off" d="${off}"/><path class="on" d="${on}"/>`;
};

/** A crane on the roof: people did at least twice as much work as the year before. */
export const crane = (x, y, s) => `<g class="crane" transform="translate(${f(x)} ${f(y)}) scale(${s})"><path d="M0 0V-44M0-44L-15-51.5M0-44L42-23M0-58L-15-51.5M0-58L30-29M0-44V-58"/><path d="M34-27V-13"/><path d="M30-13l4-2 4 2-4 2z" fill="currentColor"/></g>`;

export const height = (t) => 5 + Math.sqrt(t.stars);

/** A ruler for the heights, in stars. It stands at (x, y) and has the same scale `k` as the towers. */
const ruler = (x, y, k, steps) => {
  if (!steps.length) return '';
  const up = (stars) => f(y - height({ stars }) * k);
  return `<g class="ruler"><path d="M${f(x)} ${f(y)}V${up(steps.at(-1))}M${f(x)} ${f(y)}h8${steps.map((s) => `M${f(x)} ${up(s)}h8`).join('')}"/>${steps.map((s, i) => `<text x="${f(x + 14)}" y="${up(s)}" dy=".35em">${s.toLocaleString('en-GB')}${i === steps.length - 1 ? ' stars' : ''}</text>`).join('')}</g>`;
};

/** One tower. `k` scales its height, `lights` decides from which height on windows are drawn. */
export const tower = (t, x, y, w, k, { shadow = true, minimum = w * 2.1 } = {}) => {
  const h = height(t) * k;
  return (shadow ? `<path class="sh" d="M${f(x)} ${f(y + w / 2)}L${f(x + w)} ${f(y)}l${f(w * .55)} ${f(w * .275)}L${f(x + w * .55)} ${f(y + w * .775)}Z"/>` : '')
    + box(x, y, w, h) + (h > minimum ? windows(t, x, y, w, h) : '') + (t.growing ? crane(x, y - h, w / 30) : '');
};

const SIDE = 15;
/** Streets run between blocks of five by five. */
const lot = (i) => i + Math.floor(i / 5) * .8;

/** Give every tool a plot, the tallest at the back so that it hides nobody. */
const plots = Array.from({ length: SIDE * SIDE }, (_, n) => [Math.floor(n / SIDE), n % SIDE])
  .sort((a, b) => (a[0] + a[1]) - (b[0] + b[1]) || Math.abs(a[0] - a[1]) - Math.abs(b[0] - b[1]));

/** The whole city. Returns its markup, its view box and the place of every tower. */
export const city = (tools, { w = 40, k = 6.6 } = {}) => {
  const at = tools.map((t, n) => { const [i, j] = plots[n]; return { t, x: (lot(j) - lot(i)) * w, y: (lot(i) + lot(j)) * w / 2 }; }).sort((a, b) => a.y - b.y);
  const end = lot(SIDE - 1), middle = end * w / 2, half = (end + 1.7) * w;
  const top = Math.min(...at.map(({ t, y }) => y - height(t) * k)) - 60, bottom = middle + half / 2 + 14;
  const plate = `<path class="kerb" d="M${-half} ${middle}L0 ${middle + half / 2}L${half} ${middle}v14L0 ${middle + half / 2 + 14}L${-half} ${middle + 14}Z"/><path class="ground" d="M0 ${middle - half / 2}L${half} ${middle}L0 ${middle + half / 2}L${-half} ${middle}Z"/>`;
  let roads = '';
  for (const i of [4.9, 10.7]) { const a = -.85, b = end + .85; roads += `M${(a - i) * w} ${(a + i) * w / 2}L${(b - i) * w} ${(b + i) * w / 2}M${(i - a) * w} ${(a + i) * w / 2}L${(i - b) * w} ${(b + i) * w / 2}`; }
  return {
    viewBox: [-half, top, half * 2, bottom - top],
    ground: `${plate}<path class="road" d="${roads}"/>${ruler(-half + 8, top + 60 + height(tools[0]) * k, k, [100, 500, 1000, 2000].filter((s) => s < tools[0].stars))}`,
    at: at.map((place) => ({ ...place, markup: tower(place.t, place.x, place.y, w * .76, k, { minimum: 62 }) })),
    top: ({ t, x, y }) => ({ x, y: y - height(t) * k }),
  };
};

/**
 * A street: towers side by side, the tallest first, with the first names on flags.
 * Returns the markup; the ground lies at y = 0 and the first tower stands at x = `w`.
 */
export const street = (tools, { w = 11, step = 28, k = 2.7, names = 4 } = {}) => {
  const at = tools.map((t, i) => ({ t, x: w + 6 + i * step, top: -height(t) * k }));
  const length = at.at(-1).x + w + 6;
  let last = -Infinity;
  const flags = at.slice(0, names).map(({ t, x, top }) => {
    const y = Math.max(top - (t.growing ? 32 : 18), last + 24);
    if (y > top - 8) return ''; // The next flag would hang below the roof.
    last = y;
    return `<g class="flag"><path d="M${f(x)} ${f(top - w / 2)}V${f(y)}"/><rect x="${f(x - .5)}" y="${f(y - 10)}" width="${f(textWidth(t.name, 11.5) + 13)}" height="20"/><text x="${f(x + 6)}" y="${f(y + 4)}">${esc(t.name)}</text></g>`;
  });
  return {
    length,
    top: Math.min(...at.map((p) => p.top)) - 30,
    markup: `<path class="kerb" d="M0 ${f(w * .5)}H${f(length)}l${w} ${f(w * .5)}H${w}z"/>${at.map(({ t, x }) => `<g class="tower ${t.family}" data-tool="${t.slug}">${tower(t, x, 0, w, k, { shadow: false, minimum: 46 })}</g>`).join('')}${flags.reverse().join('')}`,
  };
};
