# SPDX-FileCopyrightText: openmod-tracker contributors
#
# SPDX-License-Identifier: MIT

"""Test the script that turns the CSV files into the JSON files of the website.

The first part checks each step on a few rows made for the purpose.
The second part builds the real files and compares them with the CSV files and with the Streamlit pages.
"""

import json
import re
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


def row(name, interaction, subtype=None, number=None, closed=None, merged=None):
    """Describe something that a person did on the first day of 2026."""
    created = "2026-01-01"
    return (name, interaction, subtype, number, created, closed, merged, "gh:a/b")


def interactions(tmp_path: Path, rows: list[tuple]) -> pd.DataFrame:
    """Store rows the way the user analysis does and load them again."""
    path = tmp_path / "repo_interactions.csv"
    pd.DataFrame(rows, columns=COLUMNS).to_csv(path, index=False)
    return build_data.load_interactions(path)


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
    def test_bots_are_left_out(self, tmp_path, name):
        """Work by software is not work by people."""
        rows = [row(user, "pr", "comment", 1) for user in ["ann", name]]
        assert interactions(tmp_path, rows)["username"].tolist() == ["ann"]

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

    @pytest.mark.parametrize(("repo", "known"), [("gh:a/b", 2), ("gl:a/b", 5)])
    def test_still_open(self, repo, known):
        """An item is open from the month in which it began until the month in which somebody closed it."""
        opened = pd.to_datetime(["2026-04-30", "2026-05-02", "2026-07-01"])
        closed = pd.to_datetime([None, "2026-07-31", None])
        items = {"kind": "issues", "created": opened, "closed_at": closed}
        end = pd.Timestamp("2026-08-15")
        result = build_data.still_open(pd.DataFrame(items | {"repo": repo}), end)
        assert result == {"issues": [1, 2, 2, 2, 2], "known": known}

    def test_still_open_without_items(self, work):
        """A repository without issues and pull requests has no such numbers."""
        assert build_data.still_open(work, END) is None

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

    def test_top_people(self):
        """People are sorted by everything they did, then by name."""
        work = pd.DataFrame(
            {
                "username": ["bob", "bob", "ann", "ann", "cem"],
                "kind": ["commits", "reviews", "comments", "reviews", "issues"],
            }
        )
        assert build_data.top_people(work) == [
            ["ann", 0, 0, 0, 2],
            ["bob", 1, 0, 0, 1],
            ["cem", 0, 0, 1, 0],
        ]

    def test_top_people_without_account(self):
        """A commit without an account shows the start of the email address only."""
        work = pd.DataFrame({"username": ["ann@home.org", "ann"], "kind": "commits"})
        assert build_data.top_people(work) == [
            ["ann", 1, 0, 0, 0],
            ["ann@…", 1, 0, 0, 0],
        ]

    def test_top_organisations(self):
        """Organisations are sorted by the work of their people, then by name."""
        names = ["ann", "bob", "cem", "cem", "dee"]
        work = pd.DataFrame({"username": names, "kind": "commits"})
        companies = pd.Series({"ann": "mit", "bob": "mit", "cem": "dtu", "eve": "kth"})
        assert build_data.top_organisations(work, companies) == [
            ["DTU", 1, 2, 0, 0, 0],
            ["MIT", 2, 2, 0, 0, 0],
        ]
        assert build_data.top_organisations(work[4:], companies) == []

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
    return {slug: detail for part in built[1] for slug, detail in part.items()}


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

    def test_parts(self, built):
        """The summary says in which file the details are."""
        site, parts = built
        assert all(tool["slug"] in parts[tool["part"]] for tool in site["tools"])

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
        for kind in [*build_data.WORK, "stars", "forks"]:
            assert sum(tool["year"][kind] for tool in tools.values()) == year[kind]

    def test_the_years_add_up(self, built, details):
        """The tools together did as much in each year as the ecosystem."""
        years = built[0]["ecosystem"]["years"]
        for kind in [*build_data.WORK, "stars", "forks"]:
            own = [tool["monthly"] for tool in details.values()]
            months = [
                pd.Series(m[kind], pd.period_range(m["start"], None, len(m[kind]), "M"))
                for m in own
                if kind in m
            ]
            total = pd.concat(months).groupby(lambda month: month.year).sum()
            assert total.loc[years["start"] :].tolist() == years[kind]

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

    def test_same_history_as_streamlit(self, tools, details):
        """Stars and forks per month equal those on the deep-dive page, tool by tool."""
        page = load_module_from_file(
            WEBSITE_DIR / "pages" / "🔍_Tool_Deep_Dive.py", "old_deep_dive"
        )
        df = page.util.exclude_bot_interactions(page.load_repo_interactions())
        for slug in ["pypsa", "calliope", "powsybl"]:
            own = page.filter_interactions_by_repo(
                df, page.url_to_repo(tools[slug]["url"])
            )
            old = page.get_totals(own, "created", "1ME")
            for column, key in {"Total Stars": "stars", "Total Forks": "forks"}.items():
                new = details[slug]["monthly"][key]
                assert np.trim_zeros(
                    old[column].fillna(0).astype(int).tolist()
                ) == np.trim_zeros(new)
