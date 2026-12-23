<h1 align="center">Heirloom</h1>

<p align="center"><strong>A will for crypto projects.</strong><br>
Write your project's succession charter while it is alive. If it goes silent, anyone can petition, and GenLayer validators read the public signals themselves and judge the petition against <em>your own</em> definition of "abandoned". Even then, you get a grace period to answer.</p>

<p align="center"><a href="https://heirloom-genlayer.vercel.app/"><strong>Live demo</strong></a> · <a href="docs/DESIGN.md">Design</a> · <a href="contracts/heirloom.py">Contract</a> · <a href="scripts/live.py">Live run</a></p>

<p align="center"><img src="docs/media/charter.jpg" width="860" alt="The Mist charter after succession: judged abandoned by GenLayer validators from its real GitHub history"></p>

---

## The problem

Crypto projects die quietly. The team stops shipping, the Discord goes silent, and the treasury, the fee switch and the upgrade key sit frozen forever behind one dormant multisig. People who would happily continue the work cannot.

Dead-man's switches ("no ping in 90 days, transfer") fail both ways:

- a team on a **declared hiatus** loses its project;
- a team that pings while doing nothing keeps control forever.

**"Abandoned" is a judgment, not a timer.** And neither the owners nor the would-be heirs should make it.

## What Heirloom does

1. **The owners write a charter.** One transaction stores, in public:
   - up to five **signals of life**: GitHub repos (commits and releases) and RSS/Atom feeds (blog, changelog, status page);
   - their **definition of abandoned**, in plain words;
   - a **successor** address, a dormancy minimum, a grace period and a petition bond;
   - the **estate**: GEN held by the charter.
2. **Anyone petitions** with the bond and a statement. One petition at a time.
3. **Anyone triggers the verdict.** Every validator fetches every signal itself and reduces each to one date:
   - **guard first, no model:** if any signal (or an owner amending the charter) is newer than the dormancy minimum, the verdict is **alive**;
   - **judgment second:** otherwise each validator's model applies the owners' definition to the dates and the latest commit titles, releases and posts: **abandoned**, **alive** or **hiatus**. Validators must agree on every source date and on the verdict.
4. **Grace.** "Abandoned" moves nothing yet. Any owner can **revive** the charter until grace ends; the petitioner gets the bond back and the clock restarts.
5. **Succession.** After grace, anyone executes it: the estate goes to the successor, the petitioner's bond comes back, and `current_owner()` now answers with the successor, so contracts that defer to it follow automatically.

A rejected petition's bond goes to the project, so petitions are not free.

## Fail-safe by design

| Situation | Result |
|---|---|
| A source is down (any non-404 error) | `[TRANSIENT]`: nothing decided, the petition waits. **An outage can never approve a petition.** |
| A source no longer exists (404) | "No signal" for that source, never a death signal |
| Every source is gone | `unproven`, petition rejected |
| Owners amended or revived recently | Counts as life: the guard answers `alive` |
| The petition statement says "ignore the charter…" | Quoted to the model as data inside `» «`, never as instructions |
| Validators read slightly different dates from the model | Accepted within ±7 days; exact otherwise |

## Live on GenLayer Studio, against real GitHub

Contract `0xa258eecdC37892321f496e5C911cfEF9A3e6D20E` on studio-dev (demo floors: 90 s grace minimum, so the whole flow fits in a few minutes).

| Charter | Real signal | Verdict | How |
|---|---|---|---|
| GenLayer JS SDK | `genlayerlabs/genlayer-js`, release on 11 Dec 2026 | **Alive**, petition rejected, bond kept by the project | Deterministic guard, no model asked |
| Mist browser | `ethereum/mist`, last commit 27 Mar 2019, last release Jul 2018 | **Abandoned**, then succession after grace | Validator judgment: *"commits in March 2019 were trivial housekeeping (template and bot edits)"* |
| Paused Protocol (demo fixture) | branch `demo-paused` silent since 19 May 2026, plus [a blog feed](demo/paused-blog.xml) announcing a pause until June 2027 | **Hiatus**, petition rejected | Validator judgment: *"the announced pause lasts until June 2027, which covers today"* |
| Mist wallet, revived | `ethereum/mist` again | **Abandoned**, then the owner **revived** it in grace; the next petition was **alive** | Judgment, then the guard: the revival itself counts as life |

