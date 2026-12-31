// SPDX-FileCopyrightText: openmod-tracker contributors
//
// SPDX-License-Identifier: MIT

// Charts with two labelled axes: columns for one number, columns over time, and points for two numbers.
// They are drawn at the size of the box they get, so their words always have the size of the other small text.

import { $, esc, explain, num, opens, round, textWidth } from './ui.js';

const f = (v) => round(v, 1);
const SMALL = 11.5; // The size of all words on a chart, in pixels.
/** How wide a number is. All digits are equally wide, so that numbers line up. */
const figures = (words, size = SMALL) => textWidth(String(words).replace(/\d/g, '0'), size, 600);

/** Numbers on an axis: 500, 2K, 1.2M. */
export const short = (v) => (v >= 999500 ? `${round(v / 1e6)}M` : v >= 9999.5 ? `${Math.round(v / 1e3)}K` : v >= 999.5 ? `${round(v / 1e3)}K` : num(v));

/** Round numbers from 0 to about `top`. */
export const steps = (top, n = 5) => {
  const raw = top / n, power = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].find((s) => s * power >= raw * .999) * power;
  return Array.from({ length: Math.floor(top / step + 1e-9) + 1 }, (_, i) => i * step);
};

/**
 * A number and its bar share a table cell. The number stands at the left end of the bar, or behind the bar if it would
 * cover its end and the rest of the cell has room for it. Without that room the bar ends without its line, so that the
 * number stays readable. `p` is the length of the bar in percent, `room` the width of the cell in pixels.
 */
export const barred = (p, words, room, { size = 13, to = p } = {}) => {
  const end = (p / 100) * room, wide = figures(words, size) + 10;
  if (p <= .5 || end >= wide) return '';
  return (to / 100) * room + wide <= room + 1 ? 'low' : end > 5 ? 'close' : '';
};
/** The same for a finished table whose columns get their width from the stylesheet. */
export const settle = (table) => {
  const cells = [...table.querySelectorAll('td.n')], rooms = {};
  if (!cells.length) return;
  const size = parseFloat(getComputedStyle(cells[0]).fontSize), share = (td, name) => parseFloat(td.style.getPropertyValue(name)) || 0;
  for (const td of cells) rooms[td.cellIndex] ??= ((s) => td.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight))(getComputedStyle(td));
  for (const td of cells) { const way = barred(share(td, '--p'), td.textContent, rooms[td.cellIndex], { size, to: Math.max(share(td, '--p'), share(td, '--d')) }); for (const cls of ['low', 'close']) td.classList.toggle(cls, way === cls); }
};

const cut = (name, room, size = SMALL) => {
  if (textWidth(name, size) <= room) return name;
  let less = name;
  while (less.length > 4 && textWidth(`${less}…`, size) > room) less = less.slice(0, -1);
  return `${less.trimEnd()}…`;
};

/** A bar that stands on y = `low` and ends at `high`. */
const bar = (x, wide, low, high) => `M${f(x)} ${f(low)}V${f(Math.min(high, low - 1))}h${f(wide)}V${f(low)}Z`;
/** The vertical axis with its name on top, and a thin line at every number. */
const upright = (marks, y, left, right, tick, name) => `<g class="axis">${marks.map((v) => `<path class="${v ? 'grid' : 'base'}" d="M${f(left)} ${f(y(v))}H${f(right)}"/><text x="${f(left - 8)}" y="${f(y(v) + 4)}" text-anchor="end">${tick(v)}</text>`).join('')}${name ? `<text class="title" y="11">↑ ${esc(name)}</text>` : ''}</g>`;
/** All numbers of a chart in the same style: in full, or as 1.2K if they are large. */
const writer = (values) => (Math.max(...values) >= 9999.5 ? short : num);

// ------------------------------------------------------------------ One column for each tool

/**
 * Columns, one for each item. An item is { name, parts, value, tip, href, mine, after }: `parts` stack up from the axis,
 * each with its own `v`, `colour` and maybe `cls`, and `value` is what stands on top. The names stand below, flat if
 * they fit and else at an angle. The item with `mine` is pointed out, and `after` leaves a gap before a column that is far behind.
 *
 * `axis` names the vertical axis. `named: false` leaves the names out, for a chart with a column for every tool.
 * `reserve` keeps room for names of that width, so that charts side by side stand on the same line.
 */
