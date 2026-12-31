# SPDX-FileCopyrightText: openmod-tracker contributors
#
# SPDX-License-Identifier: MIT

"""Test the script that turns the CSV files into the JSON files of the website.

The first part checks each step on a few rows made for the purpose.
The second part builds the real files and compares them with the CSV files and with the Streamlit pages.
"""

import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import pytest
from conftest import load_module_from_file

PROJ_DIR = Path(__file__).parent.parent
WEBSITE_DIR = PROJ_DIR / "website"
USER_STATS_DIR = PROJ_DIR / "user_analysis" / "output"
INVENTORY_DIR = PROJ_DIR / "inventory" / "output"

sys.path.insert(0, str(WEBSITE_DIR))

build_data = load_module_from_file(WEBSITE_DIR / "build_data.py", "build_data")

END = pd.Timestamp("2026-09-26 12:00")
COLUMNS = "username interaction subtype number created closed merged repo".split()


def row(name, interaction, subtype=None, number=None, closed=None, merged=None, day=1):
    """Describe something that a person did in January 2026."""
    created = f"2026-01-{day:02}"
    return (name, interaction, subtype, number, created, closed, merged, "gh:a/b")


def interactions(tmp_path: Path, rows: list[tuple]) -> pd.DataFrame:
    """Store rows the way the user analysis does and load them again."""
    path = tmp_path / "repo_interactions.csv"
    pd.DataFrame(rows, columns=COLUMNS).to_csv(path, index=False)
    return build_data.load_interactions(path)


@pytest.fixture
def browser(tmp_path):
    """Run a function in JavaScript with the script that counts any period in the browser."""
    node = shutil.which("node")
    if node is None:
        pytest.skip("This needs Node.js.")
    shutil.copy(WEBSITE_DIR / "public/js/history.js", tmp_path / "history.mjs")

    def run(function: str, *args):
        (tmp_path / "run.mjs").write_text(
            "import { readFileSync } from 'node:fs';\n"
            "import * as js from './history.mjs';\n"
            f"const run = {function};\n"
            "console.log(JSON.stringify(run(...JSON.parse(readFileSync(0)))));\n"
        )
        result = subprocess.run(
            [node, "run.mjs"],
            input=json.dumps(args),
            cwd=tmp_path,
            check=True,
            stdout=subprocess.PIPE,
            encoding="utf-8",
        )
        return json.loads(result.stdout)

    return run


class TestText:
    """Names, addresses and descriptions."""

    @pytest.mark.parametrize(
        ("url", "expected"),
        [
            ("https://github.com/PyPSA/PyPSA", "gh:pypsa/pypsa"),
            ("https://gitlab.com/dtu/Balmorel", "gl:dtu/balmorel"),
        ],
    )
    def test_repo_key(self, url, expected):
        """The key matches the one in the user analysis output."""
        assert build_data.repo_key(url) == expected

    @pytest.mark.parametrize(
        ("tool_id", "expected"),
        [("dss_capi", "dss-capi"), ("GenX.jl", "genx-jl"), ("_a  b_", "a-b")],
    )
    def test_slugify(self, tool_id, expected):
        """An address holds only letters, digits and single hyphens."""
        assert build_data.slugify(tool_id) == expected

    @pytest.mark.parametrize(
        ("value", "expected"),
        [
            ("https://pypsa.org", "https://pypsa.org"),
            (" http://a.org/b ", "http://a.org/b"),
            (
                "adamgreenhall.github.io/minpower",
                "https://adamgreenhall.github.io/minpower",
            ),
            ("javascript:alert(1)", None),
            ("see the wiki", None),
            ("", None),
            (np.nan, None),
        ],
    )
    def test_web_address(self, value, expected):
        """Only addresses of web pages may become links."""
        assert build_data.web_address(value) == expected

    def test_install_names(self):
        """Nobody is told to install a package that nobody checked."""
        packages = {
            "PyPI": "https://pypi.org/project/pypsa/",
            "conda": "https://anaconda.org/somebody/pypsa",
        }
        checked = {"https://pypi.org/project/pypsa", "https://pypi.org/project/linopy"}
        assert build_data.install_names(packages, checked) == {"PyPI": "pypsa"}
        assert build_data.install_names(packages, set()) == {}

    @pytest.mark.parametrize(
        ("name", "expected"),
        [
            ("kth royal institute of technology", "KTH Royal Institute of Technology"),
            ("technische universitat berlin", "Technische Universität Berlin"),
            ("the energy company", "The Energy Company"),
        ],
    )
    def test_organisation_name(self, name, expected):
        """Names get the capitals that a reader expects."""
        assert build_data.organisation_name(name) == expected

    def test_shorten_ends_at_a_sentence(self):
        """A long description stops after its last full sentence."""
        first = f"{'word ' * 20}end."
        assert build_data.shorten(f"{first} {'more ' * 60}") == first
        assert build_data.shorten("Short.") == "Short."

    def test_shorten_ends_at_a_word(self):
        """A single long sentence stops after a word, with an ellipsis."""
        result = build_data.shorten("energy " * 60)
        assert result.endswith("energy…")
        assert len(result) <= 262

    @pytest.mark.parametrize(
        ("licence", "expected"),
        [
            ("mit", "permissive"),
            ("epl-2.0", "copyleft"),
            ("other", "other"),
            (None, "none"),
        ],
    )
    def test_licence_group(self, licence, expected):
        """Each licence belongs to one group."""
        assert build_data.licence_group(licence) == expected

    @pytest.mark.parametrize(
        ("value", "expected"),
        [
            (np.nan, None),
            (pd.NaT, None),
            (3.0, 3),
            (np.int64(4), 4),
            (0.12345678, 0.123457),
            (np.bool_(True), True),
        ],
    )
    def test_clean(self, value, expected):
        """Values become something that JSON can store."""
        assert build_data.clean(value) == expected


