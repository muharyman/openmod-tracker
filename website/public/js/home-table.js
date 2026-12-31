// SPDX-FileCopyrightText: openmod-tracker contributors
//
// SPDX-License-Identifier: MIT

// Design C, "Table": the table is the first view. Each question shows the columns that answer it, every column is a chart
// with its own axis, and the score comes right after the table.

import { $ } from './ui.js';
import { bar, marker } from './list.js';
import { advice, cornerPart, questionPart, scorePart, SECTIONS, sections, start, title, yearsPart } from './home-parts.js';
import { QUESTIONS } from './questions.js';

const page = () => `<div class="home table-first">
<div class="front">${bar()}<section id="s-table" aria-label="Table"><div id="lens"></div></section>${scorePart()}</div>
${sections()}${yearsPart()}${Object.keys(QUESTIONS).map(questionPart).join('')}${advice()}${cornerPart()}</div>`;

/** As many rows as fit into the first view, with the line below the table and the offer to score the tools. */
const rows = () => { const body = $('#lens tbody'), top = body ? body.getBoundingClientRect().top + scrollY : 310, below = $('#lens .under').offsetHeight + $('.offer').offsetHeight + 2; return Math.max(6, Math.floor((innerHeight - top - below) / 30)); };

export const show = (main, rest) => {
  main.innerHTML = page();
  const { popular, maintained, community, years, table, score, ...rests } = SECTIONS;
  return start(main, rest, { table: { rows, answers: true, left: marker(), title: title(' <span>The histograms filter the list.</span>') }, sections: { years, popular, maintained, community, ...rests } });
};
