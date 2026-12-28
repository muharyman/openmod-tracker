// SPDX-FileCopyrightText: openmod-tracker contributors
//
// SPDX-License-Identifier: MIT

// Everything that is drawn on more than one page: charts, the city, the map, and the lists of people.
// Each function returns markup; `watch` adds the tooltips to all charts at once.

import { $, $$, addMonths, esc, explain, many, monthShort, num, percent, round, sum, textWidth } from './ui.js';
import { MEASURES, TOOLS } from './data.js';

/** The four kinds of work, in fixed order and colour. Comments and reviews count as one kind. */
export const KINDS = [
  { key: 'commits', name: 'Commits', colour: 'var(--m-1)' },
  { key: 'pulls', name: 'Pull requests', colour: 'var(--m-2)' },
  { key: 'issues', name: 'Issues', colour: 'var(--m-4)' },
  { key: 'talk', name: 'Comments and reviews', colour: 'var(--m-5)' },
];

export const legend = (items) => `<ul class="legend">${items.map(({ name, colour }) => `<li><i style="background:${colour}"></i>${name}</li>`).join('')}</ul>`;

/** A choice between a few views. Each button carries `data-<what>`. */
export const choice = (what, label, items, now) => `<div class="seg" role="group" aria-label="${label}">${Object.entries(items).map(([k, name]) => `<button type="button" data-${what}="${k}" aria-pressed="${k === now}">${name}</button>`).join('')}</div>`;
export const press = (root, what, now) => root.querySelectorAll(`[data-${what}]`).forEach((b) => b.setAttribute('aria-pressed', b.dataset[what] === now));

/** A filled wave through the values, each in the middle of its share of the width. It fills the width it gets. */
export const area = (values, { width = 600, height = 180, top = Math.max(1, ...values) } = {}) => {
  const p = values.map((v, i) => [((i + .5) / values.length) * width, height - 2 - (v / top) * (height - 10)]);
  const d = p.reduce((path, [x, y], i) => { if (!i) return `M-9 ${round(y)}H${round(x)}`; const [a, b] = p[i - 1], m = round((a + x) / 2); return `${path}C${m} ${round(b)} ${m} ${round(y)} ${round(x)} ${round(y)}`; }, '');
  return `<svg class="area" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-hidden="true"><path d="${d}H${width + 9}V${height}H-9Z"/></svg>`;
};

/** The 26 windows of a tower in one row: two weeks each, lit when people worked on the tool. */
export const lights = (t) => {
  let on = '', off = '';
  t.lights.forEach((v, i) => { const d = `M${i * 7} 0h5v12h-5z`; if (v) on += d; else off += d; });
  return `<svg class="lights" viewBox="0 0 180 12" width="180" height="12" aria-hidden="true"><path class="off" d="${off}"/><path class="on" d="${on}"/></svg>`;
};

// ------------------------------------------------------------------ Bars over time

let made = 0;
const drawn = new Map();
/** Drop the data behind the tooltips when a page goes away. */
export const forget = () => drawn.clear();

/**
 * Bars for a series of values, such as one per month.
 *
 * `label(i)` and `text(v)` write the tooltip. `marks` lists the bars that get a label below, as [index, name].
 * `part` marks the last bar as not yet complete. `top` sets a scale that several charts share.
 */
