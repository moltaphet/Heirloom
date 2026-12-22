// GenLayer access for Heirloom (genlayer-js 2.0.0, Consensus v0.6).
//
// - every write carries fees from estimateTransactionFeesForWrite;
// - a transaction counts as done only when isSuccessful(tx): status
//   ACCEPTED/FINALIZED and execution FINISHED_WITH_RETURN;
// - time comes from the contract's get_time() view, never the local clock.

import { createAccount, createClient, encodeExternalMessageFeeParams, generatePrivateKey, isSuccessful } from "genlayer-js";
import { studioDevnet, studionet } from "genlayer-js/chains";

export const CONTRACT = import.meta.env.VITE_HEIRLOOM_ADDRESS as `0x${string}`;
export const GEN = 10n ** 18n;
export const NETWORK = (import.meta.env.VITE_HEIRLOOM_NETWORK as string) === "studio-dev" ? "studio-dev" : "studionet";
const CHAIN = NETWORK === "studio-dev" ? studioDevnet : studionet;
export const EXPLORER = NETWORK === "studio-dev" ? "https://explorer-studio-dev.genlayer.com" : "https://explorer-studio.genlayer.com";

const BURNER_KEY = "heirloom.burnerKey";

type Client = ReturnType<typeof createClient>;
export type WalletKind = "metamask" | "temporary";

export interface Wallet {
  kind: WalletKind;
  address: `0x${string}`;
  client: Client;
}

const reader = createClient({ chain: CHAIN, account: createAccount(generatePrivateKey()) });

declare global {
  interface Window {
    ethereum?: { request: (args: { method: string; params?: unknown[] }) => Promise<unknown> };
  }
}

export function hasInjectedWallet(): boolean {
  return typeof window !== "undefined" && !!window.ethereum;
}

export async function connectMetaMask(): Promise<Wallet> {
  if (!window.ethereum) throw new Error("No browser wallet found. Install MetaMask or use a temporary account.");
  const accounts = (await window.ethereum.request({ method: "eth_requestAccounts" })) as string[];
  const address = accounts[0] as `0x${string}`;
  const client = createClient({ chain: CHAIN, account: address, provider: window.ethereum as never });
  await client.connect(NETWORK === "studio-dev" ? "studioDevnet" as never : "studionet");
  return { kind: "metamask", address, client };
}

export function openTemporaryAccount(): Wallet {
  let key = localStorage.getItem(BURNER_KEY) as `0x${string}` | null;
  if (!key) {
    key = generatePrivateKey();
    localStorage.setItem(BURNER_KEY, key);
  }
  const account = createAccount(key);
  return { kind: "temporary", address: account.address, client: createClient({ chain: CHAIN, account }) };
}

// ---------------------------------------------------------------- reads

const RATE_LIMITED = /rate limit|-32029|-32429|\b429\b/i;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Studio limits requests per IP (about 30 a minute). Reads are safe to repeat, so a rate-limited
// read waits and tries again instead of failing the page.
async function read<T>(functionName: string, args: unknown[] = []): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return (await reader.readContract({ address: CONTRACT, functionName, args: args as never })) as T;
    } catch (err) {
      if (attempt >= 4 || !RATE_LIMITED.test(String(err))) throw err;
      await sleep(8000 * (attempt + 1));
    }
  }
}

function plain(value: unknown): unknown {
  if (value instanceof Map) return Object.fromEntries([...value.entries()].map(([k, v]) => [k, plain(v)]));
  if (Array.isArray(value)) return value.map(plain);
  return value;
}
const big = (v: unknown) => (typeof v === "bigint" ? v : BigInt(String(v ?? 0)));
const num = (v: unknown) => Number(v ?? 0);

export type CharterState = "ACTIVE" | "GRACE" | "SUCCEEDED";
export type PetitionStatus = "OPEN" | "REJECTED" | "GRACE" | "REVIVED" | "SUCCEEDED";
export type Signal = { type: "github"; repo: string; branch: string } | { type: "feed"; url: string };
export interface Source { id: string; status: "ok" | "missing"; last_day: string }
export interface Charter {
  id: number; title: string; owners: string[]; signals: Signal[]; definition: string; successor: string;
  current_owner: string; min_dormancy_days: number; grace_seconds: number; petition_bond: bigint; balance: bigint;
  state: CharterState; created_at: number; owner_active_at: number; open_petition: number; petition_count: number;
  succeeded_at: number;
}
export interface Petition {
  id: number; charter_id: number; petitioner: string; bond: bigint; statement: string; filed_at: number;
  status: PetitionStatus; verdict: string; llm: boolean; last_activity_day: string; sources: Source[];
  reasons: string[]; decided_at: number; grace_until: number; closed_at: number;
}
export interface Stats { charters: number; petitions: number; succeeded: number; min_grace_seconds: number; min_dormancy_floor: number }

