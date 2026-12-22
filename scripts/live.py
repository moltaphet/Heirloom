"""Heirloom live run on studio-dev, against real GitHub.

  setup     deploy (or reuse runs/live.json) with demo floors: 120 s grace, 30-day dormancy
  public    two charters on real repos, one petition each:
              - genlayerlabs/genlayer-js (releases this month)  -> alive, decided without an LLM
              - ethereum/mist (silent since 2019)                -> abandoned, then grace, then
                succession: the GEN goes to the successor and current_owner() follows
  hiatus    a dormant repo branch plus a blog feed announcing a pause -> hiatus (needs the
            fixtures in demo/ to be pushed to GitHub first)
  revive    a fresh dormant charter, judged abandoned, then revived by its owner in grace

Keys live in .env (git-ignored): HEIRLOOM_DEMO_KEY (owners), HEIRLOOM_PETITIONER_KEY,
HEIRLOOM_HEIR_KEY. State in runs/live.json.
"""
import json
import pathlib
import sys
import time

from genlayer_py import create_account

from studio import GEN, Studio

ROOT = pathlib.Path(__file__).resolve().parent.parent
STATE = ROOT / "runs" / "live.json"
ENV = ROOT / ".env"
NETWORK = "studio-dev"
GRACE = 180
DEFINITION = ("No meaningful development or communication for 120 days, with no announced hiatus "
              "explaining the silence. Trivial housekeeping does not count.")
FIXTURE_REPO = "moltaphet/Heirloom"
FIXTURE_BRANCH = "demo-paused"
FIXTURE_FEED = "https://raw.githubusercontent.com/moltaphet/Heirloom/main/demo/paused-blog.xml"

results = []


def check(name, ok, detail=""):
    results.append((name, bool(ok)))
    print("CHECK", name, "PASS" if ok else "FAIL", detail, flush=True)


def key(name: str) -> str:
    lines = ENV.read_text().splitlines() if ENV.exists() else []
    for line in lines:
        if line.startswith(f"{name}="):
            return line.split("=", 1)[1].strip()
    k = create_account().key.hex()
    ENV.write_text("\n".join([*lines, f"{name}={k}"]) + "\n")
    return k


owner = create_account(key("HEIRLOOM_DEMO_KEY"))
petitioner = create_account(key("HEIRLOOM_PETITIONER_KEY"))
heir = create_account(key("HEIRLOOM_HEIR_KEY"))
state = json.loads(STATE.read_text()) if STATE.exists() else {}
s = Studio(NETWORK, owner, state.get("contract"))


def save():
    STATE.parent.mkdir(exist_ok=True)
    STATE.write_text(json.dumps(state, indent=2))


def ensure_funds():
    for acct, need in ((owner, 30 * GEN), (petitioner, 10 * GEN)):
        if s.balance(acct.address) < need:
            s.fund(acct.address, need * 2)


def create(title, signals, deposit=3 * GEN):
    before = int(s.view("stats")["charters"])
    s.send(owner, "create_charter", [title, json.dumps(signals), DEFINITION, heir.address.lower(), 120, GRACE, GEN, []],
           value=deposit)
    cid = int(s.view("stats")["charters"])
    assert cid == before + 1, "charter not created"
    return cid


def petition(cid, statement):
    s.send(petitioner, "petition", [cid, statement], value=GEN)
    return int(s.view("get_charter", cid)["open_petition"])


def adjudicate(pid):
    r = s.send(petitioner, "adjudicate", [pid])
    return r, s.view("get_petition", pid)


def show(p):
    print("  verdict", p["verdict"], "llm", p["llm"], "last", p["last_activity_day"], flush=True)
    for src in p["sources"]:
        print("   ", src, flush=True)
    for r in p["reasons"]:
        print("    -", r, flush=True)


