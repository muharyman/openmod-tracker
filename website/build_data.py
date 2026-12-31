# SPDX-FileCopyrightText: openmod-tracker contributors
#
# SPDX-License-Identifier: MIT

# /// script
# requires-python = ">=3.12,<3.15"
# dependencies = ["click", "pandas==2.3.3"]
# ///

"""Turn the inventory and user analysis CSV files into the JSON files the website reads.

This script is the only place that knows the layout of the back-end output.
It reads the CSV files, never writes to them, and stores in `website/public/data`:

- `site.json`: one summary per tool and the figures for the whole ecosystem, read on every page.
- `tool-<slug>.json`: everything that happened on the repository of one tool, read when its page is opened.

These files are not in git. Every deployment makes them again. To open the website on your own computer:

    uv run website/build_data.py
    python -m http.server -d website/public
"""

import json
import math
import re
from pathlib import Path
from urllib.parse import urlparse

import click
import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
INVENTORY_DIR = ROOT / "inventory" / "output"
USER_DIR = ROOT / "user_analysis" / "output"

#: Accounts that belong to software, not to people.
BOTS = (
    r"-bot|\[bot\]|actions|dependabot|JuliaTagBot|pudlbot|codebot|renovate|sonarqube|codecov|coveralls|"
    "pre-commit-ci|pull-request-size|copilot|github-advanced-security|coderabbitai"
)
LICENCE_GROUPS = {
    "permissive": "apache-2.0 bsd-2-clause bsd-3-clause bsd-3-clause-clear cc0-1.0 cc-by-4.0 mit",
    "copyleft": "agpl-3.0 epl-2.0 eupl-1.2 gpl-2.0 gpl-3.0 gpl-3.0+ lgpl-2.1 lgpl-3.0 mpl-2.0",
}
#: Languages that only run with software you have to pay for.
PAID_LANGUAGES = ["GAMS", "MATLAB", "JetBrains MPS", "PowerBuilder", "AMPL"]

#: Kinds of work on a repository, in the order the website shows them.
WORK = ["commits", "pulls", "issues", "comments", "reviews"]
#: Everything that we count, in the order that `history` and `website/public/js/history.js` share.
KINDS = [*WORK, "stars", "forks"]
#: Upper edges, in days, of the bins for the time it takes to merge or close something.
DAY_BINS = [1, 7, 30, 90, 365, np.inf]
#: Upper edges of the bins for the number of comments and reviews an item receives.
TALK_BINS = [0, 2, 5, 10, 20, np.inf]
#: The first calendar year in the numbers per year.
FIRST_YEAR = 2012
#: The day on which the user analysis read all repositories on GitHub in full. Since then it only adds new issues and
#: pull requests, so older ones that were closed stay open.
LAST_FULL = "2026-05-28"

#: Free text that people put in the company field, but that does not name an organisation.
NOT_ORGANISATIONS = (
    "china,freelance,freelancer,home,independent,independent consultant,n/a,none,personal,private,self,"
    "self employed,self-employed,student"
).split(",")
#: Other spellings of an organisation that is already listed under another name.
SAME_ORGANISATION = {
    "georgia tech": "georgia institute of technology",
    "imperialcollegelondon": "imperial college london",
    "ncepu": "north china electric power university",
    "quintel": "quintel intelligence",
    "rheinisch westfalische technische hochschule aachen": "rwth aachen university",
    "sjtu": "shanghai jiao tong university",
    "technical university of berlin": "technische universitat berlin",
    "technical university of munich": "technische universitat munchen",
    "tu wien": "technische universitat wien",
}
#: The user analysis looks for country names inside longer names, which puts Nigeria in Niger.
#: These places are read again from what people wrote themselves.
PLACES = {
    "atlanta": "USA",
    "indiana": "USA",
    "new jersey": "USA",
    "new mexico": "USA",
    "nigeria": "NGA",
    "romania": "ROU",
}
#: The back-end stores organisation names in lower case and without accents.
ORGANISATION_NAMES = {
    "eth zurich": "ETH Zürich",
    "ecole polytechnique federale de lausanne": "EPFL",
    "fh-aachen": "FH Aachen",
    "grid-x": "gridX",
    "juliacomputing": "Julia Computing",
    "nvidia": "NVIDIA",
    "reseau de transport d'electricite": "RTE",
    "technische universitat berlin": "Technische Universität Berlin",
    "technische universitat munchen": "Technische Universität München",
    "technische universitat wien": "Technische Universität Wien",
    "uclouvain": "UCLouvain",
    "university of liege": "University of Liège",
}
SMALL_WORDS = "and at de der di du et for für in la le of on the und".split()
ACRONYMS = (
    "a&m ag ait asa aws bv cea cgi cnrs csiro diw dlr dnv dtu eifer enea entso-e epri era eth fau "
    "fzj gmbh gsi ibm iea ieg iee iiasa iit inc. irena kaist kit kth ku lbnl mit nasa ncepu nit nrel ntnu "
    "ntua oecd pik psi rmi rte rwth sgcc sjtu tno tu tuhh ucl ucla ucsd uk un us usa ustc vtt"
).split()