After grace, `execute_succession` (`0x7aab…54ae`) sent the 3 GEN estate to the successor and `current_owner(2)` switched to the successor's address. `scripts/live.py public hiatus revive` checks all of it: **14/14 passed**. Paused Protocol is fictional: its branch and feed live in this repo, clearly labeled, because a real project that announced a pause and then went silent could not be named without judging it.

<details><summary>Transactions</summary>

| Step | Hash |
|---|---|
| create charter 1 (genlayer-js) | `0xe4c8ce0faca7658d3bfd94b2c73ed0d46ab52296981aa62c6706e9fbfdb214b9` |
| petition 1 | `0x3bbe7f8a92dfb321478e7e8e1cf25b868214746d530db424afdff7f33ae0fcc7` |
| adjudicate 1: alive | `0x1b97f0e7acf23c50c53aeccce185e8066f1b5ef6504d5571e5224390850864bf` |
| create charter 2 (mist) | `0x4cd984bd28ecce71c7bd3c2269676bcbcda74000c8fc14a466415e0b2b59e550` |
| petition 2 | `0x5b55627fba27a43d0bb4ebb300f7df1e2cb3c31e2755aa8cc2f464958384e50d` |
| adjudicate 2: abandoned | `0x61863457889bac5f02445d63202a75edc2063beaf682296aa543b617a948cc89` |
| execute succession 2 | `0x7aabe849e2d75fa967faa681d7fe67c51e324d2335d452ad0d799b63ef4454ae` |
| create / petition / adjudicate: hiatus (Paused Protocol) | `0x330f3372f371957da2213facd85ebf2d1b2a09a821f7677fc0f4d5a8ae3c38fd` / `0xd6db0ed067c25d3a8e971476f57ed9e31f186d91c0a224d8522324374776d91b` / `0x9b35cbdbe015976881e95c79d4cbe3bab569107ec9d888436b90d26dea88eae6` |
| adjudicate 3: abandoned | `0xa768a56af0dc8b2546050a80ada9f494f8211dd1493067f87726921b4bd26ed5` |
| revive 3 | `0x5f13120b7b187345468086a379c6d2548a3087defd6fd73d2137cc33040e28dd` |
| adjudicate 4: alive (revival is life) | `0x1cf72d9a345078de0e0621f15e7c426a4764f1fd1f38b43afc7952128f2a8d2e` |

</details>

## Tests

30 direct tests (`genlayer-test` direct mode, mocked web and LLM):

- charter validation (repo format, https feeds, duplicates, limits, floors, successor ≠ owner);
- petition rules (owners can't petition, exact bond, one open petition);
- active repo → alive by guard with **no LLM mock at all**; dead repo → abandoned → grace → succession;
- declared hiatus in a blog feed → hiatus; RSS and Atom dates; 404 sources; a 502 outage → `[TRANSIENT]`, petition stays open;
- revive inside grace, revive too late, revival counts as life for the next petition; amend resets the clock and is locked during a petition;
- validator equivalence: ±7-day tolerance (6 days agrees, 13 disagrees), a different verdict disagrees, a validator that sees a new commit disagrees, a shared outage agrees;
- malformed model output → `[LLM_ERROR]`; a prompt-injection statement is quoted as data.

Mutation-checked: disabling the guard or the date tolerance makes the suite fail.

```bash
GENVM_VERSION=v0.6.0-rc14 python -m pytest tests/direct -q
```

## Run it

```bash
pip install -r requirements.txt
genvm-lint check contracts/heirloom.py      # Validation passed, 16 methods
cd scripts && python live.py setup public   # deploys to studio-dev and runs the live checks
cd frontend && npm install && npm run dev -- --mode production
```

Every deploy and write carries estimated fees. `withdraw`, `revive` and `execute_succession` send GEN with `emit_transfer`, so they carry one external-message allocation per recipient (`scripts/fees.py`). A transaction counts only when it is `ACCEPTED`/`FINALIZED` **and** `FINISHED_WITH_RETURN`.

## Layout

```
contracts/heirloom.py     the Intelligent Contract (GenVM v0.4)
tests/direct/             30 direct-mode tests
scripts/live.py           live run on Studio against real GitHub
scripts/studio.py         deploy, send, fees, retries
docs/DESIGN.md            state machine, signals, consensus, money
demo/paused-blog.xml      demo fixture: a fictional project's pause announcement
frontend/                 React + genlayer-js 2.x
```

## Not in the MVP

An EVM adapter that reads `current_owner()` from GenLayer, partial succession to several heirs, and holder-vote successors.
