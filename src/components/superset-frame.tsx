/**
 * How a superset reads at a glance — on the live list (solo runner, board
 * cards) and in the routine editor: its exercises sit inside one accent
 * frame with "Superset A" notched into the top edge, and each wears its
 * A1/A2 slot. Letters come from run order (supersetRuns), never the raw
 * label. Words carry the meaning; the blue outline only groups.
 */

/** The frame around a superset's members. The legend sits on the frame's
 *  top edge on a `bg-surface` patch, so the frame must sit on a surface
 *  (every list that draws one does). `status` follows the name: "round 2 of
 *  3", "3 rounds", "✓ done". */
export function SupersetFrame({
  letter,
  status,
  className = "",
  children,
}: {
  letter: string;
  status?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`relative rounded-xl border-2 border-accent ${className}`}>
      <p className="absolute -top-2.5 left-3 flex items-baseline gap-1.5 bg-surface px-1.5 text-[11px] leading-5 font-bold tracking-wide text-accent-text uppercase">
        Superset {letter}
        {status && <span className="font-mono font-semibold tracking-normal text-muted normal-case">{status}</span>}
      </p>
      {children}
    </div>
  );
}

/** "A1" — an exercise's place in its superset. Outlined, not filled: a tint
 *  sank into the lighter collapsed rows in dark mode. Muted once that
 *  exercise is done. */
export function SupersetBadge({
  letter,
  n,
  muted = false,
}: {
  letter: string;
  n: number;
  muted?: boolean;
}) {
  return (
    <span
      title={`Superset ${letter}, exercise ${n}`}
      className={`inline-flex shrink-0 items-center rounded border px-1 font-mono text-[11px] leading-4 font-bold ${
        muted ? "border-border-strong text-muted" : "border-accent text-accent-text"
      }`}
    >
      {letter}
      {n}
    </span>
  );
}
