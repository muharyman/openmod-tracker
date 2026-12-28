# SPDX-FileCopyrightText: openmod-tracker contributors
#
# SPDX-License-Identifier: MIT

"""Turn the inventory and user analysis CSV files into the JSON files the website reads.

This script is the only place that knows the layout of the back-end output.
It reads the CSV files, never writes to them, and stores:

- `site.json`: one summary per tool and the figures for the whole ecosystem, read on every page.
- `details-<n>.json`: the long history of about twenty tools each, read when a tool profile is opened.

Usage: `python website/build_data.py [--out-dir website/public/data]`
"""

import json
import math
import re
import subprocess
from pathlib import Path
from urllib.parse import urlparse

import click
import numpy as np
import pandas as pd

ROOT = Path(__file__).parent.parent
INVENTORY_DIR = ROOT / "inventory" / "output"
USER_DIR = ROOT / "user_analysis" / "output"

#: Accounts that belong to software, not to people.
BOTS = "|".join(
    [
        "-bot",
        r"\[bot\]",
        "actions",
        "dependabot",
        "JuliaTagBot",
        "pudlbot",
        "codebot",
        "renovate",
        "sonarqube",
        "codecov",
        "coveralls",
        "pre-commit-ci",
        "pull-request-size",
        "copilot",
        "github-advanced-security",
        "coderabbitai",
    ]
)

LICENCE_GROUPS = {
    "permissive": [
        "apache-2.0",
        "bsd-2-clause",
        "bsd-3-clause",
        "bsd-3-clause-clear",
        "cc0-1.0",
        "cc-by-4.0",
        "mit",
    ],
    "copyleft": [
        "agpl-3.0",
        "epl-2.0",
        "eupl-1.2",
        "gpl-2.0",
        "gpl-3.0",
        "gpl-3.0+",
        "lgpl-2.1",
        "lgpl-3.0",
        "mpl-2.0",
    ],
}

#: Languages that only run with software you have to pay for.
PAID_LANGUAGES = ["GAMS", "MATLAB", "JetBrains MPS", "PowerBuilder", "AMPL"]

#: Kinds of work on a repository, in the order the website shows them.
WORK = ["commits", "pulls", "issues", "comments", "reviews"]
#: Upper edges, in days, of the bins for the time it takes to merge or close something.
DAY_BINS = [1, 7, 30, 90, 365, np.inf]
#: Upper edges of the bins for the number of comments and reviews an item receives.
TALK_BINS = [0, 2, 5, 10, 20, np.inf]

#: Free text that people put in the company field, but that does not name an organisation.
NOT_ORGANISATIONS = [
    "china",
    "freelance",
    "freelancer",
    "home",
    "independent",
    "independent consultant",
    "n/a",
    "none",
    "personal",
    "private",
    "self",
    "self employed",
    "self-employed",
    "student",
]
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

N_DETAIL_FILES = 12


def repo_key(url: str) -> str:
    """Convert a repository URL to the `gh:owner/repo` key used in the user analysis output."""
    return (
        url.lower()
        .replace("https://github.com/", "gh:")
        .replace("https://gitlab.com/", "gl:")
    )


def slugify(tool_id: str) -> str:
    """Convert a tool ID to the name used in web addresses: letters, digits and single hyphens."""
    return re.sub(r"[^a-z0-9]+", "-", tool_id.lower()).strip("-")


def clean(value):
    """Convert pandas and numpy values to what JSON can store; missing becomes None."""
    if value is None or value is pd.NaT:
        return None
    if isinstance(value, float | np.floating):
        if math.isnan(value):
            return None
        return int(value) if float(value).is_integer() else round(float(value), 6)
    if isinstance(value, np.integer):
        return int(value)
    if isinstance(value, np.bool_):
        return bool(value)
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
        if licence in licences:
            return group
    return "other"