class TestInteractions:
    """Loading and counting what people did."""

    def test_repeated_rows_count_once(self, tmp_path):
        """The CSV file holds some rows twice."""
        commit = row("ann", "commit", "default_branch")
        assert len(interactions(tmp_path, [commit, commit])) == 1

    def test_repository_names_ignore_case(self, tmp_path):
        """The same repository is written with and without capitals."""
        fork = row("ann", "fork")
        df = interactions(tmp_path, [fork, (*fork[:-1], "gh:A/B")])
        assert df["repo"].unique().tolist() == ["gh:a/b"]

    @pytest.mark.parametrize(
        "name", ["dependabot[bot]", "my-bot", "Copilot", "codecov"]
    )
    def test_bots_are_marked(self, tmp_path, name):
        """Work by software is not work by people."""
        rows = [row(user, "pr", "comment", 1) for user in ["ann", name]]
        df = interactions(tmp_path, rows)
        assert dict(zip(df["username"], df["bot"])) == {"ann": False, name: True}

    def test_commits_without_account_stay(self, tmp_path):
        """A commit counts although its author has no account. A comment without author does not."""
        rows = [row(None, "commit", "default_branch"), row(None, "issue", "comment", 1)]
        assert interactions(tmp_path, rows)["kind"].tolist() == ["commits"]

    def test_items_keep_their_latest_state(self, tmp_path):
        """A pull request that was seen open and later merged counts once, as merged."""
        rows = [
            row("ann", "pr", "author", 7),
            row("ann", "pr", "author", 7, closed="2026-01-03", merged="2026-01-03"),
            row("ann", "issue", "author", 7),
        ]
        df = interactions(tmp_path, rows)
        assert sorted(df["kind"]) == ["issues", "pulls"]
        assert build_data.days_open(df, "pulls").tolist() == [2.0]
        assert build_data.days_open(df, "issues").empty

    def test_closed_pull_requests_are_not_merged(self, tmp_path):
        """A pull request that somebody closed without merging has no time to merge."""
        rows = [row("ann", "pr", "author", 1, closed="2026-01-02")]
        df = interactions(tmp_path, rows)
        assert build_data.days_open(df, "pulls").empty
        assert build_data.reviewed(df) == {"n": 0, "of": 1}

    def test_talk_counts_silence(self, tmp_path):
        """An item without any comment counts as zero, and reviews count like comments."""
        day = "2026-01-02"
        opened = [row("ann", "pr", "author", n, closed=day, merged=day) for n in [1, 2]]
        said = [row("bob", "pr", kind, 1) for kind in ["comment", "review"]]
        df = interactions(tmp_path, opened + said)
        assert build_data.talk_per_item(df, "pulls").tolist() == [2, 0]
        assert build_data.reviewed(df) == {"n": 1, "of": 2}


