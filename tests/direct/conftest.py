"""Heirloom direct-mode test helpers (genlayer-test 0.30.x).

GitHub is mocked with the Atom shapes captured from the live service: commits.atom and
releases.atom list <entry> blocks with <title> and <updated>, and a missing repo or branch answers
HTTP 404. Feeds can be Atom or RSS 2.0 (<item> with an RFC 822 <pubDate>).
"""
import datetime
import json
import re

import pytest

CONTRACT = "contracts/heirloom.py"
T0_TS = int(datetime.datetime(2026, 12, 1, tzinfo=datetime.timezone.utc).timestamp())
DAY = 86_400
GEN = 10**18

DEFINITION = ("No meaningful development or communication for 120 days, "
              "with no announced hiatus explaining the silence.")
LLM_MARK = r"(?s).*impartial executor of a crypto project's succession charter.*"


def iso(ts: int) -> str:
    return datetime.datetime.fromtimestamp(ts, datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def day(ts: int) -> str:
    return iso(ts)[:10]


def warp(vm, ts: int) -> None:
    import sys
    stamp = iso(ts)
    vm.warp(stamp)
    msg = sys.modules.get("genlayer.message")
    if msg is not None and isinstance(getattr(msg, "raw", None), dict):
        msg.raw["datetime"] = stamp


def atom(entries) -> str:
    """entries: [(unix_ts, title, content)] newest first, like GitHub serves them."""
    body = "".join(
        f"<entry><id>tag:github.com,2008:{i}</id><title>\n        {t}\n    </title>"
        f"<updated>{iso(ts)}</updated><content type=\"html\">&lt;pre&gt;{c}&lt;/pre&gt;</content></entry>"
        for i, (ts, t, c) in enumerate(entries))
    newest = iso(entries[0][0]) if entries else iso(T0_TS)
    return f'<?xml version="1.0" encoding="UTF-8"?><feed xmlns="http://www.w3.org/2005/Atom"><title>x</title><updated>{newest}</updated>{body}</feed>'


def rss(entries) -> str:
    items = "".join(
        f"<item><title>{t}</title><pubDate>{datetime.datetime.fromtimestamp(ts, datetime.timezone.utc).strftime('%a, %d %b %Y %H:%M:%S +0000')}</pubDate>"
        f"<description><![CDATA[<p>{c}</p>]]></description></item>" for ts, t, c in entries)
    return f'<?xml version="1.0"?><rss version="2.0"><channel><title>blog</title>{items}</channel></rss>'


def ok(text: str) -> dict:
    return {"status": 200, "body": text}


MISSING = {"status": 404, "body": "Not Found"}
DOWN = {"status": 502, "body": "bad gateway"}


def mock_repo(vm, repo: str, commits=None, releases=None, branch: str = "") -> None:
    """commits/releases: list of entries, MISSING, DOWN, or None (= empty feed)."""
    r = re.escape(repo)
    c_path = rf"commits/{re.escape(branch)}\.atom" if branch else r"commits\.atom"
    for path, val in ((c_path, commits), (r"releases\.atom", releases)):
        resp = val if isinstance(val, dict) else ok(atom(val or []))
        vm.mock_web(rf"^https://github\.com/{r}/{path}$", resp)


def mock_feed(vm, url: str, entries=None, kind: str = "rss", resp=None) -> None:
    body = resp if resp is not None else ok((rss if kind == "rss" else atom)(entries or []))
    vm.mock_web(rf"^{re.escape(url)}$", body)


def llm_json(obj) -> str:
    return json.dumps(json.dumps(obj))


def mock_verdict(vm, verdict: str, last: str = "2026-01-10", reasons=("test reason",)) -> None:
    vm.mock_llm(LLM_MARK, llm_json({"verdict": verdict, "last_meaningful_activity": last, "reasons": list(reasons)}))


def sig_github(repo: str, branch: str = "") -> dict:
    return {"type": "github", "repo": repo, "branch": branch}


def sig_feed(url: str) -> dict:
    return {"type": "feed", "url": url}


def hexof(account) -> str:
    raw = getattr(account, "as_hex", None) or (account if isinstance(account, str) else "0x" + bytes(account).hex())
    return raw.lower()


@pytest.fixture
def contract(direct_vm, direct_deploy):
    direct_vm.warp(iso(T0_TS))
    c = direct_deploy(CONTRACT, 3600, 30)          # demo floors: 1 h grace, 30 days dormancy
    warp(direct_vm, T0_TS)
    return c


def create(vm, contract, owner, heir, signals, *, dormancy=120, grace=2 * 3600, bond=GEN, value=10 * GEN,
           title="Example Protocol", definition=DEFINITION, co_owners=()):
    vm.sender = owner
    vm.value = value
    try:
        return contract.create_charter(title, json.dumps(signals), definition, hexof(heir), dormancy, grace, bond,
                                       [hexof(o) for o in co_owners])
    finally:
        vm.value = 0


def petition(vm, contract, who, cid, bond=GEN, statement="The repo has been silent since January and the team is gone."):
    vm.sender = who
    vm.value = bond
    try:
        return contract.petition(cid, statement)
    finally:
        vm.value = 0