export const bars = (values, { label, text, says, marks = [], tall = 120, top = Math.max(1, ...values), part = false, colour = 'var(--m-1)' }) => {
  const id = `chart-${made += 1}`, n = values.length, gap = n > 90 ? .1 : n > 40 ? .16 : .2;
  drawn.set(id, { values, label, text });
  const bar = (v, i) => (v ? `M${round(i + gap / 2, 2)} 100V${round(100 - Math.max(1.4, (v / top) * 98), 2)}h${round(1 - gap, 2)}V100z` : '');
  const all = values.map(bar), last = part ? all.pop() : '';
  return `<div class="bars" id="${id}" role="img" aria-label="${esc(says)}" style="--c:${colour}"><svg viewBox="0 0 ${n} 100" preserveAspectRatio="none" style="height:${tall}px" aria-hidden="true"><rect class="hover" width="1" height="100" hidden/><path class="fill" d="${all.join('')}"/><path class="fill part" d="${last}"/></svg>${marks.length ? `<div class="when" aria-hidden="true">${marks.map(([i, name]) => `<span style="left:${round(((i + .5) / n) * 100)}%" class="${i < n * .08 ? 'start' : i > n * .95 - 1 ? 'end' : ''}">${name}</span>`).join('')}</div>` : ''}</div>`;
};
/** Labels below monthly bars: months for one year, years for more. */
export const monthMarks = (start, n) => {
  const all = Array.from({ length: n }, (_, i) => [i, addMonths(start, i)]);
  if (n <= 14) return all.filter(([i]) => (n - 1 - i) % 3 === 0).map(([i, m]) => [i, monthShort(m)]);
  const years = all.filter(([, m]) => m.endsWith('-01')), step = Math.ceil(years.length / 6);
  return years.filter((_, j) => (years.length - 1 - j) % step === 0).map(([i, m]) => [i, m.slice(0, 4)]);
};

const readBars = (e) => {
  const box = e.target.closest('.bars'), chart = box && drawn.get(box.id);
  if (!chart) return null;
  const b = box.firstElementChild.getBoundingClientRect(), n = chart.values.length, i = Math.max(0, Math.min(n - 1, Math.floor(((e.clientX - b.x) / b.width) * n))), hover = box.querySelector('.hover');
  hover.removeAttribute('hidden');
  hover.setAttribute('x', i);
  return `<b>${chart.label(i)}</b><br>${chart.text(chart.values[i])}`;
};

// ------------------------------------------------------------------ Horizontal bars

/**
 * One bar per row. A row is { name, value } or, for a bar in parts, { name, values }.
 * `kinds` gives the name and colour of each part, `text(row)` the label at the end.
 */
export const rows = (items, { text = (r) => num(r.value), kinds = null, top = null, cls = '' } = {}) => {
  const total = (r) => (r.values ? sum(r.values) : r.value), most = top ?? Math.max(1, ...items.map(total));
  const tip = (r) => (kinds ? `${r.name}\n${kinds.map((k, i) => `${k.name}: ${num(r.values[i])}`).join('\n')}` : r.tip ?? '');
  return `<ol class="hbars ${cls}">${items.map((r) => `<li ${tip(r) ? `data-tip="${esc(tip(r))}"` : ''}><span>${r.href ? `<a href="${r.href}">${esc(r.name)}</a>` : esc(r.name)}</span><span class="run">${(r.values ?? [r.value]).map((v, i) => (v ? `<i style="width:${round((v / most) * 100, 2)}%${kinds ? `;background:${kinds[i].colour}` : ''}"></i>` : '')).join('')}</span><b>${text(r)}</b></li>`).join('')}</ol>`;
};

/** Two spreads side by side as shares: this tool next to all tools. */
export const spread = (mine, all, names) => {
  const share = (s) => s.bins.map((v) => v / s.n), a = share(mine), b = share(all), top = Math.max(...a, ...b);
  return `<div class="spread">${names.map((name, i) => `<div data-tip="${esc(`${name}\nThis tool: ${percent(a[i])}\nAll tools: ${percent(b[i])}`)}"><span class="pair"><i class="mine" style="height:${round((a[i] / top) * 100)}%"></i><i class="all" style="height:${round((b[i] / top) * 100)}%"></i></span><small>${name}</small></div>`).join('')}</div>`;
};

// ------------------------------------------------------------------ All tools on one line

