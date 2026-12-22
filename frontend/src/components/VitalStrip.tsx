import { day } from "../lib/format";

type Props = { lastDay: string; gapDays: number; dormancy: number; size?: "row" | "large" };

/** Days of silence drawn as a pulse followed by a flat line, against the charter's dormancy minimum. */
export default function VitalStrip({ lastDay, gapDays, dormancy, size = "row" }: Props) {
  const axis = Math.max(gapDays, dormancy) * 1.12;
  const end = (gapDays / axis) * 100;
  const tick = (dormancy / axis) * 100;
  const past = gapDays >= dormancy;
  const label = `${gapDays.toLocaleString("en-US")} day${gapDays === 1 ? "" : "s"} of silence`;
  return (
    <div className={`vital vital-${size} ${past ? "is-past" : "is-short"}`} role="img"
      aria-label={`${label}; last sign of life ${day(lastDay)}; the charter allows ${dormancy} days`}>
      <svg className="pulse" viewBox="0 0 40 24" aria-hidden="true"><path d="M0 16h9l4-11 6 18 4-10h17" /></svg>
      <div className="track">
        <span className="line ok" style={{ width: `${Math.min(end, tick)}%` }} />
        {past && <span className="line flat" style={{ left: `${tick}%`, width: `${end - tick}%` }} />}
        <span className="tick" style={{ left: `${tick}%` }}><span>{dormancy}-day limit</span></span>
        <span className="end" style={{ left: `${end}%` }} />
      </div>
      <p className="vital-caption"><b>{label}</b> since {day(lastDay)}</p>
    </div>
  );
}

/** Newest sign of life a petition's ruling saw, and how many days it was before the ruling. */
export function silenceOf(p: { sources: { last_day: string }[]; decided_at: number }, ownerActiveAt: number) {
  const days = p.sources.map((s) => s.last_day).filter(Boolean);
  if (ownerActiveAt) days.push(new Date(ownerActiveAt * 1000).toISOString().slice(0, 10));
  if (!days.length || !p.decided_at) return null;
  const last = days.sort().at(-1)!;
  const gap = Math.max(0, Math.floor((p.decided_at - Date.parse(`${last}T00:00:00Z`) / 1000) / 86400));
  return { lastDay: last, gapDays: gap };
}
