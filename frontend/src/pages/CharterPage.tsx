import { useCallback, useEffect, useState } from "react";
import type { Charter, Petition, Wallet } from "../lib/genlayer";
import { addTestGen, EXPLORER, getBalance, getCharter, getTime, petitionsOf } from "../lib/genlayer";
import { date, day, daysSince, gen, PETITION_LABEL, short, signalHref, signalLabel, sourceHref, sourceLabel, span, STATE_LABEL, VERDICT } from "../lib/format";
import { STAGE_TEXT, useWrite } from "../lib/useWrite";
import Connect from "../components/Connect";
import VitalStrip, { silenceOf } from "../components/VitalStrip";

type Props = { id: number; wallet: Wallet | null; onWallet: (w: Wallet) => void };

export default function CharterPage({ id, wallet, onWallet }: Props) {
  const [charter, setCharter] = useState<Charter | null>(null);
  const [loaded, setLoaded] = useState<Petition[] | null>(null);
  const petitions = loaded ?? [];
  const [now, setNow] = useState(0);
  const [balance, setBalance] = useState<bigint | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [statement, setStatement] = useState("");
  const [amount, setAmount] = useState("1");

  const load = useCallback(async () => {
    try {
      setNow(await getTime());
      setCharter(await getCharter(id));
      setLoaded(await petitionsOf(id));
      if (wallet) setBalance(await getBalance(wallet.address));
    } catch (e) {
      setLoadError(String(e).slice(0, 200));
    }
  }, [id, wallet]);
  useEffect(() => { load(); }, [load]);

  const w = useWrite(wallet, load);

  if (loadError) return <main><p className="error" role="alert">Could not read charter {id}: {loadError}</p></main>;
  if (!charter) return <main><p className="muted">Reading charter {id} from GenLayer…</p></main>;

  const me = wallet?.address.toLowerCase() ?? "";
  const isOwner = charter.owners.includes(me);
  const open = petitions.find((p) => p.id === charter.open_petition);
  const inGrace = charter.state === "GRACE" && open?.status === "GRACE";
  const graceLeft = inGrace && open ? open.grace_until - now : 0;
  const ownerLast = charter.owner_active_at ? new Date(charter.owner_active_at * 1000).toISOString().slice(0, 10) : "";

  const latest = petitions.find((p) => p.verdict);
  const silence = latest ? silenceOf(latest, charter.owner_active_at) : null;

  return (
    <main className="charter-page">
      <a className="back" href="#/">Back to the register</a>

      <header className={`charter-head state-${charter.state.toLowerCase()}`}>
        <p className="charter-no">Charter {charter.id}, written {date(charter.created_at)}</p>
        <h1>{charter.title}</h1>
        <p className="charter-state"><span className="state-word">{STATE_LABEL[charter.state]}</span>
          {charter.state === "SUCCEEDED" ? ` The successor ${short(charter.current_owner)} now holds it.` : charter.state === "GRACE" ? " Judged abandoned; the owners can still answer." : ` Held by ${charter.owners.length} owner${charter.owners.length === 1 ? "" : "s"}.`}</p>
        {silence
          ? <VitalStrip size="large" lastDay={silence.lastDay} gapDays={silence.gapDays} dormancy={charter.min_dormancy_days} />
          : <p className="muted">{loaded ? "Nobody has petitioned yet, so no validator has measured its silence." : "Reading the record…"}</p>}
      </header>

      <article className="will">
        <section className="clause">
          <h2>What counts as life</h2>
          <ul className="signals">
            {charter.signals.map((s) => (
              <li key={signalLabel(s)}>
                <a href={signalHref(s)} target="_blank" rel="noreferrer">{signalLabel(s)}</a>
                <span className="muted">{s.type === "github" ? "commits and releases" : "feed posts"}</span>
              </li>
            ))}
            <li><span>An owner editing or reviving this charter</span><span className="muted">{ownerLast ? `last on ${day(ownerLast)}` : "not yet"}</span></li>
          </ul>
        </section>

        <section className="clause">
          <h2>What abandoned means</h2>
          <div>
            <blockquote className="definition">{charter.definition}</blockquote>
            <p className="note">No petition can succeed while any signal is less than {charter.min_dormancy_days} days old. Past that, validators rule by this definition.</p>
          </div>
        </section>

        <section className="clause">
          <h2>Who inherits</h2>
          <dl className="facts">
            <dt>Owners</dt><dd>{charter.owners.map((o) => <span key={o} className="addr">{short(o)}{o === me ? " (you)" : ""}</span>)}</dd>
            <dt>Successor</dt><dd><span className="addr">{short(charter.successor)}{charter.successor === me ? " (you)" : ""}</span></dd>
            <dt><code>current_owner()</code></dt><dd><span className="addr strong">{short(charter.current_owner)}</span></dd>
          </dl>
        </section>

        <section className="clause">
          <h2>The estate</h2>
          <dl className="facts">
            <dt>Held</dt><dd className="big">{gen(charter.balance)}</dd>
            <dt>Grace period</dt><dd>{span(charter.grace_seconds)}</dd>
            <dt>Petition bond</dt><dd>{gen(charter.petition_bond)}</dd>
          </dl>
        </section>
      </article>

      {inGrace && open && (
        <section className="grace-banner" role="status">
          <h2>{graceLeft > 0 ? `Judged abandoned. ${span(graceLeft)} of grace left.` : "Judged abandoned, and grace has ended."}</h2>
          <p>{graceLeft > 0
            ? "Any owner can revive the charter now. That refunds the petitioner and restarts the clock."
            : "Anyone can carry out the succession: the estate goes to the successor and current_owner() changes."}</p>
        </section>
      )}

      {charter.state !== "SUCCEEDED" && <section className="actions" aria-labelledby="act">
        <h2 id="act">Act on this charter</h2>
        {!wallet && <Connect onWallet={onWallet} why="Connect to petition, adjudicate, revive or execute. Every step is a GenLayer transaction." />}
        {wallet && (
          <p className="hint">
            You are {short(wallet.address)}{isOwner ? ", an owner" : ""}. Balance {balance === null ? "…" : gen(balance)}.{" "}
            {wallet.kind === "temporary" && <button type="button" className="link" onClick={async () => { await addTestGen(wallet.address, 5n * 10n ** 18n); load(); }}>Add 5 test GEN</button>}
          </p>
        )}

        {wallet && charter.state === "ACTIVE" && !open && !isOwner && (
          <div className="panel">
            <h3>Petition for succession</h3>
            <p className="hint">Posts the {gen(charter.petition_bond)} bond. If validators find the project alive or on hiatus, the bond goes to the project.</p>
            <label className="sr" htmlFor="statement">Your statement</label>
            <textarea id="statement" rows={3} maxLength={1000} placeholder="Why do you believe this project is abandoned by its own definition?" value={statement} onChange={(e) => setStatement(e.target.value)} />
            <button type="button" className="btn btn-ink" disabled={w.busy || statement.trim().length < 10}
              onClick={async () => { if (await w.run("Petition filed. Now ask the validators to adjudicate it.", "petition", [charter.id, statement.trim()], charter.petition_bond)) setStatement(""); }}>
              File petition
            </button>
          </div>
        )}

        {wallet && open?.status === "OPEN" && (
          <div className="panel">
            <h3>Petition {open.id} is waiting for a ruling</h3>
            <p className="quote">“{open.statement}”</p>
            <p className="hint">Anyone can ask for the verdict. Each validator fetches every signal itself; this takes a minute or two.</p>
            <button type="button" className="btn btn-ink" disabled={w.busy} onClick={() => w.run("Ruled. The verdict is in the petitions below.", "adjudicate", [open.id])}>Ask for a ruling</button>
          </div>
        )}

        {wallet && inGrace && open && isOwner && graceLeft > 0 && (
          <div className="panel">
            <h3>We're still here</h3>
            <button type="button" className="btn btn-ink" disabled={w.busy}
              onClick={() => w.run("Revived. The charter is back in force and the clock restarted.", "revive", [charter.id], 0n, [open.petitioner as `0x${string}`])}>Revive the charter</button>
          </div>
        )}

        {wallet && inGrace && open && graceLeft <= 0 && (
          <div className="panel">
            <h3>Execute the succession</h3>
            <button type="button" className="btn btn-ink" disabled={w.busy}
              onClick={() => w.run("Succession executed. The successor now holds the estate.", "execute_succession", [charter.id], 0n,
                [charter.successor as `0x${string}`, open.petitioner as `0x${string}`])}>Execute succession</button>
          </div>
        )}

        {wallet && charter.state === "ACTIVE" && (
          <div className="panel slim">
            <h3>Estate</h3>
            <div className="row">
              <label className="sr" htmlFor="amt">Amount in GEN</label>
              <input id="amt" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} style={{ width: 110 }} />
              <button type="button" className="btn" disabled={w.busy || !(Number(amount) > 0)}
                onClick={() => w.run("Deposited.", "deposit", [charter.id], BigInt(Math.round(Number(amount) * 1e6)) * 10n ** 12n)}>Deposit</button>
              {isOwner && <button type="button" className="btn" disabled={w.busy || !!open || !(Number(amount) > 0)}
                onClick={() => w.run("Withdrawn.", "withdraw", [charter.id, BigInt(Math.round(Number(amount) * 1e6)) * 10n ** 12n], 0n, [wallet.address])}>Withdraw</button>}
            </div>
          </div>
        )}

        {w.stage && <p className="stage" role="status">{STAGE_TEXT[w.stage]}…</p>}
        {w.error && <p className="error" role="alert">{w.error}</p>}
        {w.notice && <p className="notice" role="status">{w.notice}</p>}
      </section>}

      <section aria-labelledby="record">
        <h2 id="record">Petitions</h2>
        {!loaded && <p className="muted">Reading the record…</p>}
        {loaded?.length === 0 && <p className="muted">No petitions yet. This charter has never been challenged.</p>}
        <ol className="petitions">
          {petitions.map((p) => {
            const v = VERDICT[p.verdict];
            return (
              <li key={p.id} className="petition">
                <div className="p-head">
                  <span className="p-id">Petition {p.id}</span>
                  <span className="p-status">{PETITION_LABEL[p.status]}</span>
                  {v && <span className={`verdict v-${v.tone}`}>{v.word}</span>}
                </div>
                <p className="quote">“{p.statement}”</p>
                <p className="hint">Filed {date(p.filed_at)} by {short(p.petitioner)}{p.decided_at ? `, decided ${date(p.decided_at)}` : ""}.</p>
                {v && (
                  <>
                    <p className="v-line">{p.status === "SUCCEEDED" ? "The charter's own definition was met and nobody answered in grace. The estate went to the successor." : p.status === "REVIVED" ? "Judged abandoned, then an owner answered in grace. The charter stayed with its owners." : v.line} <span className="ruled-by">{p.llm ? "Ruled by validator judgment." : "Ruled on dates alone; no model was asked."}</span></p>
                    <table className="sources">
                      <thead><tr><th>Signal</th><th>Last sign of life</th><th>Days before the ruling</th></tr></thead>
                      <tbody>
                        {p.sources.map((s) => (
                          <tr key={s.id}>
                            <td><a href={sourceHref(s.id)} target="_blank" rel="noreferrer">{sourceLabel(s.id)}</a></td>
                            <td>{s.status === "missing" ? <i>not found</i> : day(s.last_day)}</td>
                            <td>{s.last_day ? daysSince(s.last_day, p.decided_at) : "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {p.reasons.length > 0 && <ul className="reasons">{p.reasons.map((r) => <li key={r}>{r}</li>)}</ul>}
                  </>
                )}
              </li>
            );
          })}
        </ol>
        <p className="hint"><a href={`${EXPLORER}/address/${import.meta.env.VITE_HEIRLOOM_ADDRESS}`} target="_blank" rel="noreferrer">Every transaction on the explorer</a></p>
      </section>
    </main>
  );
}