def read(name: str) -> pd.DataFrame:
    """Load a file of the inventory with one row per tool."""
    return pd.read_csv(INVENTORY_DIR / f"{name}.csv", index_col="id")


def repo_key(url: str) -> str:
    """Convert a repository URL to the `gh:owner/repo` key used in the user analysis output."""
    return re.sub(r"^https://git(hub|lab)\.com/", lambda m: f"g{m[1][0]}:", url.lower())


def slugify(tool_id: str) -> str:
    """Convert a tool ID to the name used in web addresses: letters, digits and single hyphens."""
    return re.sub(r"[^a-z0-9]+", "-", tool_id.lower()).strip("-")


def clean(value):
    """Convert pandas and numpy values to what JSON can store; missing becomes None."""
    if isinstance(value, np.generic):
        value = value.item()
    if value is pd.NaT or (isinstance(value, float) and math.isnan(value)):
        return None
    if isinstance(value, float):
        return int(value) if value.is_integer() else round(value, 6)
    return value


def organisation_name(name: str) -> str:
    """Give an organisation, stored in lower case, the capitals a reader expects."""
    if name in ORGANISATION_NAMES:
        return ORGANISATION_NAMES[name]
    words = []
    for i, word in enumerate(str(name).split()):
        if word.strip("(),") in ACRONYMS:
            words.append(word.upper())
        elif i and word in SMALL_WORDS:
            words.append(word)
        else:
            words.append(re.sub(r"^(\W*)(\w)", lambda m: m[1] + m[2].upper(), word))
    return " ".join(words)


def first_text(series: pd.Series) -> str | None:
    """Return the first text that is not empty, as one line."""
    for text in series.dropna():
        if text := " ".join(str(text).split()):
            return text
    return None


def shorten(text: str | None, limit: int = 260) -> str | None:
    """Cut a description at the end of a sentence, or of a word if the first sentence is too long."""
    if not text or len(text) <= limit:
        return text
    head = text[: limit + 1]
    stop = max(head.rfind(". "), head.rfind("! "))
    if stop > 60:
        return head[: stop + 1]
    return head[: head.rfind(" ")].rstrip(",;:-") + "…"


def licence_group(licence: str | None) -> str:
    """Put a licence in the group that says what it asks of the people who use it."""
    if licence is None:
        return "none"
    for group, licences in LICENCE_GROUPS.items():
        if licence in licences.split():
            return group
    return "other"


def load_interactions(path: Path = USER_DIR / "repo_interactions.csv") -> pd.DataFrame:
    """Load everything that people and bots did on the repositories, once each.

    Args:
        path: Path to the interactions CSV.

    Returns:
        One row per interaction, without repeated rows, with the columns `username`, `bot`, `kind`,
        `item` (`pr` or `issue`), `number`, `created`, `done` (merged or closed), `closed_at` (closed or
        merged) and `repo`.
    """
    df = pd.read_csv(
        path,
        dtype={"username": "string", "repo": "string"},
        parse_dates=["created", "closed", "merged"],
    ).drop_duplicates()
    df["repo"] = df["repo"].str.lower()
    # Commits whose author has no account have no username. They are still commits.
    named = df["username"].notna() | (df["interaction"] == "commit")
    df = df[named].copy()
    df["bot"] = df["username"].str.contains(BOTS, case=False, na=False).astype(bool)

    kind = pd.Series(pd.NA, index=df.index, dtype="string")
    author = df["subtype"] == "author"
    kind[df["interaction"] == "commit"] = "commits"
    kind[(df["interaction"] == "pr") & author] = "pulls"
    kind[(df["interaction"] == "issue") & author] = "issues"
    kind[df["subtype"] == "comment"] = "comments"
    kind[df["subtype"] == "review"] = "reviews"
    kind[df["interaction"] == "stargazer"] = "stars"
    kind[df["interaction"] == "fork"] = "forks"
    df["kind"] = kind
    df["item"] = df["interaction"]
    df["done"] = df["merged"].where(df["interaction"] == "pr", df["closed"])
    df["closed_at"] = df["merged"].fillna(df["closed"])
    df = df[df["kind"].notna()]

    # A pull request or issue appears once per state it was seen in. Keep the latest state.
    is_item = df["kind"].isin(["pulls", "issues"])
    items = (
        df[is_item]
        .sort_values(["closed_at", "created"], na_position="first")
        .drop_duplicates(["repo", "kind", "number"], keep="last")
    )
    columns = "username bot kind item number created done closed_at repo".split()
    return (
        pd.concat([df[~is_item], items])[columns]
        # Plain objects are faster to group than the string type.
        .astype({"username": object, "kind": object, "item": object, "repo": object})
        .sort_values("created")
        .reset_index(drop=True)
    )


