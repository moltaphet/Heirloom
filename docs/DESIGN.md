# Heirloom design

## 1. What it decides

One question, asked by anyone who posts a bond: **is this project abandoned, by its own charter's
definition?** The answer moves real value (the charter's GEN) and real authority
(`current_owner()`), so the design is biased toward the owners: abandonment must be shown by
evidence that every validator sees, and even then the owners get a grace period to answer.

## 2. State machine

```
Charter:   ACTIVE ──petition──▶ ACTIVE (petition OPEN)
           ACTIVE (OPEN) ──adjudicate: alive / hiatus / unproven──▶ ACTIVE   (bond → charter balance)
           ACTIVE (OPEN) ──adjudicate: abandoned──▶ GRACE
           GRACE ──revive (owner, before grace_until)──▶ ACTIVE            (bond → petitioner)
           GRACE ──execute_succession (anyone, after grace_until)──▶ SUCCEEDED
                       balance → successor, bond → petitioner, current_owner = successor
```

| Rule | Why |
|---|---|
| One open petition per charter | The answer is about one moment; parallel petitions would race |
| Owners cannot petition their own charter | Avoids a team "inheriting" from itself to dodge co-owners |
| Amend and withdraw pause while a petition is open | Owners cannot move the goalposts or empty the vault mid-case |
| Creating a charter is not a life signal; amending and reviving are | Writing a will proves nothing; changing it, or answering a petition, does |
| A rejected petition's bond goes to the charter | Petitions cost something, so they are not spam |
| A revived petition's bond is refunded | The petition did its job: the owners were silent until asked |
| Floors set at deploy: `min_grace_seconds`, `min_dormancy_floor` | Production deploys use 30 days and 30 days. The public demo lowers the grace floor so the full flow can be shown live |

## 3. Signals

A charter lists 1 to 5 public signals:

| Type | What a validator fetches | Activity day |
|---|---|---|
| `github` | `github.com/<repo>/commits[/<branch>].atom` and `github.com/<repo>/releases.atom` | newest commit or release |
| `feed` | any RSS 2.0 or Atom URL (blog, status page, changelog) | newest entry |

GitHub's Atom feeds are used instead of the REST API because they have no per-IP quota that five
validators fetching at once could hit, and they carry the commit title, which the judgment step
reads. Every validator reduces each source to `{id, status: ok|missing, last_day}` plus a few
dated one-line notes (newest commits, releases and feed entries).

Failure semantics:

- **404 / 410:** the source is `missing`. That is "no signal", never a death signal.
- **Any other failure:** `[TRANSIENT]`. The whole adjudication fails and the petition stays
  `OPEN` for another attempt. **An outage can never approve a petition.**
- **Every source missing:** verdict `unproven`, petition rejected. Abandonment is never inferred
  from sources that no longer answer.

## 4. Deciding: deterministic first, judgment second

1. **Guard (no LLM).** `newest = max(last_day of every source, owners' last amend/revive)`. If
   `today − newest < min_dormancy_days`, the verdict is `alive`. Most petitions against live
   projects end here, cheaply and exactly.
2. **Judgment (LLM).** Otherwise the prompt gives the charter's definition (written by the owners
   while alive), today's date, the per-source days, the latest notes, and the petitioner's
   statement. Notes and statement are wrapped in `» «` and declared data, never instructions.
   The model answers `{"verdict": "abandoned|alive|hiatus", "last_meaningful_activity", "reasons"}`
   and is told to prefer not-abandoned when unsure, and that trivial housekeeping is not life.

## 5. Validator equivalence

A validator re-runs the whole pipeline and agrees only if:

| Field | Rule |
|---|---|
| `sources` (every id, status and day) | exactly equal |
| `notes` | exactly equal |
| `llm` (guard or judgment) | exactly equal |
| `verdict` | exactly equal |
| `last_activity_day` | exactly equal when the guard decided; within **±7 days** when an LLM did |
| `reasons` | not compared (free text) |

If the leader failed: validators agree on the same `[EXPECTED]`/`[EXTERNAL]` message, on any
`[TRANSIENT]` pair (both saw an outage; nothing is decided), and on any `[LLM_ERROR]` pair.

## 6. Money

All value moves with `gl.chain.Account(addr).emit_transfer(v)`. The transactions that send GEN
need an external-message fee allocation per recipient (`scripts/fees.py`):

| Write | Recipients |
|---|---|
| `withdraw` | the owner |
| `revive` | the petitioner (bond refund) |
| `execute_succession` | the successor and the petitioner |

`balance` is tracked per charter, so one contract holds many charters without mixing their funds.

## 7. Limits

- At most 5 owners, 5 signals, a 1,200-character definition, a 1,000-character petition statement.
- Dormancy minimum: floor (30 in production) to 3,650 days. Grace: floor to 365 days.
- Notes: 3 commits and 2 releases per repo, 4 entries per feed, 280 characters each.

## 8. Not in the MVP

- An EVM adapter that reads `current_owner()` from GenLayer.
- Partial succession (different assets to different heirs).
- Holder-vote successors ("the fork the holders endorse").
