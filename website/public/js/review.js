// SPDX-FileCopyrightText: openmod-tracker contributors
//
// SPDX-License-Identifier: MIT

// For the review only: the page where one chooses a design and a colour, and the dark bar that leads back to it.
// Once a design is chosen, this file can go, with the lines about the review in index.html, app.js and style.css and the
// files of the two other home pages.

import { $, $$, theme } from './ui.js';

const root = document.documentElement;
const COLOURS = { blue: '#2a78d6', teal: '#0f8a7e', red: '#e31937' };
const DESIGNS = {
  a: ['Charts', 'Opens with four questions. Each one has a short answer and a chart.'],
  b: ['Plot', 'Opens with one large plot of all tools. You choose the two numbers to compare.'],
  c: ['Table', 'Opens with a table of all tools. You can sort and filter by every number.'],
  d: ['Overview', 'Opens with the leading tools for popularity, maintenance and community, and with all tools per year.'],
};

const page = () => `<div class="choice"><div><h1>Choose a design</h1>
  <p>Four versions of the same site, with the same pages and the same numbers. They differ in what the home page shows first. Pick a colour, then open a design and use it like the real site.</p></div>
<fieldset><legend>Colour</legend>${Object.entries(COLOURS).map(([name, colour]) => `<label><input type="radio" name="colour" value="${name}"><i style="background:${colour}"></i>${name[0].toUpperCase()}${name.slice(1)}</label>`).join('')}</fieldset></div>
<ul class="designs">${Object.entries(DESIGNS).map(([id, [name, says]]) => `<li><div class="look" data-id="${id}"></div>
  <div><h2>${id.toUpperCase()}: ${name}</h2><p>${says}</p><a class="btn" href="?${id}-blue">Open design ${id.toUpperCase()}</a></div></li>`).join('')}</ul>
<div class="also"><nav aria-label="The same in every design"><span>The same in every design:</span><a href="?a-blue#features">Feature Tracker</a><a href="?a-blue#ecosystem">Numbers per year</a><a href="?a-blue#corner">Creative corner</a></nav>
  <p>A draft for review. The site in use is <a href="https://openmod-tracker.org/">openmod-tracker.org</a>.</p></div>`;

/** Show the page where one chooses. The colour stands in the address, such as #teal, so that it is still there on the way back. */
const choose = async () => {
  const main = $('#main'), frames = [];
  document.title = 'openmod-tracker, choose a design';
  main.innerHTML = page();
  const colours = $$('[name=colour]', main);
  const draw = (colour) => {
    root.dataset.colour = colour;
    colours.forEach((c) => { c.checked = c.value === colour; });
    $$('a[href^="?"]', main).forEach((a) => { a.href = a.getAttribute('href').replace(/-\w+/, `-${colour}`); });
    frames.forEach((frame) => { const inside = frame.contentDocument?.documentElement; if (inside) inside.dataset.colour = colour; });
  };
  colours.forEach((c) => c.addEventListener('change', () => { history.replaceState(null, '', `#${c.value}`); draw(c.value); }));
  addEventListener('hashchange', () => { if (COLOURS[location.hash.slice(1)]) draw(location.hash.slice(1)); });
  draw(COLOURS[root.dataset.colour] ? root.dataset.colour : 'blue');
  theme();
  const fit = () => frames.forEach((frame) => frame.style.setProperty('--small', frame.parentNode.clientWidth / frame.offsetWidth));
  new ResizeObserver(fit).observe($('.designs', main));
  // The small pages load one after the other. All at once, they are so many files that some connections stop halfway.
  for (const look of $$('.look', main)) {
    const frame = document.createElement('iframe'), { id } = look.dataset;
    Object.assign(frame, { src: `?${id}-blue`, title: `Design ${id.toUpperCase()}`, inert: true });
    frames.push(frame);
    look.append(frame);
    fit();
    // Each one tells when it is drawn. If that takes too long, the next one starts anyway.
    await new Promise((done) => { frame.addEventListener('shown', done); setTimeout(done, 5000); });
  }
};

const { design, colour } = root.dataset, letter = design.toUpperCase(), partners = $('#partners');

/** The bar follows the page: on the Feature Tracker it can add the tools of three partners. */
export const bar = (page, rest) => {
  partners.hidden = page !== 'features';
  partners.setAttribute('aria-pressed', rest.includes('pulls'));
  document.title = `${letter}: ${document.title}`; // So that one can tell the designs apart when they are open side by side.
  frameElement?.dispatchEvent(new Event('shown'));
};

if (design) {
  $('.review b').textContent = `Design ${letter}`;
  $('.review span').textContent = `${DESIGNS[design][0]}, ${colour}`;
  $('.review a').href = `./#${colour}`;
  partners.addEventListener('click', () => { location.hash = partners.getAttribute('aria-pressed') === 'true' ? 'features' : 'features-pulls'; });
} else choose();