def in_year(df: pd.DataFrame, end: pd.Timestamp, back: int = 0) -> pd.DataFrame:
    """Select the 12 months up to `end`, or the 12 months that lie `back` years before that."""
    stop = end - pd.DateOffset(years=back)
    return df[(df["created"] > stop - pd.DateOffset(years=1)) & (df["created"] <= stop)]


def install_months(names: pd.Index) -> list[str]:
    """Select the columns that hold the installs of one month, such as `2026-06`, oldest first."""
    return sorted(name for name in names if re.fullmatch(r"\d{4}-\d{2}", str(name)))


def weekly_work(work: pd.DataFrame, end: pd.Timestamp) -> list[int]:
    """Count the work in each of the 52 weeks up to `end`, oldest first."""
    age = (end - work["created"]).dt.total_seconds() // (7 * 24 * 3600)
    counts = age[(age >= 0) & (age < 52)].astype(int).value_counts()
    return counts.reindex(range(51, -1, -1), fill_value=0).tolist()


def monthly_counts(
    df: pd.DataFrame, end: pd.Timestamp
) -> tuple[str | None, dict[str, list[int]]]:
    """Count each kind of interaction per calendar month since the first one."""
    if df.empty:
        return None, {}
    month = df["created"].dt.to_period("M")
    months = pd.period_range(month.min(), end.to_period("M"), freq="M")
    table = df.groupby([month, "kind"]).size().unstack(fill_value=0).reindex(months)
    table = table.fillna(0).astype(int)
    return str(months[0]), {kind: table[kind].tolist() for kind in table.columns}


def spread(values: pd.Series, edges: list[float]) -> dict | None:
    """Summarise values as their number, their median and a count per bin."""
    if values.empty:
        return None
    bins = np.searchsorted(edges, values.to_numpy(), side="left")
    return {
        "n": len(values),
        "median": clean(round(float(values.median()), 1)),
        "bins": np.bincount(bins, minlength=len(edges)).tolist(),
    }


def days_open(items: pd.DataFrame, kind: str) -> pd.Series:
    """Return the days between opening and merging a pull request, or closing an issue."""
    done = items[(items["kind"] == kind) & items["done"].notna()]
    return (done["done"] - done["created"]).dt.total_seconds() / (24 * 3600)


def talk_per_item(df: pd.DataFrame, kind: str) -> pd.Series:
    """Count the comments and reviews each pull request or issue received, zero included."""
    items = df[df["kind"] == kind]
    talk = df[
        df["kind"].isin(["comments", "reviews"])
        & (df["item"] == {"pulls": "pr", "issues": "issue"}[kind])
    ]
    counts = talk.groupby(["repo", "number"]).size()
    return counts.reindex(pd.MultiIndex.from_frame(items[["repo", "number"]])).fillna(0)


def reviewed(df: pd.DataFrame) -> dict | None:
    """Count the finished pull requests, and those that someone reviewed."""
    closed = df[(df["kind"] == "pulls") & df["closed_at"].notna()]
    if closed.empty:
        return None
    keys = pd.MultiIndex.from_frame(closed[["repo", "number"]])
    reviews = df[df["kind"] == "reviews"]
    seen = keys.isin(pd.MultiIndex.from_frame(reviews[["repo", "number"]]))
    return {"n": int(seen.sum()), "of": len(closed)}


