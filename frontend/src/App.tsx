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
        <a className="wordmark" href={href.home}><span className="seal" aria-hidden="true">H</span>Heirloom</a>
        <nav className="nav" aria-label="Main">
          <a href={href.home} aria-current={route.page === "home" ? "page" : undefined}>Charters</a>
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
          GenLayer {NETWORK}, GenVM v0.4. Test GEN only. Signals are read from public GitHub and RSS/Atom feeds by every validator.{" "}
          <a href="https://github.com/moltaphet/Heirloom" target="_blank" rel="noreferrer">Source</a>
        </p>
      </footer>
    </>
  );
}