def last_update() -> str:
    """Return the date on which the tool statistics last changed, taken from the git history."""
    path = INVENTORY_DIR / "stats.csv"
    result = subprocess.run(
        ["git", "log", "-1", "--format=%cs", "--", str(path)],
        cwd=ROOT,
        capture_output=True,
        text=True,
        check=False,
    )
    return (
        result.stdout.strip()
        or pd.Timestamp(path.stat().st_mtime, unit="s").date().isoformat()
    )


# ----------------------------------------------------------------------------
# Interactions with the repositories
# ----------------------------------------------------------------------------


def load_interactions(path: Path = USER_DIR / "repo_interactions.csv") -> pd.DataFrame:
    """Load everything people did on the repositories, once each.

    Args:
        path: Path to the interactions CSV.

    Returns:
        One row per interaction, without repeated rows and without bots, with the columns
        `username`, `kind`, `item` (`pr` or `issue`), `number`, `created`, `done` (merged or closed),
        `closed_at` (closed or merged) and `repo`.
    """
    df = pd.read_csv(
        path,
        dtype={"username": "string", "repo": "string"},
        parse_dates=["created", "closed", "merged"],
    ).drop_duplicates()
    df["repo"] = df["repo"].str.lower()
    # Commits whose author has no account have no username. They are still commits.
    named = df["username"].notna() | (df["interaction"] == "commit")
    df = df[named & ~df["username"].str.contains(BOTS, case=False, na=False)].copy()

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
    columns = [
        "username",
        "kind",
        "item",
        "number",
        "created",
        "done",
        "closed_at",
        "repo",
    ]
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
    Commits without a username count towards the total only.
    """
    if commits.empty:
        return None
    share = commits["username"].value_counts().cumsum() / len(commits)
    return int((share < 0.5).sum()) + 1 if len(share) else None


def top_people(work: pd.DataFrame, n: int = 10) -> list[list]:
    """List the people who did most, with their commits, pull requests, issues and feedback."""
    table = (
        work.dropna(subset=["username"])
        .groupby(["username", "kind"])
        .size()
        .unstack(fill_value=0)
        .reindex(columns=WORK, fill_value=0)
    )
    table["feedback"] = table.pop("comments") + table.pop("reviews")
    order = (
        table.assign(total=table.sum(axis=1))
        .reset_index()
        .sort_values(["total", "username"], ascending=[False, True])
        .head(n)
    )
    # Commits without an account come with an email address, which is nobody's business here.
    names = order["username"].str.replace(r"@.*", "@…", regex=True)
    return (
        order.assign(username=names)[
            ["username", "commits", "pulls", "issues", "feedback"]
        ]
        .to_numpy()
        .tolist()
    )


def top_organisations(
    work: pd.DataFrame, companies: pd.Series, n: int = 5
) -> list[list]:
    """List the organisations whose people did most, split by kind of work."""
    named = work.assign(company=work["username"].map(companies)).dropna(
        subset=["company"]
    )
    if named.empty:
        return []
    table = (
        named.groupby(["company", "kind"])
        .size()
        .unstack(fill_value=0)
        .reindex(columns=WORK, fill_value=0)
    )
    table["feedback"] = table.pop("comments") + table.pop("reviews")
    table["people"] = named.groupby("company")["username"].nunique()
    total = table[["commits", "pulls", "issues", "feedback"]].sum(axis=1)
    table = table.assign(total=total).sort_values("total", ascending=False).head(n)
    return [
        [organisation_name(company), *map(int, row)]
        for company, row in zip(
            table.index,
            table[["people", "commits", "pulls", "issues", "feedback"]].to_numpy(),
        )
    ]


def work_summary(df: pd.DataFrame, companies: pd.Series) -> dict:
    """Describe who did the work and how items were handled in the given period."""
    work = df[df["kind"].isin(WORK)]
    return {
        "people": int(work["username"].nunique()),
        "contributors": top_people(work),
        "organisations": top_organisations(work, companies),
        "merge": spread(days_open(df, "pulls"), DAY_BINS),
        "close": spread(days_open(df, "issues"), DAY_BINS),
        "pullTalk": spread(talk_per_item(df, "pulls"), TALK_BINS),
        "issueTalk": spread(talk_per_item(df, "issues"), TALK_BINS),
        "reviewed": reviewed(df),
    }


# ----------------------------------------------------------------------------
# People
# ----------------------------------------------------------------------------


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
    result = countries.replace({"not found": np.nan, "ATA": np.nan})
    for place, country in PLACES.items():
        named = written.str.contains(rf"\b{place}\b", case=False, na=False)
        result = result.mask(named & result.notna(), country)
    return result


def count_people(users: pd.DataFrame) -> dict:
    """Count people by type, country and organisation."""
    companies = users["company"].value_counts()
    return {
        "total": len(users),
        "types": users["classification"].value_counts().to_dict(),
        "located": int(users["location"].notna().sum()),
        "countries": users["location"].value_counts().to_dict(),
        "employed": int(companies.sum()),
        "organisations": [
            [organisation_name(name), int(n)] for name, n in companies.head(15).items()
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


# ----------------------------------------------------------------------------
# Tools
# ----------------------------------------------------------------------------


def load_tools() -> pd.DataFrame:
    """Join everything the inventory knows about each tool, one row per tool."""
    stats = pd.read_csv(INVENTORY_DIR / "stats.csv", index_col="id")
    listed = pd.read_csv(INVENTORY_DIR / "tools.csv")
    df = stats.join(
        pd.read_csv(INVENTORY_DIR / "filtered.csv", index_col="id")[
            ["name", "url", "source", "category"]
        ]
    )
    df["description"] = listed.groupby("id")["description"].agg(first_text)
    df = df.join(pd.read_csv(INVENTORY_DIR / "docs.csv", index_col="id"))
    df = df.join(
        pd.read_csv(USER_DIR / "package_downloads.csv", index_col="id").drop(
            columns="html_url"
        )
    )
    df["security"] = pd.read_csv(INVENTORY_DIR / "scores.csv", index_col="id")[
        "aggregated_score"
    ]
    df["checked_package"] = pd.read_csv(
        ROOT / "website" / "checked_packages.csv", index_col="id"
    )["package"]
    df["name"] = df["name"].str.split(",").str[0].str.strip()
    # Notebooks have many lines, which hides that the project itself is written in Python.
    df["language"] = df["language"].replace({"Jupyter Notebook": "Python"})
    df["license"] = df["license"].str.strip().str.lower()
    # The source reports -1 or 0 when it has no information about maintainers.
    df["active_maintainers_count"] = df["active_maintainers_count"].where(
        df["active_maintainers_count"] > 0
    )
    df["pushed_at"] = df["pushed_at"].fillna(df["updated_at"])
    df["repo"] = df["url"].map(repo_key)
    df["slug"] = [slugify(i) for i in df.index]
    if df["slug"].duplicated().any():
        raise ValueError(
            f"Two tools share a web address: {df['slug'][df['slug'].duplicated()].tolist()}"
        )
    return df


def split_list(value) -> list[str]:
    """Split a comma-separated cell; a missing cell gives an empty list."""
    return (
        []
        if pd.isna(value)
        else [i.strip() for i in str(value).split(",") if i.strip()]
    )


def web_address(value) -> str | None:
    """Return the address of a web page, or None. People write these addresses themselves."""
    value = value.strip() if isinstance(value, str) else ""
    if re.match(r"[\w-]+(\.[\w-]+)+(/|$)", value):
        return f"https://{value}"
    return value if re.match(r"https?://", value) else None


def install_name(tool: pd.Series) -> str | None:
    """Return the name with which `pip` installs a tool, or None if nobody checked that name.

    Anybody can put a package on PyPI and claim that it comes from the repository of a tool.
    The website tells people to install a package only if the repository itself has a Python package
    with that name. Somebody looked that up for the tools in `checked_packages.csv`.
    """
    name = tool["checked_package"]
    address = (web_address(tool["pypi_package_url"]) or "").rstrip("/")
    known = isinstance(name, str) and address == f"https://pypi.org/project/{name}"
    return name if known else None


def documentation(tool: pd.Series) -> tuple[str | None, str | None]:
    """Return the address of the documentation and how it is hosted."""
    for column in ["pages", "rtd", "wiki", "homepage"]:
        if address := web_address(tool[column]):
            return address, column
    return None, None


def describe_tool(tool: pd.Series, df: pd.DataFrame, end: pd.Timestamp) -> dict:
    """Summarise one tool for the city, the ranking and the comparison.

    Args:
        tool: Row of the table made by `load_tools`.
        df: Interactions with the repository of this tool.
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
    months = [c for c in tool.index if re.fullmatch(r"\d{4}-\d{2}", str(c))]
    installs = tool[sorted(months)].astype(float)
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
        "packages": {
            key: address
            for key, column in {
                "PyPI": "pypi_package_url",
                "conda": "anaconda_package_url",
                "JuliaHub": "juliahub_package_url",
                "Other": "other_source",
            }.items()
            if (address := web_address(tool[column]))
        },
        "pip": install_name(tool),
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
        "year": {k: int((year["kind"] == k).sum()) for k in [*WORK, "stars", "forks"]},
        "before": {
            k: int((before["kind"] == k).sum()) for k in [*WORK, "stars", "forks"]
        },
        "people": int(work_year["username"].nunique()),
        "peopleBefore": int(before[before["kind"].isin(WORK)]["username"].nunique()),
        # Commits without a username belong to somebody else, or not: count them as others.
        "topShare": by_person.iloc[0] / len(commits) if len(by_person) else None,
        "carriers": absence_factor(commits),
        "mergeDays": merge.median() if len(merge) >= 5 else None,
        "closeDays": close.median() if len(close) >= 5 else None,
        "installs": [clean(v) for v in installs] if installs.notna().any() else None,
    }
    return {
        k: [clean(i) for i in v] if isinstance(v, list) and k == "weeks" else clean(v)
        for k, v in result.items()
    }