def absence_factor(commits: pd.DataFrame) -> int | None:
    """Count the fewest people who together wrote half of the commits.

    This is the contributor absence factor of CHAOSS, also known as the bus factor.
    Commits without a username count towards the total only. If most have none, nobody can tell.
    """
    share = commits["username"].value_counts().cumsum() / max(1, len(commits))
    return int((share < 0.5).sum()) + 1 if (share >= 0.5).any() else None


def count_kinds(df: pd.DataFrame) -> dict[str, int]:
    """Count the interactions of each kind."""
    counts = df["kind"].value_counts()
    return {kind: int(counts.get(kind, 0)) for kind in KINDS}


def history(
    df: pd.DataFrame, companies: pd.Series, accounts: dict[str, set]
) -> dict | None:
    """List everything that happened on one repository, so that the browser can count any period.

    Args:
        df: Interactions with the repository, also those of bots, oldest first.
        companies: Employer of each person.
        accounts: The names that are certainly those of an account, for `gh` and for `gl`.

    Returns:
        Four lists with one entry per interaction: `day` (days since the entry before), `kind` (its place in
        `KINDS`), `who` (its place in `people`) and `item` (its place in `ended`), or -1 if there is none.
        `people` holds the name, 2 for a bot, 1 for an account or 0 for others, and the employer if we know it.
        `ended` says for each pull request and issue on which day it was closed, and after how many seconds. It
        leaves out the seconds if nobody merged the pull request, and is None if the item is still open.
        `known` is the last day on which we saw every closing, or None if we see all of them.
    """
    if df.empty:
        return None
    host, start = df["repo"].iloc[0][:2], df["created"].iloc[0].normalize()

    def days(times: pd.Series) -> pd.Series:
        return (times.dt.normalize() - start).dt.days

    # Nobody needs to know who gave a star.
    names = df["username"].where(df["bot"] | df["kind"].isin(WORK))
    who, people = pd.factorize(names, sort=True)
    bots = set(names[df["bot"]])
    types = [2 if name in bots else int(name in accounts[host]) for name in people]
    items = df[df["kind"].isin(["pulls", "issues"])]
    places = pd.MultiIndex.from_frame(items[["item", "number"]])
    took = (items["done"] - items["created"]).dt.total_seconds()
    return {
        "start": str(start.date()),
        "known": LAST_FULL if host == "gh" else None,
        "people": [
            # Commits without an account may come with an email address, which is nobody's business here.
            [re.sub("@.*", "@…", name), kind]
            + ([] if pd.isna(company) else [organisation_name(company)])
            for name, kind, company in zip(people, types, companies.reindex(people))
        ],
        "day": days(df["created"]).diff().fillna(0).astype(int).tolist(),
        "kind": df["kind"].map(KINDS.index).tolist(),
        "who": who.tolist(),
        "item": places.get_indexer(
            pd.MultiIndex.from_frame(df[["item", "number"]])
        ).tolist(),
        "ended": [
            [int(v) for v in pair if pd.notna(v)] or None
            for pair in zip(days(items["closed_at"]), took)
        ],
    }


def handling(df: pd.DataFrame) -> dict:
    """Describe how long pull requests and issues stayed open and what people said about them."""
    return {
        "merge": spread(days_open(df, "pulls"), DAY_BINS),
        "close": spread(days_open(df, "issues"), DAY_BINS),
        "pullTalk": spread(talk_per_item(df, "pulls"), TALK_BINS),
        "issueTalk": spread(talk_per_item(df, "issues"), TALK_BINS),
        "reviewed": reviewed(df),
    }


def load_users() -> pd.DataFrame:
    """Load the people who used or worked on a tool, with only the organisations and places that are known."""
    df = pd.read_csv(USER_DIR / "user_classifications.csv")
    df["repos"] = df["repos"].fillna("").str.lower().str.split(",")
    written = pd.read_csv(USER_DIR / "user_details.csv", index_col=0)["location"]
    written = written[~written.index.duplicated()].reindex(df["username"])
    df["location"] = correct_places(
        df["location"], pd.Series(written.to_numpy(), index=df.index)
    )
    company = df["company"].str.lower().replace(SAME_ORGANISATION)
    df["company"] = company.where(~company.isin(NOT_ORGANISATIONS))
    # One person is tagged as two types. Count that person once, under the first.
    df["classification"] = df["classification"].fillna("unknown").str.split(",").str[0]
    return df