class TestPeriods:
    """Years, months and weeks."""

    @pytest.fixture
    def work(self):
        """Three commits: one on the last day, one 53 weeks before and one two years before."""
        created = [END, END - pd.Timedelta(weeks=53), END - pd.DateOffset(years=2)]
        return pd.DataFrame({"created": created, "kind": "commits"})

    def test_in_year(self, work):
        """A year includes its last moment and leaves out its first."""
        assert build_data.in_year(work, END)["created"].tolist() == [END]
        assert len(build_data.in_year(work, END, back=1)) == 1

    def test_weekly_work(self, work):
        """The last of the 52 weeks ends with the latest interaction."""
        weeks = build_data.weekly_work(work, END)
        assert len(weeks) == 52
        assert weeks[-1] == 1
        assert sum(weeks) == 1

    def test_monthly_counts(self, work):
        """Months without any work are there too."""
        start, counts = build_data.monthly_counts(work, END)
        assert start == "2024-09"
        assert len(counts["commits"]) == 25
        assert sum(counts["commits"]) == 3

    def test_monthly_counts_of_nothing(self, work):
        """A tool that we cannot follow has no months."""
        assert build_data.monthly_counts(work.iloc[:0], END) == (None, {})

    def test_per_year(self):
        """Each year counts its own people, and the last year has the same months of the year before."""
        rows = [
            ("ann", "commits", "a", "2012-03-01"),
            ("ann", "commits", "b", "2013-02-01"),
            ("bob", "commits", "b", "2013-12-01"),
            ("cem", "issues", "b", "2014-02-01"),
            (None, "commits", "b", "2014-03-01"),
        ]
        df = pd.DataFrame(rows, columns="username kind repo created".split())
        df["created"] = pd.to_datetime(df["created"])
        tools = pd.DataFrame(
            {
                "created_at": ["2010-01-01T00:00:00Z", "2013-05-01T00:00:00Z"],
                **{"2013-01": [1, None], "2013-02": [5, 7], "2014-01": [2, 3]},
            }
        )
        years = build_data.per_year(df, tools, df["created"].max())
        assert years["start"] == 2012
        assert years["contributors"] == [1, 2, 0]
        assert years["beginners"] == [1, 1, 0]
        assert years["people"] == [1, 2, 1]
        assert years["commits"] == [1, 2, 1]
        assert years["active"] == [1, 1, 1]
        assert (years["tools"], years["toolsBefore"]) == ([0, 1, 0], 1)
        assert (years["same"]["commits"], years["same"]["contributors"]) == (1, 1)
        assert years["installs"] == {
            "start": 2013,
            "values": [13, 5],
            "months": [["01", "02"], ["01", "01"]],
            "last": 5,
            "same": 1,
        }

    def test_spread(self):
        """A value on the edge of a bin belongs to the lower one."""
        result = build_data.spread(pd.Series([0.5, 1, 3, 400]), build_data.DAY_BINS)
        assert result == {"n": 4, "median": 2, "bins": [2, 1, 0, 0, 0, 1]}
        assert build_data.spread(pd.Series(dtype=float), build_data.DAY_BINS) is None