function toCharter(raw: unknown): Charter {
  const c = plain(raw) as Record<string, unknown>;
  return {
    id: num(c.id), title: String(c.title), owners: ((c.owners as unknown[]) ?? []).map(String),
    signals: ((c.signals as Record<string, unknown>[]) ?? []).map((x) =>
      x.type === "github" ? { type: "github", repo: String(x.repo), branch: String(x.branch ?? "") } : { type: "feed", url: String(x.url) }),
    definition: String(c.definition), successor: String(c.successor), current_owner: String(c.current_owner),
    min_dormancy_days: num(c.min_dormancy_days), grace_seconds: num(c.grace_seconds), petition_bond: big(c.petition_bond),
    balance: big(c.balance), state: String(c.state) as CharterState, created_at: num(c.created_at),
    owner_active_at: num(c.owner_active_at), open_petition: num(c.open_petition), petition_count: num(c.petition_count),
    succeeded_at: num(c.succeeded_at),
  };
}

function toPetition(raw: unknown): Petition {
  const p = plain(raw) as Record<string, unknown>;
  return {
    id: num(p.id), charter_id: num(p.charter_id), petitioner: String(p.petitioner), bond: big(p.bond),
    statement: String(p.statement), filed_at: num(p.filed_at), status: String(p.status) as PetitionStatus,
    verdict: String(p.verdict ?? ""), llm: Boolean(p.llm), last_activity_day: String(p.last_activity_day ?? ""),
    sources: ((p.sources as Record<string, unknown>[]) ?? []).map((s) => ({ id: String(s.id), status: String(s.status) as Source["status"], last_day: String(s.last_day ?? "") })),
    reasons: ((p.reasons as unknown[]) ?? []).map(String), decided_at: num(p.decided_at), grace_until: num(p.grace_until),
    closed_at: num(p.closed_at),
  };
}

export async function getTime(): Promise<number> {
  return num(await read("get_time"));
}

export async function getStats(): Promise<Stats> {
  const s = plain(await read("stats")) as Record<string, unknown>;
  return { charters: num(s.charters), petitions: num(s.petitions), succeeded: num(s.succeeded),
           min_grace_seconds: num(s.min_grace_seconds), min_dormancy_floor: num(s.min_dormancy_floor) };
}

export async function listCharters(offset = 0, limit = 50): Promise<Charter[]> {
  return ((plain(await read("list_charters", [offset, limit])) as unknown[]) ?? []).map(toCharter);
}

export async function getCharter(id: number): Promise<Charter> {
  return toCharter(await read("get_charter", [id]));
}

export async function petitionsOf(id: number): Promise<Petition[]> {
  return ((plain(await read("petitions_of", [id])) as unknown[]) ?? []).map(toPetition).reverse();
}

export async function getBalance(address: string): Promise<bigint> {
  return (await reader.getBalance({ address: address as `0x${string}` })) as bigint;
}

// ---------------------------------------------------------------- writes

export type Stage = "estimating" | "signing" | "deciding" | "done";

export interface WriteResult { ok: boolean; hash: string; error?: string }

// withdraw, revive and execute_succession send GEN with Account.emit_transfer: external messages paid from the
// transaction's message budget, one allocation per recipient, or the VM stops with
// `fee below_minimum`. Unused budget is refunded.
const TRANSFER_GAS = 100_000n;

async function transferOptions(client: Client, recipients: `0x${string}`[]) {
  if (recipients.length === 0) return {};
  const { policy } = await client.estimateTransactionFees();
  const maxGasPrice = (BigInt(policy.receiptGasPrice) * 12n) / 10n; // 20% over the live price
  const budget = TRANSFER_GAS * maxGasPrice;
  return {
    totalMessageFees: budget * BigInt(recipients.length),
    messageAllocations: recipients.map((recipient) => ({
      messageType: 0, // External
      onAcceptance: false,
      recipient,
      budget,
      feeParams: encodeExternalMessageFeeParams({ gasLimit: TRANSFER_GAS, maxGasPrice }),
    })),
  };
}