def correct_places(countries: pd.Series, written: pd.Series) -> pd.Series:
    """Correct the country of people whose own words name another one.

    Args:
        countries: ISO 3166 alpha-3 code of each person, as found by the user analysis.
        written: Location as each person wrote it, with the same index.
    """
    result = countries.where(~countries.isin(["not found", "ATA"]))
    for place, country in PLACES.items():
        named = written.str.contains(rf"\b{place}\b", case=False, na=False)
        result = result.mask(named & result.notna(), country)
    return result


def frequent(values: pd.Series) -> dict:
    """Count each value, the most frequent first and equal ones by name, on every computer the same."""
    counts = values.value_counts().sort_index()
    return counts.sort_values(ascending=False, kind="stable").to_dict()


def count_people(users: pd.DataFrame) -> dict:
    """Count people by type, country and organisation."""
    companies = frequent(users["company"])
    return {
        "total": len(users),
        "types": frequent(users["classification"]),
        "located": int(users["location"].notna().sum()),
        "countries": frequent(users["location"]),
        "employed": sum(companies.values()),
        "organisations": [
            [organisation_name(name), n] for name, n in list(companies.items())[:15]
        ],
    }


def related_tools(by_repo: pd.DataFrame, repos: dict[str, str]) -> dict[str, list]:
    """Find, for each tool, the tools that are followed by the same people.

    Args:
        by_repo: Users with one row per repository they used.
        repos: Tool slug by repository key.

    Returns:
        For each tool, up to six `[slug, people in common]`, closest first. Closeness is the cosine
        similarity of the two groups of people, so large tools are not always on top.
    """
    pairs = by_repo[by_repo["repos"].isin(repos)][["username", "repos"]]
    matrix = pd.crosstab(pairs["username"], pairs["repos"]).clip(upper=1)
    shared = matrix.T.to_numpy() @ matrix.to_numpy()
    size = np.sqrt(np.diag(shared))
    closeness = shared / np.outer(size, size)
    np.fill_diagonal(closeness, 0)
    result = {}
    for i, repo in enumerate(matrix.columns):
        best = [
            j
            for j in np.argsort(-closeness[i], kind="stable")[:12]
            if j != i and shared[i, j] >= 5
        ]
        result[repos[repo]] = [
            [repos[matrix.columns[j]], int(shared[i, j])] for j in best[:6]
        ]
    return result


def load_tools() -> pd.DataFrame:
    """Join everything the inventory knows about each tool, one row per tool."""
    df = read("stats").join(read("filtered")[["name", "url", "source", "category"]])
    packages = pd.read_csv(USER_DIR / "package_downloads.csv", index_col="id")
    df = df.join(read("docs")).join(packages.drop(columns="html_url"))
    df["description"] = read("tools").groupby("id")["description"].agg(first_text)
    df["security"] = read("scores")["aggregated_score"]
    checked = pd.read_csv(ROOT / "website" / "checked_packages.csv")
    df["checked"] = [set(checked["package"][checked["id"] == i]) for i in df.index]
    df["name"] = df["name"].str.split(",").str[0].str.strip()
    # Notebooks have many lines, which hides that the project itself is written in Python.
    df["language"] = df["language"].replace({"Jupyter Notebook": "Python"})
    df["license"] = df["license"].str.strip().str.lower()
    # The source reports -1 or 0 when it has no information about maintainers.
    maintainers = df["active_maintainers_count"]
    df["active_maintainers_count"] = maintainers.where(maintainers > 0)
    df["pushed_at"] = df["pushed_at"].fillna(df["updated_at"])
    df["repo"] = df["url"].map(repo_key)
    df["slug"] = [slugify(i) for i in df.index]
    if (twice := df["slug"].duplicated()).any():
        raise ValueError(f"Two tools share an address: {df['slug'][twice].tolist()}")
    return df


def split_list(value) -> list[str]:
    """Split a comma-separated cell; a missing cell gives an empty list."""
    return [] if pd.isna(value) else [i.strip() for i in value.split(",") if i.strip()]


def web_address(value) -> str | None:
    """Return the address of a web page, or None. People write these addresses themselves."""
    value = value.strip() if isinstance(value, str) else ""
    if re.match(r"[\w-]+(\.[\w-]+)+(/|$)", value):
        return f"https://{value}"
    return value if re.match(r"https?://", value) else None


def install_names(packages: dict[str, str], checked: set[str]) -> dict[str, str]:
    """Return the name with which people install a tool, by package index.

    Anybody can make a package and claim that it comes from the repository of a tool. The website
    tells people to install only the packages in `checked_packages.csv`. Somebody followed those
    back to the repository.
    """
    addresses = {index: address.rstrip("/") for index, address in packages.items()}
    return {i: a.rsplit("/", 1)[1] for i, a in addresses.items() if a in checked}


