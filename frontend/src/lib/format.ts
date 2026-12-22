import { GEN } from "./genlayer";
import type { CharterState, PetitionStatus, Signal } from "./genlayer";

export function gen(amount: bigint, digits = 2): string {
  const whole = amount / GEN;
  const frac = Number(amount % GEN) / 1e18;
  return `${(Number(whole) + frac).toLocaleString("en-US", { maximumFractionDigits: digits })} GEN`;
}

export function short(address: string): string {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

export function span(seconds: number): string {
  const s = Math.max(0, seconds);
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d} day${d === 1 ? "" : "s"}${h ? ` ${h} h` : ""}`;
  if (h > 0) return `${h} h ${m} min`;
  if (m > 0) return `${m} min`;
  return `${s} s`;
}

export function date(ts: number): string {
  return new Date(ts * 1000).toLocaleString("en-GB", {
    day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC",
  }) + " UTC";
}

export function day(d: string): string {
  if (!d) return "none";
  return new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

export function daysSince(d: string, now: number): number {
  return Math.floor((now - Date.parse(`${d}T00:00:00Z`) / 1000) / 86400);
}

export const STATE_LABEL: Record<CharterState, string> = { ACTIVE: "In force", GRACE: "In grace", SUCCEEDED: "Inherited" };

export const VERDICT: Record<string, { word: string; tone: string; line: string }> = {
  alive: { word: "Alive", tone: "alive", line: "Recent public activity. The charter stays with its owners." },
  hiatus: { word: "On hiatus", tone: "hiatus", line: "Dormant, but the owners announced a pause that still covers today." },
  abandoned: { word: "Abandoned", tone: "abandoned", line: "The charter's own definition is met. Grace has begun." },
  unproven: { word: "Unproven", tone: "hiatus", line: "No signal source answered. Abandonment is never inferred from missing sources." },
};

export const PETITION_LABEL: Record<PetitionStatus, string> = {
  OPEN: "Awaiting adjudication", REJECTED: "Rejected", GRACE: "Abandoned, in grace", REVIVED: "Owners answered", SUCCEEDED: "Succession executed",
};

export function signalLabel(s: Signal): string {
  return s.type === "github" ? `${s.repo}${s.branch ? ` @ ${s.branch}` : ""}` : s.url.replace(/^https:\/\//, "");
}

export function signalHref(s: Signal): string {
  return s.type === "github" ? `https://github.com/${s.repo}${s.branch ? `/tree/${s.branch}` : ""}` : s.url;
}

export function sourceHref(id: string): string {
  if (id.startsWith("github:")) {
    const [repo, branch] = id.slice(7).split("@");
    return `https://github.com/${repo}${branch ? `/commits/${branch}` : "/commits"}`;
  }
  return id.slice(5);
}

export function sourceLabel(id: string): string {
  if (id.startsWith("github:")) return id.slice(7).replace("@", " @ ");
  return id.slice(5).replace(/^https:\/\//, "");
}
