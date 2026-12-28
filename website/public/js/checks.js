// SPDX-FileCopyrightText: openmod-tracker contributors
//
// SPDX-License-Identifier: MIT

// The security checks of the OpenSSF Scorecard in plain words. `risk` is the level that OpenSSF gives each check:
// the higher it is, the more the check counts in the score.
// Source: https://github.com/ossf/scorecard/blob/main/docs/checks.md

export const CHECKS = {
  'Dangerous-Workflow': { name: 'Automatic workflows have no known traps', short: 'Safe workflows', risk: 'Critical' },
  'Branch-Protection': { name: 'The main branch is protected', short: 'Protected branch', risk: 'High' },
  'Code-Review': { name: 'Somebody else reads each change', short: 'Changes reviewed', risk: 'High' },
  Maintained: { name: 'People worked on it in the last 90 days', short: 'Recent work', risk: 'High' },
  Vulnerabilities: { name: 'No known vulnerability is open', short: 'No open vulnerability', risk: 'High' },
  'Dependency-Update-Tool': { name: 'A bot proposes updates of what it builds on', short: 'Update bot', risk: 'High' },
  'Token-Permissions': { name: 'Workflows get no more rights than they need', short: 'Few workflow rights', risk: 'High' },
  'Binary-Artifacts': { name: 'No compiled files among the code', short: 'No compiled files', risk: 'High' },
  'Signed-Releases': { name: 'Releases are signed', short: 'Signed releases', risk: 'High' },
  'Security-Policy': { name: 'It says how to report a security problem', short: 'Security policy', risk: 'Medium' },
  SAST: { name: 'A scanner searches the code for mistakes', short: 'Code scanner', risk: 'Medium' },
  'Pinned-Dependencies': { name: 'Builds use exact versions', short: 'Exact versions', risk: 'Medium' },
  Packaging: { name: 'It is published as a package', short: 'Published package', risk: 'Medium' },
  Fuzzing: { name: 'It is tested with random input', short: 'Random input tests', risk: 'Medium' },
  'CI-Tests': { name: 'Tests run before changes are merged', short: 'Tests before merging', risk: 'Low' },
  Contributors: { name: 'People from several organisations take part', short: 'Several organisations', risk: 'Low' },
  License: { name: 'It has a licence', short: 'Licence', risk: 'Low' },
  'CII-Best-Practices': { name: 'It earned the OpenSSF best practices badge', short: 'Best practices badge', risk: 'Low' },
};

/** How much a check counts in the score, in words. */
export const WEIGHTS = { Critical: 'Counts most', High: 'Counts a lot', Medium: 'Counts some', Low: 'Counts a little' };

export const checkUrl = (check) => `https://github.com/ossf/scorecard/blob/main/docs/checks.md#${check.toLowerCase()}`;