def documentation(tool: pd.Series) -> tuple[str | None, str | None]:
    """Return the address of the documentation and how it is hosted."""
    for column in ["pages", "rtd", "wiki", "homepage"]:
        if address := web_address(tool[column]):
            return address, column
    return None, None


def describe_tool(
    tool: pd.Series, df: pd.DataFrame, users: pd.DataFrame, end: pd.Timestamp
) -> dict:
    """Summarise one tool for the home page, the ranking and the comparison.

    Args:
        tool: Row of the table made by `load_tools`.
        df: Interactions with the repository of this tool.
        users: People who used or worked on this tool.
        end: Time of the latest interaction with any tool.
    """
    docs, docs_kind = documentation(tool)
    licence = tool["license"] if isinstance(tool["license"], str) else None
    language = tool["language"] if isinstance(tool["language"], str) else None
    work = df[df["kind"].isin(WORK)]
    year, before = in_year(df, end), in_year(df, end, back=1)
    work_year = work[work["created"] > end - pd.DateOffset(years=1)]
    commits = year[year["kind"] == "commits"]
    by_person = commits["username"].value_counts()
    merge, close = days_open(df, "pulls"), days_open(df, "issues")
    installs = tool[install_months(tool.index)].astype(float)
    addresses = {
        "PyPI": tool["pypi_package_url"],
        "conda": tool["anaconda_package_url"],
        "JuliaHub": tool["juliahub_package_url"],
        "Other": tool["other_source"],
    }
    packages = {k: a for k, v in addresses.items() if (a := web_address(v))}
    result = {
        "slug": tool["slug"],
        "name": tool["name"],
        "owner": tool["owner"],
        "url": tool["url"],
        "repo": web_address(tool["html_url"]),
        "about": shorten(tool["description"]),
        "language": language,
        "paid": language in PAID_LANGUAGES,
        "licence": licence,
        "licenceGroup": licence_group(licence),
        "tasks": split_list(tool["category"]),
        "sources": split_list(tool["source"]),
        "docs": docs,
        "docsKind": docs_kind,
        "home": web_address(tool["homepage"]),
        "packages": packages,
        "install": install_names(packages, tool["checked"]),
        "stars": tool["stargazers_count"],
        "forks": tool["forks_count"],
        "contributors": tool["commit_stats.total_committers"],
        "maintainers": tool["active_maintainers_count"],
        "shared": tool["commit_stats.dds"],
        "dependents": tool["dependent_repos_count"],
        "downloads": tool["last_month_downloads"],
        "security": tool["security"],
        "created": str(tool["created_at"])[:10],
        "updated": str(tool["pushed_at"])[:10],
        "release": tool["latest_release_published_at"],
        "archived": str(tool["archived"]).lower() == "true",
        "tracked": not df.empty,
        "weeks": weekly_work(work, end),
        "year": count_kinds(year),
        "before": count_kinds(before),
        "people": int(work_year["username"].nunique()),
        "peopleBefore": int(before[before["kind"].isin(WORK)]["username"].nunique()),
        # Commits without a username belong to somebody else, or not: count them as others.
        "topShare": by_person.iloc[0] / len(commits) if len(by_person) else None,
        "carriers": absence_factor(commits),
        "mergeDays": merge.median() if len(merge) >= 5 else None,
        "closeDays": close.median() if len(close) >= 5 else None,
        "installs": [clean(v) for v in installs] if installs.notna().any() else None,
        "community": len(users) or None,
        "organisations": users["company"].nunique() if len(users) else None,
        "countries": users["location"].nunique() if len(users) else None,
    }
    return {key: clean(value) for key, value in result.items()}


def check_values(scores: pd.DataFrame) -> pd.DataFrame:
    """Select the scores of the checks; `?` and -1 mean that a check could not be judged."""
    checks = scores.drop(columns=["html_url", "aggregated_score"])
    values = checks.apply(pd.to_numeric, errors="coerce")
    return values.where(values >= 0)


def security_checks() -> dict[str, list]:
    """Return the score and the reason of each OpenSSF Scorecard check, by tool ID."""
    scores = read("scores")
    values = check_values(scores)
    reasons = read("reasons").reindex(scores.index)
    return {
        tool_id: [
            [
                check,
                clean(values.at[tool_id, check]),
                clean(reasons.at[tool_id, f"Reason {check}"]),
            ]
            for check in values.columns
        ]
        for tool_id in scores.index
    }


