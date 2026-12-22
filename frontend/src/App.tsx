import { useState } from "react";
import type { Wallet } from "./lib/genlayer";
import { CONTRACT, EXPLORER, NETWORK } from "./lib/genlayer";
import { short } from "./lib/format";
import { href, useRoute } from "./lib/route";
import Home from "./pages/Home";
import CharterPage from "./pages/CharterPage";
import NewCharter from "./pages/NewCharter";

export default function App() {
  const route = useRoute();
  const [wallet, setWallet] = useState<Wallet | null>(null);

  return (
    <>
      <header className="top">
        <a className="wordmark" href={href.home}><svg className="mark" viewBox="0 0 40 24" aria-hidden="true"><path d="M0 16h9l4-11 6 18 4-10h17" /></svg>Heirloom</a>
        <nav className="nav" aria-label="Main">
          <a href={href.home} aria-current={route.page === "home" ? "page" : undefined}>Register</a>
          <a href={href.write} aria-current={route.page === "new" ? "page" : undefined}>Write a charter</a>
          <span className="net">{wallet ? short(wallet.address) : `GenLayer ${NETWORK}`}</span>
        </nav>
      </header>

      {route.page === "home" && <Home />}
      {route.page === "charter" && <CharterPage key={route.id} id={route.id} wallet={wallet} onWallet={setWallet} />}
      {route.page === "new" && <NewCharter wallet={wallet} onWallet={setWallet} />}

      <footer className="foot">
        <p>
          Contract <a href={`${EXPLORER}/address/${CONTRACT}`} target="_blank" rel="noreferrer">{short(CONTRACT ?? "0x")}</a> on
          GenLayer {NETWORK}, GenVM v0.4. Test GEN only. Every validator reads the signals from public GitHub and RSS or Atom feeds.{" "}
          <a href="https://github.com/moltaphet/Heirloom" target="_blank" rel="noreferrer">Source</a>
        </p>
      </footer>
    </>
  );
}