export const columns = (host, items, { axis, top = null, text = null, tick = short, thick = 24, named = true, room = 104, reserve = 0, whole = false, says = axis } = {}) => {
  const W = host.clientWidth, H = host.clientHeight;
  if (!W || !H) return;
  if (!items.length) { host.innerHTML = '<p class="nothing">No tool in the list has this number.</p>'; return; }
  const total = (d) => d.parts.reduce((sum, p) => sum + p.v, 0), most = top ?? Math.max(...items.map(total), 1e-9);
  const marks = steps(most, H < 260 ? 3 : 5).filter((v) => !whole || v === Math.round(v)), left = Math.max(...marks.map((v) => figures(tick(v)))) + 10;
  const gaps = items.filter((d) => d.after).length, band = (W - left) / (items.length + gaps * .8), wide = Math.min(thick, band * (named ? .66 : .78));
  const names = items.map((d) => d.name), flat = named && names.every((n) => textWidth(n, SMALL) < band - 4), angle = .84; // In radians, 48 degrees.
  const longest = named ? Math.min(room, Math.max(reserve, ...names.map((n) => textWidth(n, SMALL)))) : 0;
  const foot = !named ? 8 : flat ? 24 : longest * Math.sin(angle) + 17, head = 36, base = H - foot, tall = base - head;
  const y = (v) => base - (v / most) * tall;
  const values = items.map((d) => d.value ?? total(d)), tight = values.some((v, i) => i && Math.abs(y(total(items[i])) - y(total(items[i - 1]))) < 12 && (figures(num(v)) + figures(num(values[i - 1]))) / 2 > band - 4);
  const write = text ?? (tight ? short : writer(values));
  let at = left, dots = '';
  const drawn = items.map((d, i) => {
    if (d.after) { dots = `<path class="skip-mark" d="M${f(at + band * .4 - 6)} ${f(base - 3)}h0M${f(at + band * .4)} ${f(base - 3)}h0M${f(at + band * .4 + 6)} ${f(base - 3)}h0"/>`; at += band * .8; }
    const from = at, x = from + band / 2, sum = total(d), parts = d.parts.filter((p) => p.v);
    at += band;
    let run = 0;
    const bars = parts.map((p, j) => { const a = y(run) - (j ? 1.5 : 0), b = y(run += p.v); return `<path class="fill ${p.cls ?? ''}" d="${bar(x - wide / 2, wide, a, b)}" fill="${p.colour}"/>`; }).join('');
    const words = !named ? '' : flat ? `<text class="name" x="${f(x)}" y="${f(base + 17)}" text-anchor="middle">${esc(d.name)}</text>` : `<text class="name" transform="translate(${f(x + 4)} ${f(base + 13)}) rotate(-48)" text-anchor="end">${esc(cut(d.name, Math.min(room, (x + 14) / Math.cos(angle))))}</text>`; // The first names do not leave the page.
    const tag = d.href ? 'a' : 'g';
    return `<${tag} class="column ${d.mine ? 'mine' : ''}" ${d.href ? `href="${d.href}"` : 'role="img"'} data-tip="${esc(d.tip)}" aria-label="${esc(d.tip.replaceAll('\n', ', '))}"><rect class="reach" x="${f(from)}" y="${head - 16}" width="${f(band)}" height="${f(H - head + 16)}"/>${bars}</${tag}>${named ? `<g class="words" aria-hidden="true">${words}<text class="value" x="${f(x)}" y="${f(y(sum) - 5)}" text-anchor="middle">${write(values[i])}</text></g>` : ''}`;
  }).join('');
  host.innerHTML = `<svg class="columns ${items.some((d) => d.mine) ? 'marks' : ''}" width="${W}" height="${H}" role="group" aria-label="${esc(says)}">${upright(marks, y, left, W, tick, axis)}${dots}${drawn}</svg>`;
};

// ------------------------------------------------------------------ Columns over time

const times = new WeakMap(); // What each chart shows, for its tooltip.

/**
 * Columns for a series of values, such as one per year or per month.
 *
 * `label(i)` and `text(v)` write the tooltip. `marks` lists the columns that get a label below, as [index, name]; a name
 * can have a second line. `part` lists the columns that do not cover their whole period. They are fainter. `written`
 * writes numbers on top, for all columns or, if they do not fit, for the last ones, the highest and the first.
 */
