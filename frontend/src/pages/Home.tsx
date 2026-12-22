import { useEffect, useState } from "react";
import type { Charter, Stats } from "../lib/genlayer";
import { getStats, getTime, listCharters } from "../lib/genlayer";
import { gen, signalLabel, STATE_LABEL } from "../lib/format";
import { href } from "../lib/route";

export default function Home() {
  const [charters, setCharters] = useState<Charter[] | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        await getTime();
        setStats(await getStats());
        setCharters(await listCharters(0, 50));
      } catch (e) {
        setError(String(e).slice(0, 200));
      }
    })();
  }, []);

  return (
    <main>
      <section className="hero">
        <p className="kicker">A will for crypto projects</p>
        <h1>When the team goes quiet, the project <em>shouldn't die with them.</em></h1>
        <p className="lede">
          Write your project's succession charter while it is alive: which public signals count as life, what
          "abandoned" means in your own words, and who inherits. If someone petitions, GenLayer validators read
          the signals themselves and judge the petition against your definition. Even then, you get a grace period to answer.
        </p>
        <div className="row" style={{ marginTop: 24 }}>
          <a className="btn btn-ink" href={href.write}>Write a charter</a>
          <a className="btn" href="#how">How a petition is judged</a>
        </div>
      </section>

      {stats && (
        <dl className="stats" aria-label="Totals">
          <div><dt>Charters</dt><dd>{stats.charters}</dd></div>
          <div><dt>Petitions judged</dt><dd>{stats.petitions}</dd></div>
          <div><dt>Projects inherited</dt><dd>{stats.succeeded}</dd></div>
        </dl>
      )}

      <section aria-labelledby="registry">
        <h2 id="registry" className="section-title">The registry</h2>
        {error && <p className="error" role="alert">Could not read the contract: {error}</p>}
        {!charters && !error && <p className="muted">Reading the charters from GenLayer…</p>}
        {charters?.length === 0 && <p className="muted">No charters yet. <a href={href.write}>Write the first one.</a></p>}
        <ul className="charters">
          {charters?.map((c) => (
            <li key={c.id}>
              <a className={`charter-card state-${c.state.toLowerCase()}`} href={href.charter(c.id)}>
                <span className="card-state">{STATE_LABEL[c.state]}{c.open_petition && c.state === "ACTIVE" ? " · petition open" : ""}</span>
                <span className="card-title">{c.title}</span>
                <span className="card-signals">{c.signals.map(signalLabel).join(" · ")}</span>
                <span className="card-foot">{gen(c.balance)} held · dormancy {c.min_dormancy_days} days · {c.petition_count} petition{c.petition_count === 1 ? "" : "s"}</span>
              </a>
            </li>
          ))}
        </ul>
      </section>

      <section id="how" className="how" aria-labelledby="how-title">
        <h2 id="how-title" className="section-title">How a petition is judged</h2>
        <ol className="steps">
          <li><b>Anyone petitions</b> with the charter's bond and a short statement. One petition at a time.</li>
          <li><b>Every validator reads the signals itself:</b> GitHub commits and releases, blog or status feeds. Each source becomes one date.</li>
          <li><b>Deterministic first.</b> If any signal, or an owner amending the charter, is newer than the dormancy minimum, the verdict is <i>alive</i>. No model is asked.</li>
          <li><b>Judgment second.</b> Otherwise each validator's model applies your definition to the dates and the latest announcements: <i>abandoned</i>, <i>alive</i> or <i>hiatus</i>. They must agree on the signals and the verdict.</li>
          <li><b>Grace.</b> An abandoned verdict moves nothing yet. Any owner can revive the charter until grace ends.</li>
          <li><b>Succession.</b> After grace, anyone can execute it: the GEN goes to the successor and <code>current_owner()</code> now answers with the successor's address.</li>
        </ol>
        <p className="hint">Outages never approve a petition: if a source can't be reached, nothing is decided and the petition waits for another try. A source that no longer exists counts as no signal, never as proof of death.</p>
      </section>
    </main>
  );
}
