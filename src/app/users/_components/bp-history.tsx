import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import { Card, Caret, summaryClass } from "@/components/ui";
import { deleteBpReading } from "@/lib/actions/blood-pressure";
import {
  BP_CATEGORY_LABELS,
  BP_CATEGORY_RULES,
  type BpCategory,
  bpHistory,
  bpRecentAverageLabel,
} from "@/lib/blood-pressure";
import type { GymData } from "@/lib/gym-data";
import type { ClientId } from "@/lib/types";

/** Colour only reinforces the word beside every reading. Normal and low stay
 *  neutral — no green: a reading in range is not a verdict on anyone. */
const CATEGORY_CLASS: Record<BpCategory, string> = {
  very_high: "font-semibold text-danger-text",
  stage2: "text-danger-text",
  stage1: "font-semibold text-warning-text",
  elevated: "text-warning-text",
  low: "text-muted",
  normal: "text-muted",
};

/**
 * The Log tab's blood-pressure history: the newest readings with the
 * category each falls in, a 30-day average once there are two readings to
 * average, and a fold-out legend. The app records and labels; it never
 * advises. Renders nothing before the first reading.
 */
export function BpHistory({ data, client, today }: { data: GymData; client: ClientId; today: string }) {
  const rows = bpHistory(data, client, today);
  if (rows.length === 0) return null;
  const average = bpRecentAverageLabel(data, client, today);
  return (
    <Card>
      <h2 className="mb-2 text-sm font-semibold">Blood pressure history</h2>
      {average && <p className="mb-2 font-mono text-xs">{average}</p>}
      <ul className="divide-y divide-border border-t border-border text-sm">
        {rows.map((r) => {
          const when = r.time ? `${r.dayLabel}, ${r.time}` : r.dayLabel;
          return (
            <li key={r.id} className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-0.5 py-1">
              <span className="w-24 shrink-0 text-xs text-muted">{r.dayLabel}</span>
              <span className="w-16 shrink-0 font-mono text-xs text-muted">{r.time ?? "—"}</span>
              <span className="font-mono">{r.reading}</span>
              <span className={`text-xs ${CATEGORY_CLASS[r.category]}`}>{r.categoryLabel}</span>
              {r.pulse !== null && <span className="font-mono text-xs text-muted">pulse {r.pulse}</span>}
              <ConfirmDeleteButton
                action={deleteBpReading.bind(null, r.id)}
                confirmText={`Delete the ${r.reading} reading from ${when}?`}
                ariaLabel={`Delete blood pressure reading: ${r.reading}, ${when}`}
                title="Delete blood pressure reading"
              />
              {r.notes && <p className="basis-full pb-1 text-xs text-muted">{r.notes}</p>}
            </li>
          );
        })}
      </ul>
      <details className="group mt-3 rounded-lg border border-border">
        <summary className={summaryClass("rounded-lg px-3 py-1 text-xs font-semibold")}>
          <Caret /> What the words mean
        </summary>
        <div className="space-y-2 px-3 pb-3 text-xs leading-relaxed text-muted">
          <p>Read down the list — the first line that fits a reading is the word it gets.</p>
          <ul className="space-y-0.5">
            {BP_CATEGORY_RULES.map(({ category, rule }) => (
              <li key={category}>
                <span className={CATEGORY_CLASS[category]}>{BP_CATEGORY_LABELS[category]}</span> — {rule}
              </li>
            ))}
          </ul>
          <p>
            These are the American Heart Association&apos;s categories for adults; when the two numbers
            land in different categories, the higher one is shown. &ldquo;Low&rdquo; is the common
            under-90/60 convention, not part of that chart.
          </p>
          <p>
            One reading isn&apos;t a diagnosis — the numbers move with time of day, caffeine, stress and
            how you sat — and the targets your doctor gives you are the ones that count. The AHA&apos;s
            guidance for a reading over 180/120: rest a few minutes and measure again; if it is still
            that high, contact your doctor, and call 911 if it comes with chest pain, shortness of
            breath, numbness or weakness, a change in vision, or trouble speaking.
          </p>
        </div>
      </details>
    </Card>
  );
}
