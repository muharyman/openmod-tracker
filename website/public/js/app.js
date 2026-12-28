// SPDX-FileCopyrightText: openmod-tracker contributors
//
// SPDX-License-Identifier: MIT

// Starts the website. Kept apart from the pages, so a failed download ends in a message and not in an empty page.

try {
  const { start } = await import('./router.js');
  start();
} catch (error) {
  console.error(error);
  document.getElementById('main').innerHTML = '<div class="wait"><h2>The data did not load</h2><p>Check your connection, then <a href="">load the page again</a>. If it keeps happening, <a href="https://github.com/open-energy-transition/openmod-tracker/issues/new">tell us on GitHub</a>.</p></div>';
}
