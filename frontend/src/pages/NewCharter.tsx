import { useEffect, useState } from "react";
import type { Stats, Wallet } from "../lib/genlayer";
import { GEN, getStats, listCharters } from "../lib/genlayer";
import { span } from "../lib/format";
import { href } from "../lib/route";
import { STAGE_TEXT, useWrite } from "../lib/useWrite";
import Connect from "../components/Connect";

type Row = { type: "github" | "feed"; value: string; branch: string };

const TEMPLATE = "No meaningful development or communication for 120 days, with no announced hiatus explaining the silence. " +
  "Dependency bumps, typo fixes and bot commits do not count as development.";
const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const toWei = (v: string) => BigInt(Math.round(Number(v || 0) * 1e6)) * 10n ** 12n;

export default function NewCharter({ wallet, onWallet }: { wallet: Wallet | null; onWallet: (w: Wallet) => void }) {
  const [stats, setStats] = useState<Stats | null>(null);
  const [title, setTitle] = useState("");
  const [rows, setRows] = useState<Row[]>([{ type: "github", value: "", branch: "" }]);
  const [definition, setDefinition] = useState(TEMPLATE);
  const [successor, setSuccessor] = useState("");
  const [coOwners, setCoOwners] = useState("");
  const [dormancy, setDormancy] = useState("120");
  const [graceHours, setGraceHours] = useState("720");
  const [bond, setBond] = useState("1");
  const [deposit, setDeposit] = useState("5");

  useEffect(() => { getStats().then(setStats).catch(() => {}); }, []);
  const w = useWrite(wallet, async () => {});

  const signals = rows.filter((r) => r.value.trim()).map((r) =>
    r.type === "github" ? { type: "github", repo: r.value.trim().replace(/^https:\/\/github\.com\//, "").replace(/\/$/, ""), ...(r.branch.trim() ? { branch: r.branch.trim() } : {}) }
                        : { type: "feed", url: r.value.trim() });
  const owners = coOwners.split(/[\s,]+/).filter(Boolean);
  const graceSeconds = Math.round(Number(graceHours) * 3600);
  const problems = [
    !title.trim() && "a title",
    signals.length === 0 && "at least one signal",
    definition.trim().length < 20 && "a definition of at least 20 characters",
    !ADDRESS.test(successor.trim()) && "a successor address",
    owners.some((o) => !ADDRESS.test(o)) && "valid co-owner addresses",
    stats && Number(dormancy) < stats.min_dormancy_floor && `a dormancy minimum of at least ${stats.min_dormancy_floor} days`,
    stats && graceSeconds < stats.min_grace_seconds && `a grace of at least ${span(stats.min_grace_seconds)}`,
  ].filter(Boolean) as string[];

  async function submit() {
    const ok = await w.run("Charter written.", "create_charter", [
      title.trim(), JSON.stringify(signals), definition.trim(), successor.trim().toLowerCase(),
      Number(dormancy), graceSeconds, toWei(bond), owners.map((o) => o.toLowerCase()),
    ], toWei(deposit));
    if (ok) {
      const newest = await listCharters(0, 1);
      if (newest[0]) window.location.hash = href.charter(newest[0].id);
    }
  }

  const set = (i: number, patch: Partial<Row>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  return (
    <main className="new-charter">
      <p className="kicker">Write a charter</p>
      <h1>Decide now, <em>while you can.</em></h1>
      <p className="lede">Everything here is public and binding. You can amend it any time no petition is open, and amending counts as a sign of life.</p>

      <form className="form" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <label>Project name<input value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} placeholder="Acme Protocol" /></label>

        <fieldset>
          <legend>Signals of life <span className="hint">(1 to 5)</span></legend>
          {rows.map((r, i) => (
            <div className="sig-row" key={i}>
              <select aria-label="Signal type" value={r.type} onChange={(e) => set(i, { type: e.target.value as Row["type"] })}>
                <option value="github">GitHub repo</option>
                <option value="feed">RSS / Atom feed</option>
              </select>
              <input aria-label={r.type === "github" ? "owner/name" : "Feed URL"} value={r.value} onChange={(e) => set(i, { value: e.target.value })}
                placeholder={r.type === "github" ? "owner/name" : "https://blog.example.com/feed.xml"} />
              {r.type === "github" && <input aria-label="Branch (optional)" className="branch" value={r.branch} onChange={(e) => set(i, { branch: e.target.value })} placeholder="branch (optional)" />}
              {rows.length > 1 && <button type="button" className="btn btn-small" onClick={() => setRows(rows.filter((_, j) => j !== i))} aria-label="Remove signal">×</button>}
            </div>
          ))}
          {rows.length < 5 && <button type="button" className="link" onClick={() => setRows([...rows, { type: "feed", value: "", branch: "" }])}>+ Add a signal</button>}
          <p className="hint">GitHub counts commits and releases. A feed can be your blog, changelog or status page. A source that disappears is no signal, never proof of death.</p>
        </fieldset>

        <label>What "abandoned" means, in your words
          <textarea rows={4} maxLength={1200} value={definition} onChange={(e) => setDefinition(e.target.value)} />
        </label>

        <div className="grid2">
          <label>Successor address<input value={successor} onChange={(e) => setSuccessor(e.target.value)} placeholder="0x… (a DAO, a multisig, a trusted maintainer)" /></label>
          <label>Co-owners <span className="hint">(optional)</span><input value={coOwners} onChange={(e) => setCoOwners(e.target.value)} placeholder="0x…, 0x…" /></label>
          <label>Dormancy minimum, days<input inputMode="numeric" value={dormancy} onChange={(e) => setDormancy(e.target.value)} /></label>
          <label>Grace, hours<input inputMode="decimal" value={graceHours} onChange={(e) => setGraceHours(e.target.value)} />
            <span className="hint">{span(graceSeconds)}{stats ? `. This deployment allows at least ${span(stats.min_grace_seconds)}.` : ""}</span></label>
          <label>Petition bond, GEN<input inputMode="decimal" value={bond} onChange={(e) => setBond(e.target.value)} /></label>
          <label>Estate to deposit now, GEN<input inputMode="decimal" value={deposit} onChange={(e) => setDeposit(e.target.value)} /></label>
        </div>

        {!wallet && <Connect onWallet={onWallet} why="Connect to sign the charter. You become its first owner." />}
        {wallet && (
          <>
            {problems.length > 0 && <p className="hint">Still needed: {problems.join(", ")}.</p>}
            <button type="submit" className="btn btn-ink" disabled={w.busy || problems.length > 0}>Sign the charter ({deposit || 0} GEN)</button>
          </>
        )}
        {w.stage && <p className="stage" role="status">{STAGE_TEXT[w.stage]}…</p>}
        {w.error && <p className="error" role="alert">{w.error}</p>}
      </form>
      <p className="hint">Amounts are in test GEN. 1 GEN = {String(GEN)} wei.</p>
    </main>
  );
}