def left_out(tools: pd.DataFrame) -> list[list]:
    """Say for every listed tool that the website does not show why that is.

    Args:
        tools: Tools that the website shows, with their ID as the index.

    Returns:
        One `[name, reason, note, now]` per tool. The reason is `byHand` (somebody took it off the list, and
        the note says why), `noCode` (no public repository), `noData` (nothing is known about the repository)
        or `same` (another entry leads to the same repository, or nobody can open it). `now` is the address
        of the tool under which the website shows it, if there is one.
    """

    def simple(name: str) -> str:
        return re.sub(r"\.jl$|[^a-z0-9]", "", name.lower())

    listed = pd.read_csv(INVENTORY_DIR / "tools.csv").dropna(subset=["id"])
    kept = read("filtered").index
    by_hand = pd.read_csv(ROOT / "inventory" / "exclusions.csv", index_col="id")
    # The same test as in inventory/filter_tools.py.
    hosts = listed["url"].map(lambda url: urlparse(str(url)).netloc.lower())
    with_code = set(listed["id"][hosts.str.contains("git|bitbucket")])
    by_url = dict(zip(tools["url"], tools["slug"]))
    by_name = {simple(name): slug for name, slug in zip(tools["name"], tools["slug"])}
    result = []
    for tool_id, entries in listed.groupby("id"):
        if tool_id in tools.index:
            continue
        name = entries["name"].dropna().iloc[0]
        urls = entries["url"].dropna().str.lower().str.rstrip("/")
        now = next(
            (by_url[url] for url in urls if url in by_url), by_name.get(simple(name))
        )
        note = None
        if tool_id in kept:
            reason = "noData"
        elif tool_id in by_hand.index:
            reason, note = "byHand", by_hand.at[tool_id, "reason"]
        else:
            reason = "same" if tool_id in with_code else "noCode"
        result.append([name, reason, note, now])
    return result


def count_period(df: pd.DataFrame, first: pd.Series) -> dict:
    """Count the work, the people and the tools with a commit in one period.

    Args:
        df: Interactions of the period.
        first: Time of the first commit of each person, for the people who began in the period.
    """
    commits = df[df["kind"] == "commits"]
    return count_kinds(df) | {
        "people": df[df["kind"].isin(WORK)]["username"].nunique(),
        "contributors": commits["username"].nunique(),
        "beginners": int(first.between(df["created"].min(), df["created"].max()).sum()),
        "active": commits["repo"].nunique(),
    }


def installs_per_year(tools: pd.DataFrame) -> dict:
    """Add up the installs of all tools per calendar year, with the first and the last month that we know.

    `same` is the total of the year before in the months that the last year has so far, to compare the two.
    """
    total = tools[install_months(tools.columns)].astype(float).sum()
    years = {year: own for year, own in total.groupby(total.index.str[:4])}
    last = years[max(years)]
    return {
        "start": int(min(years)),
        "values": [int(own.sum()) for own in years.values()],
        "months": [[own.index[0][5:], own.index[-1][5:]] for own in years.values()],
        "last": int(last.sum()),
        "same": int(total[[f"{int(m[:4]) - 1}{m[4:]}" for m in last.index]].sum()),
    }


def per_year(df: pd.DataFrame, tools: pd.DataFrame, end: pd.Timestamp) -> dict:
    """Describe the ecosystem in each calendar year since `FIRST_YEAR`.

    The last year is not over. `same` describes the year before up to the same day, to compare the two.
    """
    commits = df[df["kind"] == "commits"]
    first = commits.groupby("username")["created"].min()
    year = df["created"].dt.year
    rows = [count_period(df[year == y], first) for y in range(FIRST_YEAR, end.year + 1)]
    past = end - pd.DateOffset(years=1)
    created = pd.to_datetime(tools["created_at"], utc=True).dt.year
    return {
        "start": FIRST_YEAR,
        **{key: [row[key] for row in rows] for key in rows[0]},
        "tools": [int((created == FIRST_YEAR + i).sum()) for i in range(len(rows))],
        "toolsBefore": int((created < FIRST_YEAR).sum()),
        "same": count_period(df[(year == past.year) & (df["created"] <= past)], first),
        "installs": installs_per_year(tools),
    }


