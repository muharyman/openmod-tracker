// SPDX-FileCopyrightText: openmod-tracker contributors
//
// SPDX-License-Identifier: MIT

// The score. It comes after the facts and is off until someone asks for it: the button shows on hover what it does,
// and a click opens the weights. The score then becomes one more column of the table and one more axis of the plots.

import { $, $$, calm, esc } from './ui.js';
import { KEYS, MEASURES, PRESETS, TOOLS, WORDS } from './data.js';
import { choice, press } from './charts.js';
import { AXES, partsOf, set, state, tools } from './list.js';
import { columns } from './plots.js';

const MAIN = KEYS.slice(0, 5);
const presetOf = (weights) => Object.keys(PRESETS).find((k) => PRESETS[k].weights.every((w, i) => w === weights[i]));

/** A small picture of the weights, for the pointer that rests on the button. */
const hint = () => `<div class="hint" id="score-hint" role="tooltip"><b>Weight your own score</b><p>Say how much each measure counts for you. The tools then line up by your score.</p>
  <ul>${MAIN.map((k, i) => `<li style="--c:${MEASURES[k].colour};--at:${PRESETS.balanced.weights[i] * 20}%"><span>${MEASURES[k].name}</span><i></i><small>${WORDS[PRESETS.balanced.weights[i]]}</small></li>`).join('')}</ul></div>`;

const dial = (k, i) => `<label class="dial" style="--c:${MEASURES[k].colour}"><span><i></i>${MEASURES[k].name}<output></output></span><input type="range" min="0" max="5" step="1" data-dial="${i}" id="dial-${k}" title="${esc(MEASURES[k].says)}"></label>`;

const OFF = 'The numbers above carry no score, because every study needs something else. Say how much each one counts for you, and the tools line up by your score.';
const page = () => `<div class="offer"><div class="press"><button type="button" class="btn quiet" id="score" aria-expanded="false" aria-controls="weigh" aria-describedby="score-hint">Score the tools</button>${hint()}</div><div><h2>Your own score</h2><p></p></div></div>
  <div class="weigh" id="weigh" hidden><div class="knobs">
    <div class="presets" role="group" aria-label="Start from">${Object.entries(PRESETS).map(([k, p]) => `<button type="button" data-preset="${k}">${p.name}</button>`).join('')}</div><p class="note" id="mix"></p>
    <div class="last">${choice('by', 'Points for', { place: 'Place among all tools', value: 'Share of the highest value' }, state.by)}<button type="button" class="link" id="no-score">Remove the score</button></div></div>
  <div><div class="dials">${KEYS.map(dial).join('')}</div><div class="plot" id="score-plot"></div></div></div>`;

/** Put the button and the weights into `host`. Returns { draw, stop }. */
export const scorer = (host) => {
  host.innerHTML = page();
  const button = $('#score', host), panel = $('#weigh', host), bars = $$('.hint li', host);
  let ticking = null;
  // While the pointer rests on the button, the weights move from one mix to the next.
  const play = () => {
    if (calm.matches || ticking || state.scored) return;
    const all = ['safe', 'used', 'busy', 'balanced'];
    let i = 0;
    ticking = setInterval(() => { const { weights } = PRESETS[all[i++ % all.length]]; bars.forEach((li, j) => { li.style.setProperty('--at', `${weights[j] * 20}%`); $('small', li).textContent = WORDS[weights[j]]; }); }, 1100);
  };
  const rest = () => { clearInterval(ticking); ticking = null; };
  const around = $('.press', host);
  around.addEventListener('pointerenter', play); around.addEventListener('pointerleave', rest);
  button.addEventListener('focus', play); button.addEventListener('blur', rest);

  const draw = () => {
    const { scored, weights } = state, mix = presetOf(weights);
    panel.hidden = !scored;
    host.classList.toggle('open', scored);
    button.setAttribute('aria-expanded', scored);
    button.textContent = scored ? 'Your score is on' : 'Score the tools';
    $('.offer > :last-child p', host).textContent = scored ? 'The table above now has a column with your score and starts with the highest one. The plots can show the score too.' : OFF;
    if (!scored) return;
    $('#mix', host).textContent = mix ? PRESETS[mix].says : 'Your own mix.';
    $$('[data-preset]', host).forEach((b) => b.setAttribute('aria-pressed', b.dataset.preset === mix));
    press(host, 'by', state.by);
    $$('[data-dial]', host).forEach((el) => { const w = weights[el.dataset.dial]; el.value = w; el.style.setProperty('--at', `${w * 20}%`); el.setAttribute('aria-valuetext', WORDS[w]); $('output', el.parentNode).textContent = WORDS[w]; });
    const plot = $('#score-plot', host), list = tools().map((t) => ({ t, v: AXES.score.value(t) })).sort((a, b) => b.v - a.v).slice(0, Math.max(6, Math.floor((plot.clientWidth - 40) / 32)));
    columns(plot, list.map(({ t, v }) => { const parts = partsOf(t); return { name: t.name, href: `#tool-${t.slug}`, value: v, parts: KEYS.map((k, i) => ({ v: parts[i], colour: MEASURES[k].colour })), tip: `${t.name}: ${v.toFixed(0)} of 100\n${KEYS.map((k, i) => ({ k, p: parts[i] })).filter(({ p }) => p > .4).map(({ k, p }) => `${MEASURES[k].name} adds ${p.toFixed(0)}`).join('\n')}` }; }), { axis: 'Score, 0 to 100 points', top: 100, text: (v) => v.toFixed(0), thick: 24, says: `The highest scores among ${TOOLS.length} tools` });
  };
  host.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b === button) { rest(); set(state.scored ? {} : { scored: true, sort: { key: 'score', down: true } }); if (state.scored) panel.scrollIntoView({ block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth' }); }
    if (b.dataset.preset) set({ weights: PRESETS[b.dataset.preset].weights });
    if (b.dataset.by) set({ by: b.dataset.by });
    if (b.id === 'no-score') { const { score: gone, ...ranges } = state.ranges; set({ scored: false, ranges, sort: state.sort.key === 'score' ? { key: 'stars', down: true } : state.sort }); button.focus(); }
  });
  host.addEventListener('input', (e) => { const { dial: i } = e.target.dataset; if (i != null) set({ weights: state.weights.map((w, j) => (j === +i ? +e.target.value : w)) }); });
  draw();
  return { draw, stop: rest };
};
