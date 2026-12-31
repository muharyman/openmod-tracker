// SPDX-FileCopyrightText: openmod-tracker contributors
//
// SPDX-License-Identifier: MIT

// Days and months, and everything that happened on one repository, from which any period can be counted.
// It needs no page, so the tests run it with Node.js. The lists that it reads come from website/build_data.py.

/** The month that lies `n` months after `m`, both as "2026-09". */
export const addMonths = (m, n) => { const i = +m.slice(0, 4) * 12 + (m.slice(5, 7) - 1) + n; return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`; };
export const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
export const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
/** The same day `n` years before. A 29 February becomes the 28th. */
export const yearsBefore = (d, n) => { const m = addMonths(d.slice(0, 7), -12 * n), last = addDays(`${addMonths(m, 1)}-01`, -1); return [m + d.slice(7), last].sort()[0]; };

export const WORK = ['commits', 'pulls', 'issues', 'comments', 'reviews'];
const KINDS = [...WORK, 'stars', 'forks']; // In this order they are numbered.

/** Turn the lists into one entry per interaction, oldest first. `closed` and `took` (in days) belong to a pull request or an issue. */
export const read = ({ start, known, people, day, kind, who, item, ended }) => {
  const names = people.map(([name, type, employer], place) => ({ name, employer, place, account: type === 1, bot: type === 2 }));
  let at = 0, date = start;
  const events = day.map((more, i) => {
    if (more) date = addDays(start, at += more);
    const event = { day: date, kind: KINDS[kind[i]], who: names[who[i]], item: item[i] }, end = event.kind === 'pulls' || event.kind === 'issues' ? ended[event.item] : null;
    return end ? { ...event, closed: addDays(start, end[0]), took: end[1] / 86400 } : event;
  });
  return { start, known, events };
};

/**
 * Cut the time between two days into days, weeks, months or years: the first and the last day of each, and whether it is
 * whole. Before `start` nothing happened, so a unit that begins there lacks nothing.
 */
export const cut = (from, to, unit, start = null) => {
  const all = [];
  // Weeks count back from the last day, so that only the first one can be shorter.
  for (let last = to; last >= from;) {
    const first = unit === 'day' ? last : unit === 'week' ? addDays(last, -6) : unit === 'month' ? `${last.slice(0, 7)}-01` : `${last.slice(0, 4)}-01-01`;
    const end = unit === 'month' ? addDays(`${addMonths(first.slice(0, 7), 1)}-01`, -1) : unit === 'year' ? `${last.slice(0, 4)}-12-31` : last;
    all.push({ first: first < from ? from : first, last, whole: (first >= from || from === start) && end === last });
    last = addDays(first, -1);
  }
  return all.reverse();
};

/** How many of the days have passed at the end of each unit. The days are in order. */
const passed = (days, units) => { let i = 0; return units.map(({ last }) => { while (days[i] <= last) i += 1; return i; }); };
const of = (h, kinds, bots) => h.events.filter((e) => kinds.includes(e.kind) && (bots || !e.who?.bot));

/** Count some kinds of interactions: in `each` unit on its own, and `added` up since the start. */
export const count = (h, kinds, units, bots = false) => {
  const days = of(h, kinds, bots).map((e) => e.day), added = passed(days, units), before = days.filter((d) => d < units[0].first).length;
  return { added, each: added.map((n, i) => n - (i ? added[i - 1] : before)) };
};
/** How many pull requests or issues were open at the end of each unit. */
export const stillOpen = (h, kind, units, bots = false) => {
  const items = of(h, [kind], bots), closed = passed(items.map((e) => e.closed).filter(Boolean).sort(), units);
  return passed(items.map((e) => e.day), units).map((n, i) => n - closed[i]);
};

const DAYS = [1, 7, 30, 90, 365, Infinity], ANSWERS = [0, 2, 5, 10, 20, Infinity]; // The upper edges of the groups, as in build_data.py.
const spread = (values, edges) => {
  const all = [...values].sort((a, b) => a - b), n = all.length;
  return n ? { n, median: (all[(n - 1) >> 1] + all[n >> 1]) / 2, bins: edges.map((edge, i) => all.filter((v) => v <= edge && !(v <= edges[i - 1])).length) } : null;
};

/** Say who worked on the repository between two days, how long its pull requests and issues of that time took, and what people said about them. */
export const summary = (h, from, to, bots = false) => {
  const work = of(h, WORK, bots).filter((e) => e.day >= from && e.day <= to), pulls = work.filter((e) => e.kind === 'pulls'), issues = work.filter((e) => e.kind === 'issues');
  /** One row per person or per employer: the commits, pull requests, issues, and comments and reviews together. */
  const rows = (key, order) => {
    const all = new Map();
    for (const e of work) {
      const k = e.who && key(e.who);
      if (!k) continue;
      if (!all.has(k)) all.set(k, { key: k, values: [0, 0, 0, 0], people: new Set() });
      const row = all.get(k);
      row.values[Math.min(3, WORK.indexOf(e.kind))] += 1;
      row.people.add(e.who);
    }
    const total = ({ values: [a, b, c, d] }) => a + b + c + d;
    return [...all.values()].sort((a, b) => total(b) - total(a) || order(a.key, b.key));
  };
  const answers = {}, reviewed = new Set(), finished = pulls.filter((e) => e.closed);
  for (const { kind, item } of work) {
    if (kind === 'comments' || kind === 'reviews') answers[item] = (answers[item] ?? 0) + 1;
    if (kind === 'reviews') reviewed.add(item);
  }
  const took = (items) => spread(items.map((e) => e.took).filter((v) => v >= 0), DAYS), said = (items) => spread(items.map((e) => answers[e.item] ?? 0), ANSWERS);
  return {
    people: rows((who) => who, (a, b) => a.place - b.place),
    employers: rows((who) => who.employer, (a, b) => a.localeCompare(b, 'en')),
    merge: took(pulls), close: took(issues), pullTalk: said(pulls), issueTalk: said(issues),
    reviewed: finished.length ? { n: finished.filter((e) => reviewed.has(e.item)).length, of: finished.length } : null,
  };
};