def phase_setup():
    ensure_funds()
    if not state.get("contract"):
        state["contract"] = s.deploy((ROOT / "contracts" / "heirloom.py").read_text(), [GRACE // 2, 30])
        save()
    print("contract", state["contract"], "owner", owner.address, "petitioner", petitioner.address, "heir", heir.address)
    print("stats", s.view("stats"))


def phase_public():
    ensure_funds()
    # 1. active project
    cid = create("GenLayer JS SDK", [{"type": "github", "repo": "genlayerlabs/genlayer-js"}])
    pid = petition(cid, "I think the GenLayer JS SDK has been abandoned; please check.")
    r, p = adjudicate(pid)
    show(p)
    check("active repo: decided", r is not None)
    check("active repo: alive without an LLM", p["verdict"] == "alive" and p["llm"] is False and p["status"] == "REJECTED")
    check("active repo: bond kept by the project", s.view("get_charter", cid)["balance"] == str(4 * GEN))
    state["active"] = {"charter": cid, "petition": pid}
    save()

    # 2. abandoned project
    cid = create("Mist browser (Ethereum)", [{"type": "github", "repo": "ethereum/mist"}])
    pid = petition(cid, "Mist has had no commits since March 2019 and no release since 2018.")
    r, p = adjudicate(pid)
    show(p)
    check("dead repo: decided", r is not None)
    check("dead repo: abandoned by LLM judgment", p["verdict"] == "abandoned" and p["llm"] is True and p["status"] == "GRACE")
    check("dead repo: sources show 2019", p["sources"][0]["last_day"].startswith("2019"))
    state["dead"] = {"charter": cid, "petition": pid}
    save()
    heir_before = s.balance(heir.address)
    s.until(int(p["grace_until"]))
    r = s.send(petitioner, "execute_succession", [cid],
               fees=lambda: s.fees_transfer([heir.address, petitioner.address]))
    c = s.view("get_charter", cid)
    check("succession executed", r is not None and c["state"] == "SUCCEEDED")
    check("current_owner follows the successor", s.view("current_owner", cid) == heir.address.lower())
    time.sleep(20)
    gained = s.balance(heir.address) - heir_before
    check("successor received the charter's GEN", gained == 3 * GEN, f"gained {gained / GEN} GEN")


def phase_hiatus():
    ensure_funds()
    cid = create("Paused Protocol (demo fixture)", [
        {"type": "github", "repo": FIXTURE_REPO, "branch": FIXTURE_BRANCH},
        {"type": "feed", "url": FIXTURE_FEED},
    ])
    pid = petition(cid, "Paused Protocol has been silent since May; I believe it is dead.")
    r, p = adjudicate(pid)
    show(p)
    check("paused project: decided", r is not None)
    check("paused project: hiatus by LLM judgment", p["verdict"] == "hiatus" and p["llm"] is True and p["status"] == "REJECTED")
    state["hiatus"] = {"charter": cid, "petition": pid}
    save()


def phase_revive():
    ensure_funds()
    cid = create("Mist wallet, revived (demo)", [{"type": "github", "repo": "ethereum/mist"}])
    pid = petition(cid, "Silent since 2019.")
    r, p = adjudicate(pid)
    check("revive: judged abandoned", p["verdict"] == "abandoned")
    r = s.send(owner, "revive", [cid], fees=lambda: s.fees_transfer([petitioner.address]))
    c, p = s.view("get_charter", cid), s.view("get_petition", pid)
    check("revive: owner answered in grace", r is not None and p["status"] == "REVIVED" and c["state"] == "ACTIVE")
    pid2 = petition(cid, "Still silent on GitHub.")
    r, p2 = adjudicate(pid2)
    show(p2)
    check("revive: the revival counts as life", p2["verdict"] == "alive" and p2["llm"] is False)
    state["revive"] = {"charter": cid, "petitions": [pid, pid2]}
    save()


if __name__ == "__main__":
    phases = {"setup": phase_setup, "public": phase_public, "hiatus": phase_hiatus, "revive": phase_revive}
    for name in sys.argv[1:] or ["setup"]:
        print("==", name, flush=True)
        phases[name]()
    print(f"\n{sum(ok for _, ok in results)}/{len(results)} checks passed")
    for name, ok in results:
        print(" ", "PASS" if ok else "FAIL", name)