export const overTime = (host, { values, label, text, axis = '', marks = [], top = null, part = [], colour = 'var(--data)', pale = 'var(--data-2)', written = false, tick = short }) => {
  const W = host.clientWidth, H = host.clientHeight, n = values.length;
  if (!W || !H || !n) return;
  const most = Math.max(top ?? 0, ...values, 1), lines = steps(most, H < 150 ? 2 : H < 240 ? 3 : 5).filter((v) => v === Math.round(v)), left = Math.max(...lines.map((v) => figures(tick(v)))) + 10;
  const head = (axis ? 20 : 6) + (written ? 14 : 0), base = H - (!marks.length ? 6 : marks.some(([, name]) => name.includes('\n')) ? 35 : 22), y = (v) => base - (v / most) * (base - head), band = (W - left) / n, wide = Math.min(30, Math.max(1, band * (n > 60 ? .82 : .7)));
  const middle = (i) => left + band * (i + .5), draw = (i) => (values[i] ? bar(middle(i) - wide / 2, wide, base, Math.min(y(values[i]), base - 1.5)) : '');
  const full = values.map((_, i) => (part.includes(i) ? '' : draw(i))).join(''), some = part.map(draw).join('');
  // The labels below: as many as fit, at a regular step that counts back from the last one. Names of two words need more
  // room between them, so that "Jun 2026" and "Sep 2026" do not read as one.
  const wides = marks.map(([, name]) => Math.max(...name.split('\n').map((line) => textWidth(line, SMALL)))), places = marks.map(([i], j) => Math.max(left + wides[j] / 2 - 6, Math.min(W + 3 - wides[j] / 2, middle(i)))), room = marks.some(([, name]) => name.includes(' ')) ? 14 : 6;
  const kept = (step) => marks.map((_, j) => j).filter((j) => !((marks.length - 1 - j) % step)), apart = (js) => js.every((j, k) => !k || places[j] - places[js[k - 1]] > (wides[j] + wides[js[k - 1]]) / 2 + room);
  let step = 1;
  while (!apart(kept(step))) step += 1;
  const below = marks.map(([, name], j) => (!kept(step).includes(j) ? '' : name.split('\n').map((line, k) => `<text x="${f(places[j])}" y="${f(base + 16 + k * 13)}" text-anchor="middle">${esc(line)}</text>`).join(''))).join('');
  const above = () => {
    const write = Math.max(...values) >= 999.5 ? short : num, widths = values.map((v) => figures(write(v)));
    const taken = [], ask = Math.max(...widths) + 3 < band ? values.map((_, i) => i) : [values.indexOf(Math.max(...values.filter((_, i) => !part.includes(i)))), n - 1, ...part, n - 1 - part.filter((i) => i >= n - 2).length, 0];
    return [...new Set(ask)].filter((i) => values[i]).map((i) => {
      const w = widths[i], x = Math.max(left + w / 2, Math.min(W + 3 - w / 2, middle(i))), up = y(values[i]) - 5;
      // A number covers no other number, and no taller column beside its own.
      if (taken.some((o) => Math.abs(o.x - x) < (o.w + w) / 2 + 3 && Math.abs(o.up - up) < 13) || values.some((v, j) => j !== i && Math.abs(middle(j) - x) < (w + wide) / 2 && y(v) < up + 1)) return '';
      taken.push({ x, w, up });
      return `<text class="value" x="${f(x)}" y="${f(up)}" text-anchor="middle">${write(values[i])}</text>`;
    }).join('');
  };
  host.innerHTML = `<svg class="over-time" width="${W}" height="${H}" aria-hidden="true">${upright(lines, y, left, W, tick, axis)}<rect class="hover" y="${f(head - 6)}" width="${f(band)}" height="${f(base - head + 6)}" hidden/><path class="fill" d="${full}" fill="${colour}"/><path class="fill" d="${some}" fill="${pale}"/><g class="axis">${below}</g>${written ? above() : ''}</svg>`;
  times.set(host, { left, band, n, label, text, values });
};
/** The tooltip for the column under the pointer, which also gets a light ground. */
export const readTime = (e) => {
  const host = e.target.closest?.('.time'), chart = host && times.get(host);
  if (!chart) return null;
  const { left, band, n, label, text, values } = chart, x = e.clientX - host.getBoundingClientRect().x - left, i = Math.max(0, Math.min(n - 1, Math.floor(x / band))), hover = $('.hover', host);
  hover.removeAttribute('hidden');
  hover.setAttribute('x', f(left + i * band));
  return `<b>${esc(label(i))}</b><br>${esc(text(values[i], i))}`;
};

// ------------------------------------------------------------------ Points

/** Tools that no other tool equals or beats on both numbers. */
const front = (points) => points.filter((p) => !points.some((q) => q !== p && q.x >= p.x && q.y >= p.y && (q.x > p.x || q.y > p.y)));
const median = (values) => { const v = [...values].sort((a, b) => a - b), n = v.length; return n ? (v[Math.floor((n - 1) / 2)] + v[Math.ceil((n - 1) / 2)]) / 2 : 0; };