export async function write(
  wallet: Wallet,
  functionName: string,
  args: unknown[],
  value: bigint,
  onStage: (s: Stage) => void,
  recipients: `0x${string}`[] = [],
): Promise<WriteResult> {
  onStage("estimating");
  const options = await transferOptions(wallet.client, recipients);
  let estimate;
  try {
    estimate = await wallet.client.estimateTransactionFeesForWrite({
      address: CONTRACT, functionName, args: args as never, value, ...(options as object),
    });
  } catch (err) {
    // Studio's simulator can fail on nondeterministic writes with a server error (-32603).
    // Fall back to the generic preset: a larger deposit, the unused part is refunded.
    // Contract errors ([EXPECTED] ...) are not server errors and still stop the write.
    if (!/internal error|-32603/i.test(String(err))) throw err;
    estimate = await wallet.client.estimateTransactionFees(options as never);
  }
  onStage("signing");
  const hash = (await wallet.client.writeContract({
    address: CONTRACT, functionName, args: args as never, value,
    fees: {
      distribution: estimate.distribution,
      feeValue: estimate.feeValue,
      ...(estimate.messageAllocations ? { messageAllocations: estimate.messageAllocations } : {}),
    } as never,
  })) as string;
  onStage("deciding");
  const tx = await wallet.client.waitForTransactionReceipt({ hash: hash as never, waitUntil: "decided", interval: 3000, retries: 150 });
  onStage("done");
  const ok = isSuccessful(tx);
  return { ok, hash, error: ok ? undefined : describeFailure(tx) };
}

const MARKER = /\[(EXPECTED|EXTERNAL|TRANSIENT|LLM_ERROR)\][^\u0000"]*/;

/** The contract's own error text in a receipt: a 1-byte tag plus the message, base64, somewhere under consensus_data. */
function contractError(tx: unknown): string | null {
  const seen = new Set<unknown>();
  const stack: unknown[] = [tx];
  while (stack.length) {
    const v = stack.pop();
    if (v === null || typeof v !== "object" || seen.has(v)) {
      if (typeof v === "string") {
        const hit = v.match(MARKER);
        if (hit) return hit[0];
        if (v.length >= 8 && v.length < 4000 && /^[A-Za-z0-9+/=]+$/.test(v)) {
          try { const h = atob(v).match(MARKER); if (h) return h[0]; } catch { /* not base64 */ }
        }
      }
      continue;
    }
    seen.add(v);
    for (const child of Object.values(v as Record<string, unknown>)) stack.push(child);
  }
  return null;
}

function describeFailure(tx: unknown): string {
  const t = tx as Record<string, unknown>;
  const status = String(t.statusName ?? t.status_name ?? "");
  if (status === "UNDETERMINED") return "Validators did not agree on the verdict, so nothing was recorded. That is by design: adjudicate again and a new round of validators decides.";
  const err = contractError(tx);
  if (err?.startsWith("[TRANSIENT]")) return `A signal source was unreachable (${err.replace("[TRANSIENT] ", "")}). Outages never decide a petition: nothing was recorded, try again in a minute.`;
  if (err?.startsWith("[LLM_ERROR]")) return "A validator's model answered in the wrong shape. Nothing was recorded; try again.";
  if (err) return `The contract refused: ${err.replace(/^\[\w+\] /, "")}. Nothing changed.`;
  return "The network accepted the transaction, but the contract rejected it. Nothing changed.";
}

// Studio test networks fund accounts on request (sim_fundAccount). Test GEN only.
export async function addTestGen(address: string, amount = 2n * GEN): Promise<void> {
  await reader.request({ method: "sim_fundAccount", params: [address, Number(amount)] } as never);
}

export function explain(err: unknown): string {
  const text = err instanceof Error ? err.message : String(err);
  const m = text.match(/\[(EXPECTED|EXTERNAL|TRANSIENT|LLM_ERROR)\][^"\\]*/);
  if (m) return m[0].replace(/^\[\w+\] /, "");
  if (/user rejected|denied/i.test(text)) return "You cancelled the signature.";
  if (/rate limit|-32029|-32429|\b429\b/i.test(text)) {
    if (/per hour/i.test(text)) return "GenLayer Studio allows 500 requests an hour from one connection, and yours has used them. Reload in a few minutes.";
    return "GenLayer Studio is limiting requests from your connection right now. If your request was already sent it will still be processed: wait a minute and reload before trying again.";
  }
  return text.length > 220 ? text.slice(0, 220) + "…" : text;
}