const lines = Object.fromEntries(Object.entries(MEASURES).map(([key, m]) => {
  const all = TOOLS.map((t) => ({ t, v: m.value(t) })).filter((p) => p.v != null).sort((a, b) => a.v - b.v), most = all.at(-1), f = m.log ? Math.log1p : (v) => v;
  return [key, all.map((p) => ({ ...p, at: (f(p.v) / (f(most.v) || 1)) * 100 }))];
}));

/**
 * One thin tick per tool on one measure, from the least to the most. `mine` lists the tools to point out,
 * each with a colour and, if `named`, with its value on top. `ends` writes the least and the most below the line.
 */
export const strip = (key, mine, { named = false, ends = true } = {}) => {
  const m = MEASURES[key], all = lines[key], most = all.at(-1), marks = mine.map(({ t, colour }) => ({ t, colour, p: all.find((p) => p.t === t) })).filter(({ p }) => p);
  if (!all.length) return '';
  return `<div class="strip" data-strip="${key}"><svg viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true"><path vector-effect="non-scaling-stroke" d="${all.map((p) => `M${round(p.at, 2)} 0V10`).join('')}"/></svg>${marks.map(({ colour, p }) => `<b style="left:${round(p.at, 2)}%;--c:${colour}" class="${p.at < 14 ? 'start' : p.at > 82 ? 'end' : ''}">${named ? `<span>${m.text(p.v)}</span>` : ''}</b>`).join('')}${ends ? `<p><span>${m.name}: ${m.text(all[0].v)}</span><span>${marks.some(({ p }) => p === most) && named ? 'the most of all' : `${esc(most.t.name)}: ${m.text(most.v)}`}</span></p>` : ''}</div>`;
};
const readStrip = (e) => {
  const box = e.target.closest('.strip');
  if (!box) return null;
  const { key = box.dataset.strip } = {}, b = box.firstElementChild.getBoundingClientRect(), at = ((e.clientX - b.x) / b.width) * 100;
  if (e.clientY > b.bottom + 4) return null;
  const near = lines[key].reduce((m, p) => (Math.abs(p.at - at) < Math.abs(m.at - at) ? p : m));
  return `<b>${esc(near.t.name)}</b><br>${MEASURES[key].text(near.v)}`;
};

// ------------------------------------------------------------------ Tooltips

/** Elements with `data-tip` show its lines, the first one in bold. */
const readLines = (e) => {
  const el = e.target.closest('[data-tip]');
  if (!el) return null;
  const [head, ...more] = el.dataset.tip.split('\n');
  return `<b>${esc(head)}</b>${more.map((line) => `<br>${esc(line)}`).join('')}`;
};

/**
 * One tooltip for every chart inside `root`. Extra readers get the event and return markup, or nothing.
 * They hear about every move, also when the pointer leaves, so that they can take away what they marked.
 */
export const watch = (root, ...extra) => {
  const clear = () => root.querySelectorAll('.bars .hover:not([hidden])').forEach((r) => r.setAttribute('hidden', ''));
  const read = (e) => { clear(); return [readBars, readStrip, readLines, ...extra].map((reader) => reader(e)).find(Boolean); };
  explain(root, read, () => read({ target: root }));
};

// ================================================================== The city

// Draws the city. Every tool is a tower: its height shows the stars, its colour the language,
// and each of its 26 windows is two weeks of the past year, lit when people worked on the tool.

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

// ================================================================== The map

// A world map with a tower on every country. It uses the Equal Earth projection, which keeps the true size of
// each continent and which the United Nations endorsed in 2026. It shows no borders, only land.

const [A1, A2, A3, A4] = [1.340264, -.081106, .000893, .003796];
const WEST = 11.6; // Turn the globe a little, so that the edge of the map runs through the Bering Strait.

/** Longitude and latitude to a point on a map that is 1000 wide. (Šavrič, Patterson and Jenny, 2018) */
const project = (lon, lat) => {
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

// ================================================================== The people

// The people around one tool or around all of them: their sector, their country and their employer.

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