def describe_ecosystem(
    df: pd.DataFrame, users: pd.DataFrame, tools: pd.DataFrame, end: pd.Timestamp
) -> dict:
    """Summarise all tools together: work per month and year, people, security and where tools were found."""
    work = df[df["kind"].isin(WORK)]
    start, monthly = monthly_counts(df[df["created"] >= "2018-01-01"], end)
    month = work["created"].dt.to_period("M")
    people = work.groupby(month)["username"].nunique()
    months = pd.period_range(start, end.to_period("M"), freq="M")
    monthly["people"] = people.reindex(months, fill_value=0).tolist()

    def total(back: int) -> dict:
        period = in_year(df, end, back)
        workers = period[period["kind"].isin(WORK)]["username"]
        return count_kinds(period) | {"people": int(workers.nunique())}

    checks = check_values(read("scores"))
    located = users.dropna(subset=["location"])
    return {
        "monthly": {"start": start, **monthly},
        "year": total(0),
        "before": total(1),
        "years": per_year(df, tools, end),
        "tracked": int(df["repo"].nunique()),
        "users": count_people(users),
        "countryTypes": {
            country: frequent(group["classification"])
            for country, group in located.groupby("location")
        },
        "security": {
            check: [
                clean(round(float(checks[check].mean()), 2)),
                int(checks[check].notna().sum()),
                int((checks[check] == 0).sum()),
            ]
            for check in checks.columns
        },
        "leftOut": left_out(tools),
        "typical": handling(df),
    }


def build() -> tuple[dict, dict[str, dict]]:
    """Read all CSV files and return the content of `site.json` and of the file of each tool, by its slug."""
    tools, users, everything = load_tools(), load_users(), load_interactions()
    slugs = dict(zip(tools["repo"], tools["slug"]))
    everything = everything[everything["repo"].isin(slugs)]
    df = everything[~everything["bot"]]
    # Count in whole days, as the browser does. The last day counts until its last second.
    end = df["created"].max().replace(hour=23, minute=59, second=59)
    companies = users.drop_duplicates("username").set_index("username")["company"]
    by_repo = users.explode("repos")
    related = related_tools(by_repo, slugs)
    checks = security_checks()
    groups = dict(list(everything.groupby("repo")))
    # A commit may carry a name that is no account, or the account of somebody else. All else takes an account.
    sure = everything[~everything["kind"].isin(["commits", "stars"])]
    accounts = sure.groupby(sure["repo"].str[:2])["username"].agg(set).to_dict()
    user_groups = dict(list(by_repo.groupby("repos")))

    summaries: list[dict] = []
    details: dict[str, dict] = {}
    for tool_id, tool in tools.sort_values(
        ["stargazers_count", "slug"], ascending=[False, True]
    ).iterrows():
        own = groups.get(tool["repo"], everything.iloc[:0])
        around = user_groups.get(tool["repo"], users.iloc[:0])
        summaries.append(describe_tool(tool, own[~own["bot"]], around, end))
        details[tool["slug"]] = {
            "history": history(own, companies, accounts),
            "users": count_people(around),
            "security": checks.get(tool_id),
            "related": related.get(tool["slug"], []),
        }
    # On any day some tool changes, so the latest change tells when the statistics were collected.
    updated = tools[["pushed_at", "updated_at"]].stack().max()
    site = {
        "updated": updated[:10],
        "end": end.date().isoformat(),
        "known": LAST_FULL,
        "installMonths": install_months(tools.columns),
        "tools": summaries,
        "ecosystem": describe_ecosystem(df, users, tools, end)
        | {"typicalWithBots": handling(everything)},
    }
    return site, details


@click.command()
@click.option(
    "--out-dir",
    type=click.Path(path_type=Path, file_okay=False),
    default=ROOT / "website" / "public" / "data",
    help="Folder in which to store the JSON files.",
)
def cli(out_dir: Path):
    """Write the JSON files that the website reads."""
    site, details = build()
    out_dir.mkdir(parents=True, exist_ok=True)
    files = {"site": site} | {f"tool-{slug}": own for slug, own in details.items()}
    size = 0
    for name, content in files.items():
        # `allow_nan=False` stops the build if a missing value was not handled.
        text = json.dumps(
            content, ensure_ascii=False, separators=(",", ":"), allow_nan=False
        )
        path = out_dir / f"{name}.json"
        path.write_text(text + "\n", encoding="utf-8", newline="\n")
        size += len(text)
    click.echo(f"{out_dir}: {len(files)} files, {size / 1e6:.1f} MB")


if __name__ == "__main__":
    cli()