class TestPeople:
    """Who did the work, and where people are."""

    @pytest.mark.parametrize(
        ("authors", "expected"),
        [
            (["ann"] * 3, 1),
            (["ann", "bob"], 1),
            (["ann", "ann", "bob", "cem", "dee"], 2),
            (["ann", "bob", None, None], 2),
            (["ann", None, None, None], None),
            ([None], None),
            ([], None),
        ],
    )
    def test_absence_factor(self, authors, expected):
        """Count the fewest people who wrote half of the commits, if enough commits have a name."""
        commits = pd.DataFrame({"username": pd.Series(authors, dtype=object)})
        assert build_data.absence_factor(commits) == expected

    def test_count_people(self):
        """The most frequent employer comes first, and equal ones are sorted by name."""
        people = {"company": ["mit", "kth", "dtu", "kth", None], "location": "DEU"}
        result = build_data.count_people(pd.DataFrame(people | {"classification": "x"}))
        assert result["organisations"] == [["KTH", 2], ["DTU", 1], ["MIT", 1]]
        assert (result["total"], result["employed"]) == (5, 4)

    @pytest.mark.parametrize(
        ("found", "written", "expected"),
        [
            ("NER", "Lagos, Nigeria", "NGA"),
            ("JEY", "New Jersey", "USA"),
            ("GEO", "Atlanta, GA", "USA"),
            ("GEO", "Tbilisi, Georgia", "GEO"),
            ("ATA", "Antarctica", None),
            ("not found", "Nigeria", None),
        ],
    )
    def test_correct_places(self, found, written, expected):
        """A country whose name hides in a longer name is corrected, and nothing else."""
        result = build_data.correct_places(pd.Series([found]), pd.Series([written]))
        assert build_data.clean(result[0]) == expected

    def test_related_tools(self):
        """Tools are related if at least five people follow both."""
        users = pd.DataFrame(
            [(f"user{i}", repo) for i in range(6) for repo in ["a", "b"]]
            + [("user0", "c"), ("user1", "elsewhere")],
            columns=["username", "repos"],
        )
        related = build_data.related_tools(
            users, {"a": "tool-a", "b": "tool-b", "c": "tool-c"}
        )
        assert related == {
            "tool-a": [["tool-b", 6]],
            "tool-b": [["tool-a", 6]],
            "tool-c": [],
        }


class TestHistory:
    """The list of everything that happened on a repository, and the script that counts it."""

    @pytest.fixture
    def lists(self, tmp_path):
        """A repository with a merged pull request, an open issue and a rejected offer of a bot."""
        merged = "2026-01-03 06:00"
        rows = [
            row("ann", "pr", "author", 7, closed=merged, merged=merged),
            row("bob", "issue", "author", 7, day=2),
            row("bob", "pr", "review", 7, day=2),
            row("cem@home.org", "commit", "default_branch", day=4),
            row("dee", "stargazer", day=5),
            row("my-bot", "pr", "author", 8, closed="2026-01-07", day=6),
        ]
        df = interactions(tmp_path, rows)
        return build_data.history(df, pd.Series({"ann": "mit"}))

    def test_history(self, lists):
        """It says when, what, who and on which item, and shows no email address and no name of a star."""
        assert lists == {
            "start": "2026-01-01",
            "known": build_data.LAST_FULL,
            "people": [["ann", 1, "MIT"], ["bob", 1], ["cem@…", 0], ["my-bot", 2]],
            "day": [0, 1, 0, 2, 1, 1],
            "kind": [1, *lists["kind"][1:3], 0, 5, 1],
            "who": [0, 1, 1, 2, -1, 3],
            "item": [0, *lists["item"][1:3], -1, -1, 2],
            "ended": [[2, 54 * 3600], None, [6]],
        }
        # The issue and the review began at the same moment.
        assert set(zip(lists["kind"][1:3], lists["item"][1:3])) == {(2, 1), (4, 0)}

    def test_history_of_nothing(self, tmp_path):
        """A tool that we cannot follow has no history."""
        df = interactions(tmp_path, [row("ann", "fork")])
        assert build_data.history(df[:0], pd.Series()) is None

    def test_summary(self, browser, lists):
        """The browser counts bots only if somebody wants to see them."""
        function = """(lists) => [false, true].map((bots) => {
          const h = js.read(lists), days = js.cut('2026-01-01', '2026-01-07', 'day');
          const { people, employers, merge, reviewed } = js.summary(h, '2026-01-01', '2026-01-06', bots);
          return {
            people: people.map(({ key, values }) => [key.name, ...values]),
            employers: employers.map(({ key }) => key),
            open: js.stillOpen(h, 'pulls', days, bots),
            stars: js.count(h, ['stars'], days, bots),
            merge, reviewed,
          };
        })"""
        without, with_bots = browser(function, lists)
        assert without == {
            "people": [["bob", 0, 0, 1, 1], ["ann", 0, 1, 0, 0], ["cem@…", 1, 0, 0, 0]],
            "employers": ["MIT"],
            "open": [1, 1, 0, 0, 0, 0, 0],
            "stars": {"added": [0, 0, 0, 0, 1, 1, 1], "each": [0, 0, 0, 0, 1, 0, 0]},
            "merge": {"n": 1, "median": 2.25, "bins": [0, 1, 0, 0, 0, 0]},
            "reviewed": {"n": 1, "of": 1},
        }
        assert with_bots == without | {
            "people": [*without["people"], ["my-bot", 0, 1, 0, 0]],
            "open": [1, 1, 0, 0, 0, 1, 0],
            "reviewed": {"n": 1, "of": 2},
        }

    @pytest.mark.parametrize(
        ("unit", "expected"),
        [
            ("day", [["12-30", "12-30", True], ["12-31", "12-31", True]]),
            ("week", [["12-30", "01-05", True], ["01-06", "01-12", True]]),
            ("month", [["12-30", "12-31", False], ["01-01", "01-12", False]]),
            ("year", [["12-30", "12-31", False], ["01-01", "01-12", False]]),
        ],
    )
    def test_cut(self, browser, unit, expected):
        """A period is cut into units, and those at its ends may not be whole."""
        units = browser(
            "(...args) => js.cut(...args)", "2025-12-30", "2026-01-12", unit
        )
        short = [[u["first"][5:], u["last"][5:], u["whole"]] for u in units]
        assert short[:2] == expected
        assert len(units) == (14 if unit == "day" else 2)

    def test_years_before(self, browser):
        """The year before a leap day ends on the last day of February."""
        days = browser(
            "(days) => days.map((d) => js.yearsBefore(d, 1))",
            ["2024-02-29", "2026-09-26"],
        )
        assert days == ["2023-02-28", "2025-09-26"]


