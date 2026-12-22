import { useEffect, useState } from "react";
import type { Charter, Petition } from "../lib/genlayer";
import { getTime, listCharters, petitionsOf } from "../lib/genlayer";
import { gen, signalLabel, STATE_LABEL, VERDICT } from "../lib/format";
import { href } from "../lib/route";
import VitalStrip, { silenceOf } from "../components/VitalStrip";

type Row = { c: Charter; latest: Petition | null };

export default function Home() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        await getTime();
        const charters = await listCharters(0, 50);
        setRows(charters.map((c) => ({ c, latest: null })));
        // One read at a time: Studio limits requests per IP.
        const out: Row[] = [];
        for (const c of charters) {
          const ps = c.petition_count ? await petitionsOf(c.id) : [];
          out.push({ c, latest: ps.find((p) => p.verdict) ?? null });
          setRows([...out, ...charters.slice(out.length).map((x) => ({ c: x, latest: null }))]);
        }
      } catch (e) {
        setError(String(e).slice(0, 200));
      }
    })();
  }, []);

  const inherited = rows?.filter((r) => r.c.state === "SUCCEEDED").length ?? 0;

  return (
    <main>
      <section className="hero">
        <h1>When a project goes quiet, who inherits it?</h1>
        <p className="lede">
          Heirloom is a will for crypto projects. While you are active, you write down which public signals prove the
          project is alive, what "abandoned" means to you, and who takes over. If it ever goes silent, anyone can
          petition, and GenLayer validators read those signals themselves and rule by your own words.
        </p>
        <div className="actions">
          <a className="btn btn-primary" href={href.write}>Write a charter</a>
          <a className="btn-text" href="#how">How a petition is ruled</a>
        </div>
      </section>

      <section className="register" aria-labelledby="register">
        <div className="register-head">
          <h2 id="register">The register</h2>
          {rows && <p>{rows.length} charter{rows.length === 1 ? "" : "s"}, {inherited} inherited so far</p>}
        </div>
        {error && <p className="error" role="alert">The register could not be read from GenLayer: {error}. Reload to try again.</p>}
        {!rows && !error && <p className="muted">Reading the register from GenLayer…</p>}
        {rows?.length === 0 && <p className="muted">The register is empty. <a href={href.write}>Write the first charter.</a></p>}
        <ol className="entries">
          {rows?.map(({ c, latest }) => {
            const silence = latest ? silenceOf(latest, c.owner_active_at) : null;
            const v = latest ? VERDICT[latest.verdict] : null;
            return (
              <li key={c.id}>
                <a className={`entry state-${c.state.toLowerCase()}`} href={href.charter(c.id)}>
                  <span className="entry-name">
                    <span className="entry-title">{c.title}</span>
                    <span className="entry-signals">{c.signals.map(signalLabel).join(", ")}</span>
                  </span>
                  <span className="entry-vital">
                    {silence
                      ? <VitalStrip lastDay={silence.lastDay} gapDays={silence.gapDays} dormancy={c.min_dormancy_days} />
                      : <span className="entry-none">{c.petition_count ? "Reading the latest ruling…" : "Never petitioned"}</span>}
                  </span>
                  <span className="entry-state">
                    <span className="state-word">{STATE_LABEL[c.state]}</span>
                    <span className="entry-meta">{v ? `Last ruling: ${v.word.toLowerCase()}` : `${gen(c.balance)} held`}</span>
                  </span>
                </a>
              </li>
            );
          })}
        </ol>
      </section>

      <section id="how" className="how" aria-labelledby="how-title">
        <h2 id="how-title">How a petition is ruled</h2>
        <ol className="steps">
          <li><b>Anyone petitions.</b> They post the charter's bond and say why they think the project is gone. Only one petition can be open at a time.</li>
          <li><b>Every validator reads the signals.</b> GitHub commits and releases, blog or status feeds. Each source comes down to the date it last showed life.</li>
          <li><b>Recent life ends it.</b> If any signal, or an owner editing the charter, is newer than the charter's limit, the project is alive. No model is asked.</li>
          <li><b>Otherwise, judgment.</b> Each validator's model applies your definition to the dates and the latest posts and answers abandoned, alive or on hiatus. They have to agree.</li>
          <li><b>Grace.</b> An abandoned ruling moves nothing yet. Any owner can revive the charter until the grace period ends.</li>
          <li><b>Succession.</b> After grace, anyone can carry it out. The estate goes to the successor, and <code>current_owner()</code> answers with the successor's address.</li>
        </ol>
        <p className="aside">A source that can't be reached never decides anything: the petition waits and anyone can try again. A source that no longer exists counts as no signal, never as proof of death.</p>
      </section>
    </main>
  );
}
