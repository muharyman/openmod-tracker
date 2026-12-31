// SPDX-FileCopyrightText: openmod-tracker contributors
//
// SPDX-License-Identifier: MIT

// Design A, "Charts": the four questions with a chart each fill the first view. Below come the table, the score, and a
// section with more numbers for every question.

import { bar } from './list.js';
import { answers, below, families, panel, start } from './home-parts.js';

const page = () => `<div class="home charts-first">
<div class="front">${panel(' Open a column to see the tool.')}<div class="board">${bar()}${answers()}${families}</div></div>
${below()}</div>`;

export const show = (main, rest) => {
  main.innerHTML = page();
  return start(main, rest);
};
