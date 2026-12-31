// SPDX-FileCopyrightText: openmod-tracker contributors
//
// SPDX-License-Identifier: MIT

// Design A, "Charts": the four questions with a chart each fill the first view. Below, every question has a section with
// more numbers, then come the table, the score and the rest.

import { bar } from './list.js';
import { advice, answers, cornerPart, families, panel, questionPart, scorePart, sections, start, tablePart, yearsPart } from './home-parts.js';
import { QUESTIONS } from './questions.js';

const page = () => `<div class="home charts-first">
<div class="front">${panel(' Open a column to see the tool.')}<div class="board">${bar()}${answers()}${families}</div></div>
${sections()}${Object.keys(QUESTIONS).map(questionPart).join('')}${yearsPart()}${tablePart()}${scorePart()}${advice()}${cornerPart()}</div>`;

export const show = (main, rest) => {
  main.innerHTML = page();
  return start(main, rest);
};