@pytest.fixture(scope="module")
def built():
    """Build everything once."""
    return build_data.build()


@pytest.fixture(scope="module")
def tools(built):
    """The summaries of all tools, by address."""
    return {tool["slug"]: tool for tool in built[0]["tools"]}


@pytest.fixture(scope="module")
def details(built):
    """The details of all tools, by address."""
    return built[1]


@pytest.fixture(scope="module")
def events(details):
    """The histories of all tools, read back into one row per interaction."""
    tables = []
    for slug, history in (
        (k, d["history"]) for k, d in details.items() if d["history"]
    ):
        bots = [person[1] == 2 for person in history["people"]] + [False]
        table = {
            "tool": slug,
            "day": pd.Timestamp(history["start"])
            + pd.to_timedelta(np.cumsum(history["day"]), "D"),
            "kind": [build_data.KINDS[kind] for kind in history["kind"]],
            "bot": [bots[who] for who in history["who"]],
        }
        tables.append(pd.DataFrame(table))
    return pd.concat(tables)


@pytest.fixture(scope="module")
def everything():
    """All interactions in the CSV file."""
    return build_data.load_interactions()


@pytest.fixture(scope="module")
def old_table():
    """The table on the main page of the Streamlit site."""
    page = load_module_from_file(
        WEBSITE_DIR / "⚡️_Tool_Repository_Metrics.py", "old_main_page"
    )
    table = page.create_vis_table(INVENTORY_DIR, USER_STATS_DIR)
    return table.set_axis(table.index.map(build_data.slugify))