/**
 * A point for each tool, on two numbers. `x` and `y` say how to read, write and scale them:
 * { name, value, log, whole, top, show }. Tools above the median on both stand on a light ground, and a dashed line runs
 * through the tools that no other tool beats on both. Their names come first, and then those of the others with the most.
 * Without `titles` the page writes the names of the axes, above and below the chart.
 *
 * Returns `mark(slug)`, which points a tool out, and the numbers that the page writes next to the chart.
 */
export const points = (host, tools, x, y, { colour, tip, heard = () => {}, names = 14, mine = null, titles = true } = {}) => {
  const W = host.clientWidth, H = host.clientHeight, all = tools.map((t) => ({ t, x: x.value(t), y: y.value(t) })), some = all.filter((p) => p.x != null && p.y != null);
  if (!W || !H) return { mark: () => null, some, all, best: [] };
  const scale = (m, key) => {
    const most = m.top ?? Math.max(1, ...some.map((p) => p[key])), g = m.log ? Math.log1p : (v) => v;
    const at = (v) => g(v) / g(most), long = key === 'x' ? W : H - 84;
    let last = -99; // A number keeps some distance from the one before it.
    const apart = (v) => { const p = at(v) * long; if (p - last < (key === 'x' ? 30 : 18)) return false; last = p; return true; };
    return { most, at, ticks: (m.log ? [0, 1, 10, 100, 1000, 1e4, 1e5, 1e6].filter((v) => v <= most) : steps(most, 5).filter((v) => !m.whole || v === Math.round(v))).filter(apart) };
  };
  const sx = scale(x, 'x'), sy = scale(y, 'y'), pad = { l: Math.max(...sy.ticks.map((v) => figures(y.show(v)))) + 12, r: 14, ...(titles ? { t: 30, b: 46 } : { t: 40, b: 50 }) };
  const X = (v) => pad.l + 8 + (W - pad.l - pad.r - 8) * sx.at(v), Y = (v) => H - pad.b - 8 - (H - pad.b - pad.t - 8) * sy.at(v), low = H - pad.b;
  const best = front(some).sort((a, b) => a.x - b.x), own = some.find((p) => p.t.slug === mine) ?? null;
  let line = '';
  best.forEach((p, i) => { const a = f(X(p.x)), b = f(Y(p.y)); line += i ? `V${b}H${a}` : `M${f(pad.l)} ${b}H${a}`; if (i === best.length - 1) line += `V${low}`; });
  const mx = median(some.map((p) => p.x)), my = median(some.map((p) => p.y)), qx = f(X(x.whole ? Math.floor(mx) + .5 : mx)), qy = f(Y(y.whole ? Math.floor(my) + .5 : my));
  // A name stands next to its point, where it covers no other name and no point. A name that finds no such place is left to the tooltip.
  const around = (p, r) => ({ x: X(p.x) - r, y: Y(p.y) - r, w: 2 * r, h: 2 * r });
  const corners = best.map((p) => [X(p.x), Y(p.y)]), wall = 3; // Names also keep off the dashed line.
  const walls = corners.flatMap(([a, b], i) => { const from = i ? corners[i - 1][0] : pad.l, to = corners[i + 1]?.[1] ?? low; return [{ x: from, y: b - wall, w: a - from, h: 2 * wall }, { x: a - wall, y: b, w: 2 * wall, h: to - b }]; });
  const ground = some.length > 3 && qy - pad.t > 40, both = 'High on both', dots = some.map((p) => ({ p, best: best.includes(p), ...around(p, best.includes(p) ? 7 : 4.5) }));
  const meet = (a) => (o) => a.x < o.x + o.w && a.x + a.w > o.x && a.y < o.y + o.h && a.y + a.h > o.y;
  // The light ground has its name at the first place without points, along its upper edge or else along its lower one.
  const long = textWidth(both, SMALL, 600), first = qx + 8, last = W - pad.r - long - 2, along = Array.from({ length: 13 }, (_, i) => first + ((last - first) * i) / 12);
  const note = ground && last > first ? [pad.t + 1, qy - 22].flatMap((up) => along.map((x) => ({ x, y: up, w: long, h: 16 }))).find((box) => ![...dots, ...walls].some(meet(box))) : null;
  const taken = note ? [note] : [];
  const label = (p, must, cls = must ? 'best' : 'name') => {
    const w = textWidth(p.t.name, 12, must ? 600 : 500), h = 14, a = X(p.x), b = Y(p.y);
    const spots = [[a + 9, b - 7], [a - 9 - w, b - 7], [a + 7, b - 19], [a - 7 - w, b - 19], [a - w / 2, b - 23], [a + 7, b + 6], [a - 7 - w, b + 6], [a - w / 2, b + 9]];
    const free = (boxes) => ([u, v]) => u > pad.l + 2 && u + w < W - 2 && v > pad.t - 14 && v + h < low - 1 && !boxes.some(meet({ x: u - 4, y: v, w: w + 8, h }));
    const others = dots.filter((d) => d.p !== p), ends = others.filter((d) => d.best);
    const spot = spots.find(free([...taken, ...others, ...walls])) ?? (must ? spots.find(free([...taken, ...ends, ...walls])) ?? spots.find(free([...taken, ...ends])) : null);
    if (!spot) return '';
    taken.push({ x: spot[0], y: spot[1], w, h });
    return `<text class="${cls}" x="${f(spot[0])}" y="${f(spot[1] + 11)}">${esc(p.t.name)}</text>`;
  };
  const named = own ? label(own, true, 'best own') : '';
  const rest = [...new Set([...[...some].sort((a, b) => b.y - a.y || b.x - a.x).slice(0, names), ...[...some].sort((a, b) => b.x - a.x).slice(0, names)])].filter((p) => !best.includes(p) && p !== own);
  const labels = named + best.filter((p) => p !== own).map((p) => label(p, true)).join('') + rest.map((p) => label(p, false)).join('');
  const dot = (p) => `<circle cx="${f(X(p.x))}" cy="${f(Y(p.y))}" r="${best.includes(p) || p === own ? 5.5 : 4.5}" class="${colour(p.t)} ${p === own ? 'mine' : ''}"/>`;
  const title = (m) => `${m.title ?? m.name}${m.log ? ' (log scale)' : ''}`;
  host.innerHTML = `<svg class="scatter ${own ? 'marks' : ''}" width="${W}" height="${H}" role="img" aria-label="${esc(`${y.name} against ${x.name} for ${some.length} tools. On the dashed line: ${best.map((p) => p.t.name).join(', ')}.`)}">
  ${ground ? `<rect class="upper" x="${qx}" y="${pad.t - 6}" width="${f(W - pad.r + 6 - qx)}" height="${f(qy - pad.t + 6)}"/>` : ''}
  <g class="axis">${sy.ticks.map((v) => `<path class="grid" d="M${f(pad.l)} ${f(Y(v))}H${W - pad.r + 6}"/><text x="${f(pad.l - 8)}" y="${f(Y(v) + 4)}" text-anchor="end">${y.show(v)}</text>`).join('')}${sx.ticks.map((v) => `<path class="grid" d="M${f(X(v))} ${pad.t - 6}V${low}"/><text x="${f(X(v))}" y="${low + 17}" text-anchor="middle">${x.show(v)}</text>`).join('')}<path class="base" d="M${f(pad.l)} ${pad.t - 6}V${low}H${W - pad.r + 6}"/>${titles ? `<text class="title" y="11">↑ ${esc(title(y))}</text><text class="title" x="${f((pad.l + W - pad.r) / 2)}" y="${H - 7}" text-anchor="middle">${esc(title(x))} →</text>` : ''}</g>
  <path class="dashes" d="${line}"/>${note ? `<text class="both" x="${f(note.x)}" y="${f(note.y + 12)}">${both}</text>` : ''}${[...some].filter((p) => p !== own).sort((a, b) => a.y - b.y).map(dot).join('')}${own ? dot(own) : ''}${labels}<g class="spot" hidden><circle r="9"/></g></svg>`;
  const svg = $('.scatter', host), spot = $('.spot', svg);
  let near = null;
  const mark = (slug) => {
    const p = some.find((q) => q.t.slug === slug) ?? null;
    spot.toggleAttribute('hidden', !p);
    if (p) spot.setAttribute('transform', `translate(${f(X(p.x))} ${f(Y(p.y))})`);
    return p;
  };
  explain(svg, (e) => {
    const b = svg.getBoundingClientRect(), a = e.clientX - b.x, c = e.clientY - b.y;
    const hit = some.reduce((m, p) => { const d = Math.hypot(X(p.x) - a, Y(p.y) - c); return d < m.d ? { d, p } : m; }, { d: 26, p: null }).p;
    if (hit !== near) { near = hit; mark(near?.t.slug); svg.style.cursor = near ? 'pointer' : ''; heard(near?.t.slug ?? null); }
    return near && tip(near.t);
  }, () => { near = null; mark(null); heard(null); });
  opens(svg, () => near?.t.slug);
  return { mark, some, all, best };
};