def check_values(scores: pd.DataFrame) -> pd.DataFrame:
    """Convert check scores to numbers; `?` and -1 mean that a check could not be judged."""
    values = scores.apply(pd.to_numeric, errors="coerce")
    return values.where(values >= 0)


def security_checks() -> dict[str, list]:
    """Return the score and the reason of each OpenSSF Scorecard check, by tool ID."""
    scores = pd.read_csv(INVENTORY_DIR / "scores.csv", index_col="id")
    reasons = pd.read_csv(INVENTORY_DIR / "reasons.csv", index_col="id")
    checks = [c for c in scores.columns if c not in ["html_url", "aggregated_score"]]
    values = check_values(scores[checks])
    return {
        tool_id: [
            [
                check,
                clean(values.at[tool_id, check]),
                clean(reasons.at[tool_id, f"Reason {check}"])
                if tool_id in reasons.index
                else None,
            ]
            for check in checks
        ]
        for tool_id in scores.index
    }


# ----------------------------------------------------------------------------
# The whole ecosystem
# ----------------------------------------------------------------------------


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
    kept = set(pd.read_csv(INVENTORY_DIR / "filtered.csv")["id"])
    by_hand = pd.read_csv(ROOT / "inventory" / "exclusions.csv", index_col="id")[
        "reason"
    ]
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
        elif tool_id in by_hand:
            reason, note = "byHand", by_hand[tool_id]
        else:
            reason = "same" if tool_id in with_code else "noCode"
        result.append([name, reason, note, now])
    return result


