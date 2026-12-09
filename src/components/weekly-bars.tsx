/**
 * A row of weekly totals as labelled bars — running miles, walking minutes.
 * The number is always printed; the bar is just the at-a-glance shape (a jump
 * week stands out). Past eight weeks, every other date label is dropped (the
 * current week's stays) so they fit on a phone.
 */
export function WeeklyBars({
  weeks,
  ariaLabel,
  decimals,
}: {
  /** Oldest first; the last one is the current week. */
  weeks: { label: string; value: number }[];
  /** "Weekly miles, last 12 weeks". */
  ariaLabel: string;
  /** 1 for miles ("5.2"), 0 for minutes ("95"). */
  decimals: 0 | 1;
}) {
  const max = Math.max(...weeks.map((w) => w.value), 1);
  const thin = weeks.length > 8;
  return (
    <div
      className="mt-2 grid items-end gap-1"
      style={{ gridTemplateColumns: `repeat(${weeks.length}, minmax(0, 1fr))` }}
      // A group, so the name is announced (on a bare div it is ignored) and
      // each week's printed number and date are still read — `img` would
      // hide them.
      role="group"
      aria-label={ariaLabel}
    >
      {weeks.map((w, i) => (
        <div key={w.label} className="flex min-w-0 flex-col items-center gap-0.5">
          <span className={`font-mono ${thin ? "text-[10px]" : "text-[11px]"}`}>
            {w.value > 0 ? w.value.toFixed(thin && w.value >= 10 ? 0 : decimals) : "–"}
          </span>
          <div className="flex h-10 w-full items-end rounded-sm bg-track">
            <div
              className={`w-full rounded-sm ${i === weeks.length - 1 ? "bg-accent" : "bg-accent/50"}`}
              style={{ height: `${(w.value / max) * 100}%` }}
            />
          </div>
          <span className="whitespace-nowrap text-[10px] text-muted">
            {thin && (weeks.length - 1 - i) % 2 === 1 ? "\u00a0" : w.label}
          </span>
        </div>
      ))}
    </div>
  );
}
