"use client";

import { useState } from "react";
import { NutritionLog } from "@/components/nutrition-log";
import { Button, Card, IconButton, Input } from "@/components/ui";
import type { FormResult } from "@/lib/form-result";
import type { RecentFood } from "@/lib/nutrition";
import { addDaysIso } from "@/lib/periods";
import type { ClientId, Food, FoodLog } from "@/lib/types";
import { BpForm, WeighInForm } from "./forms";

/**
 * The Log tab: one day picker at the top drives the body-weight line, the
 * blood-pressure line and the food log, so "log for Tuesday" is one choice,
 * not three. Key it by
 * client at the call site so the day and any half-built plate reset on a
 * person switch.
 */
export function LogPane({
  clientId,
  today,
  weighInAction,
  weighIns,
  bpAction,
  bp,
  nowTime,
  nutrition,
  children,
}: {
  clientId: ClientId;
  today: string;
  weighInAction: (formData: FormData) => Promise<FormResult>;
  /** This client's weigh-ins (plain data) — for the per-day "logged" hint. */
  weighIns: { date: string; bodyweightLbs: number }[];
  bpAction: (formData: FormData) => Promise<FormResult>;
  /** This client's readings as text ("118/76 at 7:30 AM") — for the per-day
   *  "logged" hint. null while the bp_readings table doesn't exist yet. */
  bp: { date: string; label: string }[] | null;
  /** The gym's clock when the page rendered, "HH:MM". */
  nowTime: string;
  /** null while the nutrition tables don't exist yet. */
  nutrition: { foods: Food[]; recents: RecentFood[]; logs: FoodLog[] } | null;
  /** Server-rendered extras under the log (weigh-in and blood-pressure
   *  history). */
  children?: React.ReactNode;
}) {
  const [date, setDate] = useState(today);
  const logged = weighIns.filter((w) => w.date === date).map((w) => w.bodyweightLbs);

  return (
    <div className="mt-4 space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <IconButton
          size="sm"
          aria-label="Previous day"
          onClick={() => setDate(addDaysIso(date, -1))}
        >
          ‹
        </IconButton>
        <Input
          type="date"
          aria-label="Day"
          value={date}
          max={today}
          onChange={(e) => e.target.value && setDate(e.target.value)}
          className="w-44"
        />
        <IconButton
          size="sm"
          aria-label="Next day"
          onClick={() => setDate(addDaysIso(date, 1))}
          disabled={date >= today}
        >
          ›
        </IconButton>
        {date !== today && (
          <Button variant="ghost" onClick={() => setDate(today)}>
            Today
          </Button>
        )}
      </div>

      <Card>
        <WeighInForm action={weighInAction} date={date} logged={logged} />
      </Card>

      <Card>
        <h2 className="mb-3 text-lg font-semibold">Blood pressure</h2>
        {bp === null ? (
          <p className="rounded-md border border-warning px-3 py-2 text-xs">
            Blood pressure isn&apos;t set up yet — run{" "}
            <code className="font-mono">supabase/migrations/2026-12-08-blood-pressure.sql</code> in the
            Supabase SQL editor, then reload.
          </p>
        ) : (
          <BpForm
            key={date}
            action={bpAction}
            date={date}
            isToday={date === today}
            nowTime={nowTime}
            logged={bp.filter((r) => r.date === date).map((r) => r.label)}
          />
        )}
      </Card>

      <Card>
        <h2 className="mb-3 text-lg font-semibold">Food</h2>
        {nutrition === null ? (
          <p className="rounded-md border border-warning px-3 py-2 text-xs">
            The nutrition tables don&apos;t exist yet — run{" "}
            <code className="font-mono">supabase/schema.sql</code> in the Supabase
            SQL editor once, then reload.
          </p>
        ) : (
          <NutritionLog
            key={clientId}
            clientId={clientId}
            date={date}
            today={today}
            foods={nutrition.foods}
            recents={nutrition.recents}
            logs={nutrition.logs}
          />
        )}
      </Card>

      {children}
    </div>
  );
}
