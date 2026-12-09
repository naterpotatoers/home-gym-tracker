"use client";

import { useRef, useState } from "react";
import { PlusIcon, SaveIcon } from "@/components/icons";
import { Button, ErrorText, Field, Input } from "@/components/ui";
import { type FormAction, useFormAction } from "@/components/use-form-action";
import { localTimeHm } from "@/lib/periods";
import type { Client } from "@/lib/types";
import { ProfileFields } from "./profile-fields";

/** Add-person and edit-profile form. `extra` sits at the end of the button
 *  row (the edit view's delete button). */
export function ProfileForm({
  action,
  client,
  submitLabel,
  extra,
}: {
  action: FormAction;
  client?: Client;
  submitLabel: string;
  extra?: React.ReactNode;
}) {
  const { formRef, error, pending, onSubmit } = useFormAction(action);
  return (
    <form ref={formRef} onSubmit={onSubmit} className="space-y-3">
      <ProfileFields client={client} />
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" variant="primary" disabled={pending}>
          {client ? <SaveIcon size={16} /> : <PlusIcon size={16} />}
          {pending ? "Saving…" : submitLabel}
        </Button>
        {error && <ErrorText>{error}</ErrorText>}
        {extra}
      </div>
    </form>
  );
}

/** The Log tab's one-line body-weight entry. The date comes from the tab's
 *  shared day picker, so it rides along as a hidden field. */
export function WeighInForm({
  action,
  date,
  logged,
}: {
  action: FormAction;
  date: string;
  /** Entries already on this date, for the "already logged" hint. */
  logged: number[];
}) {
  const { formRef, error, pending, onSubmit } = useFormAction(action, { resetOnSuccess: true });
  return (
    <form ref={formRef} onSubmit={onSubmit} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="date" value={date} />
      <label htmlFor="bodyweightLbs" className="text-sm font-semibold">
        Body weight
      </label>
      <Input
        id="bodyweightLbs"
        type="number"
        name="bodyweightLbs"
        required
        min={50}
        max={1000}
        step={0.5}
        align="right"
        placeholder="185"
        inputMode="decimal"
        className="w-24"
      />
      <span className="text-sm text-muted">lb</span>
      <Button type="submit" variant="primary" disabled={pending}>
        {pending ? "Logging…" : "Log"}
      </Button>
      {logged.length > 0 && (
        <span className="font-mono text-xs text-muted">
          logged: {logged.map((w) => `${w} lb`).join(", ")}
        </span>
      )}
      {error && <ErrorText>{error}</ErrorText>}
    </form>
  );
}

/**
 * The Log tab's blood-pressure entry: the two numbers off the cuff, plus
 * pulse, time and a note when wanted. The date comes from the tab's shared
 * day picker (key the form by it). On today the time starts at now — and is
 * refreshed when the form is first touched, so a tab left open all morning
 * doesn't stamp the reading with the time the page loaded; on a past day it
 * starts blank, since the time isn't known.
 */
export function BpForm({
  action,
  date,
  isToday,
  nowTime,
  logged,
}: {
  action: FormAction;
  date: string;
  isToday: boolean;
  /** The gym's clock when the page rendered, "HH:MM". */
  nowTime: string;
  /** Readings already on this date ("118/76 at 7:30 AM"), for the hint. */
  logged: string[];
}) {
  const { formRef, error, pending, onSubmit } = useFormAction(action, { resetOnSuccess: true });
  const [time, setTime] = useState(isToday ? nowTime : "");
  const timeEdited = useRef(false);
  const refreshTime = () => {
    if (isToday && !timeEdited.current) setTime(localTimeHm());
  };
  return (
    <form ref={formRef} onSubmit={onSubmit} onFocus={refreshTime} className="space-y-3">
      <input type="hidden" name="date" value={date} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-[7rem_7rem_7rem_9rem]">
        <Field label="Top (SYS)">
          <Input name="systolic" inputMode="numeric" align="right" placeholder="120" required />
        </Field>
        <Field label="Bottom (DIA)">
          <Input name="diastolic" inputMode="numeric" align="right" placeholder="80" required />
        </Field>
        <Field label="Pulse (optional)">
          <Input name="pulse" inputMode="numeric" align="right" placeholder="—" />
        </Field>
        <Field label="Time (optional)">
          <Input
            type="time"
            name="time"
            value={time}
            onChange={(e) => {
              timeEdited.current = true;
              setTime(e.target.value);
            }}
          />
        </Field>
      </div>
      <Field label="Notes (optional)">
        <Input name="notes" placeholder="Which arm, after coffee, before meds…" />
      </Field>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" variant="primary" disabled={pending}>
          {pending ? "Logging…" : "Log"}
        </Button>
        {logged.length > 0 && (
          <span className="font-mono text-xs text-muted">logged: {logged.join(", ")}</span>
        )}
        {error && <ErrorText>{error}</ErrorText>}
      </div>
    </form>
  );
}
