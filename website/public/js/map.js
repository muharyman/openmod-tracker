// SPDX-FileCopyrightText: openmod-tracker contributors
//
// SPDX-License-Identifier: MIT

// A world map with a tower on every country. It uses the Equal Earth projection, which keeps the true size of
// each continent and which the United Nations endorsed in 2026. It shows no borders, only land.

import { $, $$, esc, many, round, textWidth } from './ui.js';
import { box } from './iso.js';

const [A1, A2, A3, A4] = [1.340264, -.081106, .000893, .003796];
const WEST = 11.6; // Turn the globe a little, so that the edge of the map runs through the Bering Strait.

/** Longitude and latitude to a point on a map that is 1000 wide. (Šavrič, Patterson and Jenny, 2018) */
export const project = (lon, lat) => {
  const l = ((((lon - WEST + 540 - 1e-6) % 360) - 180) * Math.PI) / 180;
  const t = Math.asin((Math.sqrt(3) / 2) * Math.sin((lat * Math.PI) / 180)), t2 = t * t, t6 = t2 ** 3;
  const x = (2 * Math.sqrt(3) * l * Math.cos(t)) / (3 * (9 * A4 * t6 * t2 + 7 * A3 * t6 + 3 * A2 * t2 + A1));
  const y = t * (A4 * t6 * t2 + A3 * t6 + A2 * t2 + A1);
  return [500 + x * 184.6, 250 - y * 184.6];
};

const outline = (land) => land.map((ring) => {
  let d = '';
  for (let i = 0; i < ring.length; i += 2) { const [x, y] = project(ring[i], ring[i + 1]); d += `${i ? 'L' : 'M'}${round(x)} ${round(y)}`; }
  return `${d}Z`;
}).join('');

export const RATIO = 956 / 440; // How much wider the map is than high, about.

/**
 * Draw the map. `people` maps country codes to numbers. `high` is the height of the tallest tower,
 * `names` the number of countries that may get a label, and `across` how many pixels the map is wide on
 * the screen, so that the labels are always small text. On a phone they come without their numbers.
 *
 * `near(event)` points out the tower next to the pointer and returns what it stands for. An event outside
 * of the map, or too far from every tower, takes the mark away.
 */
export const worldMap = ({ land, countries }, people, { high = 130, names = 9, across = 1000 } = {}) => {
  const phone = across < 560, wide = phone ? 6 : 3.5, size = round((11.5 * 956) / across);
  const rows = Object.entries(people).filter(([code]) => countries[code]).map(([code, n]) => { const [name, lon, lat] = countries[code], [x, y] = project(lon, lat); return { code, name, n, x, y }; });
  const top = Math.max(...rows.map((r) => r.n), 1), h = (r) => 1.5 + (r.n / top) * high;
  const taken = [];
  /** A name stands next to its tower, where it covers no other name and no other tower. */
  const label = (r) => {
    const n = phone ? '' : ` ${r.n.toLocaleString('en-GB')}`, w = textWidth(r.name + n, size) + 4;
    const roof = r.y - h(r) + size * .35, spots = [roof, roof - size * .7, ...Array.from({ length: Math.floor(h(r) / 3) }, (_, i) => roof + 3 * (i + 1))].flatMap((y) => [[r.x + wide + 5, y, 'start'], [r.x - wide - 5, y, 'end']]);
    const spot = spots.find(([x, y, a]) => { const left = a === 'start' ? x : x - w; return left > 26 && left + w < 974 && !taken.some((b) => left < b.x + b.w && left + w > b.x && Math.abs(y - b.y) < size * 1.15) && !rows.some((o) => o !== r && o.x > left - 4 && o.x < left + w + 4 && y > o.y - h(o) - 4 && y - size < o.y + 2); });
    if (!spot) return '';
    taken.push({ x: spot[2] === 'start' ? spot[0] : spot[0] - w, y: spot[1], w });
    return `<text data-country="${r.code}" x="${round(spot[0])}" y="${round(spot[1])}" text-anchor="${spot[2]}">${esc(r.name)}<tspan>${n}</tspan></text>`;
  };
  const lift = Math.min(8, ...rows.map((r) => r.y - h(r) - size)); // Room above the map for the highest towers.
  const labels = [...rows].sort((a, b) => b.n - a.n).slice(0, phone ? 5 : names).map(label).join('');
  let shown = null, drawn = null; // The country that the map points out, and the drawing it is in.
  return {
    rows,
    markup: `<svg class="world" viewBox="22 ${round(lift)} 956 ${round(448 - lift)}" style="--size:${size}px" role="img" aria-label="People per country. ${esc([...rows].sort((a, b) => b.n - a.n).slice(0, 8).map((r) => `${r.name} ${r.n}`).join(', '))}."><path class="land" d="${outline(land)}"/><ellipse class="ring" rx="${wide * 2.6}" ry="${wide * 1.3}" hidden/>${[...rows].sort((a, b) => a.y - b.y).map((r) => `<g class="tower py here" data-country="${r.code}">${box(r.x, r.y, wide, h(r))}</g>`).join('')}${labels}</svg>`,
    near: (event) => {
      const svg = event.target.closest('.world');
      let best = null, least = 24;
      if (svg) {
        const { x, y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
        for (const r of rows) { const d = Math.hypot(r.x - x, Math.max(0, r.y - h(r) - y, y - r.y)); if (d < least) { least = d; best = r; } }
      }
      if (best !== shown) {
        const world = svg ?? drawn, ring = $('.ring', world);
        drawn = world; shown = best;
        world.classList.toggle('points', !!best);
        $$('[data-country]', world).forEach((el) => el.classList.toggle('near', el.dataset.country === best?.code));
        ring.toggleAttribute('hidden', !best);
        if (best) { ring.setAttribute('cx', best.x); ring.setAttribute('cy', best.y); }
      }
      return best && `<b>${esc(best.name)}</b><br>${many(best.n, 'person', 'people')}`;
    },
  };
};