class TestFiles:
    """The real files agree with the CSV files and with each other."""

    def test_everything_is_json(self, built):
        """No missing value is left that JSON cannot store."""
        assert json.dumps(built, allow_nan=False)

    def test_date_of_the_numbers(self, built, tools):
        """No tool changed after the day on which the numbers were collected."""
        assert max(tool["updated"] for tool in tools.values()) <= built[0]["updated"]

    def test_every_tool_is_there_once(self, tools, details):
        """Every tool with statistics has a summary and details."""
        stats = pd.read_csv(INVENTORY_DIR / "stats.csv", index_col="id")
        assert len(tools) == len(stats)
        assert tools.keys() == details.keys()
        assert all(re.fullmatch(r"[a-z\d-]+", slug) for slug in tools)  # A file name.

    def test_every_listed_tool_is_explained(self, built, tools):
        """Each tool on our lists is either shown or left out for a reason."""
        listed = pd.read_csv(INVENTORY_DIR / "tools.csv")["id"].nunique()
        left_out = built[0]["ecosystem"]["leftOut"]
        assert len(tools) + len(left_out) == listed
        assert {row[1] for row in left_out} <= {"byHand", "noCode", "noData", "same"}
        assert all(row[3] is None or row[3] in tools for row in left_out)

    def test_email_addresses_stay_private(self, built):
        """No part of the website shows a full email address."""
        text = json.dumps(built, ensure_ascii=False)
        assert not re.findall(r"[\w.+-]+@\w[\w-]*\.\w+", text)

    def test_names_in_commits_are_logins(self, everything):
        """We link names to profiles, so they must be logins. In git, anybody can write any name, also with a space."""
        commits = everything[everything["kind"] == "commits"]
        names = commits.loc[commits["repo"].str.startswith("gh:"), "username"].dropna()
        assert not names.str.contains(r"[\s@]").any()

    def test_links_open_web_pages(self, tools):
        """No address can run a script."""
        for tool in tools.values():
            links = [tool["url"], tool["repo"], tool["home"], tool["docs"]]
            links += tool["packages"].values()
            assert all(
                x is None or x.startswith(("https://", "http://")) for x in links
            )

    def test_most_packages_are_checked(self, tools):
        """Most packages come with a command, and it installs the package that we link to."""
        pages = {
            "PyPI": "https://pypi.org/project/",
            "conda": "https://anaconda.org/conda-forge/",
            "JuliaHub": "https://juliahub.com/ui/Packages/General/",
        }
        found = [(t, i) for t in tools.values() for i in pages if i in t["packages"]]
        checked = [(t, i) for t, i in found if i in t["install"]]
        assert len(checked) > 0.8 * len(found)
        for tool, index in checked:
            name = tool["install"][index]
            assert re.fullmatch(r"[\w.-]+", name)
            assert tool["packages"][index].rstrip("/") == pages[index] + name

    def test_the_year_adds_up(self, built, tools):
        """The tools together did as much as the ecosystem."""
        year = built[0]["ecosystem"]["year"]
        for kind in build_data.KINDS:
            assert sum(tool["year"][kind] for tool in tools.values()) == year[kind]

    def test_the_years_add_up(self, built, events):
        """The tools together did as much in each year as the ecosystem."""
        years, people = built[0]["ecosystem"]["years"], events[~events["bot"]]
        table = pd.crosstab(people["day"].dt.year, people["kind"])
        for kind in build_data.KINDS:
            assert table.loc[years["start"] :, kind].tolist() == years[kind]

    def test_the_browser_agrees(self, browser, built, tools, details):
        """The charts of each tool, which the browser counts, have the same numbers as the rest of the site."""
        function = """(tools, end, kinds) => tools.map((lists) => {
          if (!lists) return null;
          const h = js.read(lists), all = js.summary(h, h.start, end);
          const years = [0, 1].map((n) => ({ first: js.addDays(js.yearsBefore(end, n + 1), 1), last: js.yearsBefore(end, n) }));
          return {
            years: years.map((year) => Object.fromEntries(kinds.map((kind) => [kind, js.count(h, [kind], [year]).each[0]]))),
            people: years.map(({ first, last }) => js.summary(h, first, last).people.length),
            days: [all.merge, all.close].map((p) => (p?.n >= 5 ? p.median : null)),
          };
        })"""
        lists = [details[slug]["history"] for slug in tools]
        counted = browser(function, lists, built[0]["end"], build_data.KINDS)
        for tool, own in zip(tools.values(), counted):
            assert tool["tracked"] == (own is not None)
            if own:
                assert own["years"] == [tool["year"], tool["before"]]
                assert own["people"] == [tool["people"], tool["peopleBefore"]]
                assert own["days"] == pytest.approx(
                    [tool["mergeDays"], tool["closeDays"]], abs=1e-3
                )

    @pytest.mark.parametrize("slug", ["pypsa", "mosaik"])
    @pytest.mark.parametrize("bots", [False, True])
    def test_any_period(self, browser, everything, tools, details, slug, bots):
        """A period that somebody chooses has the numbers of the CSV file, with and without bots."""
        first, last = "2023-11-08", "2025-03-19"
        function = """(lists, from, to, bots, kinds) => {
          const h = js.read(lists), weeks = js.cut(from, to, 'week'), { people, ...more } = js.summary(h, from, to, bots);
          return {
            ends: weeks.map((week) => week.last),
            weeks: Object.fromEntries(kinds.map((kind) => [kind, js.count(h, [kind], weeks, bots).each])),
            open: Object.fromEntries(['pulls', 'issues'].map((kind) => [kind, js.stillOpen(h, kind, weeks, bots)])),
            people: people.map(({ values }) => values.reduce((a, b) => a + b)),
            more,
          };
        }"""
        new = browser(
            function, details[slug]["history"], first, last, bots, build_data.KINDS
        )
        own = everything[everything["repo"] == build_data.repo_key(tools[slug]["url"])]
        own = own[bots | ~own["bot"]]
        days = own["created"].dt.normalize()
        period = own[days.between(first, last)]
        week = (pd.Timestamp(last) - days[period.index]).dt.days // 7
        weeks = pd.crosstab(week, period["kind"]).reindex(
            index=range(len(new["ends"]) - 1, -1, -1),
            columns=build_data.KINDS,
            fill_value=0,
        )
        assert new["weeks"] == weeks.to_dict("list")
        for kind, still_open in new["open"].items():
            items = own[own["kind"] == kind]
            assert still_open == [
                sum(items["created"].dt.normalize() <= end)
                - sum(items["closed_at"].dt.normalize() <= end)
                for end in new["ends"]
            ]
        work = period[period["kind"].isin(build_data.WORK)]
        assert new["people"] == work["username"].value_counts().tolist()
        old = build_data.handling(period)
        assert new["more"]["reviewed"] == old.pop("reviewed")
        for key, numbers in old.items():
            median = pytest.approx(numbers["median"], abs=0.051)
            assert new["more"][key] == numbers | {"median": median}

    @pytest.mark.parametrize(
        ("column", "key", "scale"),
        [
            ("Stars", "stars", 1),
            ("Contributors", "contributors", 1),
            ("Active Maintainers", "maintainers", 1),
            ("DDS", "shared", 100),
            ("Forks", "forks", 1),
            ("Dependents", "dependents", 1),
            ("1 Month Downloads", "downloads", 1),
            ("OSSF Score", "security", 1),
        ],
    )
    def test_same_numbers_as_streamlit(self, old_table, tools, column, key, scale):
        """The measures equal those in the table of the Streamlit site, also where they are missing."""
        new = pd.Series({slug: tool[key] for slug, tool in tools.items()}, dtype=float)
        pd.testing.assert_series_equal(
            old_table[column].astype(float).sort_index(),
            new.mul(scale).sort_index(),
            check_names=False,
            atol=1e-3,
        )

    @pytest.mark.parametrize("column", ["Created", "Updated"])
    def test_same_dates_as_streamlit(self, old_table, tools, column):
        """The dates equal those in the table of the Streamlit site."""
        old = old_table[column].dt.strftime("%Y-%m-%d").to_dict()
        assert old == {slug: tool[column.lower()] for slug, tool in tools.items()}

    def test_same_history_as_streamlit(self, tools, events):
        """Stars and forks per day equal those on the deep-dive page, tool by tool, also with bots."""
        page = load_module_from_file(
            WEBSITE_DIR / "pages" / "🔍_Tool_Deep_Dive.py", "old_deep_dive"
        )
        df = page.load_repo_interactions()
        people = page.util.exclude_bot_interactions(df)
        for slug in ["pypsa", "calliope", "powsybl"]:
            repo = page.url_to_repo(tools[slug]["url"])
            for bots, rows in {False: people, True: df}.items():
                own = page.filter_interactions_by_repo(rows, repo)
                old = page.get_totals(own, "created", "1D")
                new = events[(events["tool"] == slug) & (bots | ~events["bot"])]
                for column, kind in [
                    ("Total Stars", "stars"),
                    ("Total Forks", "forks"),
                ]:
                    days = new.loc[new["kind"] == kind, "day"].value_counts()
                    assert days.to_dict() == old[column][old[column] > 0].to_dict()