def describe_ecosystem(
    df: pd.DataFrame, users: pd.DataFrame, tools: pd.DataFrame, end: pd.Timestamp
) -> dict:
    """Summarise all tools together: work per month, people, security and where tools were found."""
    work = df[df["kind"].isin(WORK)]
    start, monthly = monthly_counts(df[df["created"] >= "2018-01-01"], end)
    month = work["created"].dt.to_period("M")
    people = work.groupby(month)["username"].nunique()
    months = pd.period_range(start, end.to_period("M"), freq="M")
    monthly["people"] = people.reindex(months, fill_value=0).tolist()

    def total(back: int) -> dict:
        period = in_year(df, end, back)
        counts = period["kind"].value_counts()
        people = period[period["kind"].isin(WORK)]["username"].nunique()
        return {k: int(counts.get(k, 0)) for k in [*WORK, "stars", "forks"]} | {
            "people": int(people)
        }

    scores = pd.read_csv(INVENTORY_DIR / "scores.csv", index_col="id")
    checks = check_values(scores.drop(columns=["html_url", "aggregated_score"]))
    located = users.dropna(subset=["location"])
    return {
        "monthly": {"start": start, **monthly},
        "year": total(0),
        "before": total(1),
        "tracked": int(df["repo"].nunique()),
        "users": count_people(users),
        "countryTypes": {
            country: group["classification"].value_counts().to_dict()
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
        "typical": {
            "merge": spread(days_open(df, "pulls"), DAY_BINS),
            "close": spread(days_open(df, "issues"), DAY_BINS),
            "pullTalk": spread(talk_per_item(df, "pulls"), TALK_BINS),
            "issueTalk": spread(talk_per_item(df, "issues"), TALK_BINS),
            "reviewed": reviewed(df),
        },
    }


def build() -> tuple[dict, list[dict]]:
    """Read all CSV files and return the content of `site.json` and of the detail files."""
    tools, users, df = load_tools(), load_users(), load_interactions()
    slugs = dict(zip(tools["repo"], tools["slug"]))
    df = df[df["repo"].isin(slugs)]
    end = df["created"].max()
    companies = users.drop_duplicates("username").set_index("username")["company"]
    by_repo = users.explode("repos")
    related = related_tools(by_repo, slugs)
    checks = security_checks()
    groups = dict(list(df.groupby("repo")))
    user_groups = dict(list(by_repo.groupby("repos")))

    summaries: list[dict] = []
    details: list[dict] = [{} for _ in range(N_DETAIL_FILES)]
    for tool_id, tool in tools.sort_values(
        ["stargazers_count", "slug"], ascending=[False, True]
    ).iterrows():
        own = groups.get(tool["repo"], df.iloc[:0])
        start, monthly = monthly_counts(own, end)
        part = len(summaries) % N_DETAIL_FILES
        summaries.append(describe_tool(tool, own, end) | {"part": part})
        details[part][tool["slug"]] = {
            "monthly": {"start": start, **monthly},
            "year": work_summary(in_year(own, end), companies),
            "all": work_summary(own, companies),
            "users": count_people(user_groups.get(tool["repo"], users.iloc[:0])),
            "security": checks.get(tool_id),
            "related": related.get(tool["slug"], []),
        }
    months = sorted(c for c in tools.columns if re.fullmatch(r"\d{4}-\d{2}", str(c)))
    site = {
        "updated": last_update(),
        "end": end.date().isoformat(),
        "installMonths": months,
        "tools": summaries,
        "ecosystem": describe_ecosystem(df, users, tools, end),
    }
    return site, details


@click.command()
@click.option(
    "--out-dir",
    type=click.Path(path_type=Path, file_okay=False),
    default=Path(__file__).parent / "public" / "data",
    help="Folder in which to store the JSON files.",
)
def cli(out_dir: Path):
    """Write the JSON files that the website reads."""
    site, details = build()
    out_dir.mkdir(parents=True, exist_ok=True)
    files = {"site.json": site} | {
        f"details-{i}.json": part for i, part in enumerate(details)
    }
    for name, content in files.items():
        path = out_dir / name
        # `allow_nan=False` stops the build if a missing value was not handled.
        text = json.dumps(
            content, ensure_ascii=False, separators=(",", ":"), allow_nan=False
        )
        path.write_text(text + "\n", encoding="utf-8", newline="\n")
        click.echo(f"{path}: {len(text) / 1000:,.0f} kB")


if __name__ == "__main__":
    cli()
