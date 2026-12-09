"use client";

import { Button, ErrorText } from "@/components/ui";
import { useFormAction } from "@/components/use-form-action";
import type { FormResult } from "@/lib/form-result";

/**
 * A one-button form for the maintenance actions (catalog import and re-sync,
 * the built-in finishers): a pending label while the action runs, an optional
 * confirm first (Re-sync overwrites edited muscle scores), and the action's
 * failure beside the button. These are multi-step writes that can stop
 * part-way, so the message has to land where the tap was — a thrown one
 * would replace the page, and in production wouldn't even say what failed.
 */
export function MaintenanceForm({
  action,
  label,
  pendingLabel,
  confirmText,
  variant = "secondary",
}: {
  action: () => Promise<FormResult>;
  label: string;
  pendingLabel: string;
  confirmText?: string;
  variant?: "primary" | "secondary";
}) {
  const { error, pending, onSubmit } = useFormAction(action);
  return (
    <form onSubmit={onSubmit} className="flex flex-wrap items-center gap-2">
      <Button
        type="submit"
        size="sm"
        variant={variant}
        disabled={pending}
        onClick={(e) => {
          if (confirmText && !window.confirm(confirmText)) e.preventDefault();
        }}
      >
        {pending ? pendingLabel : label}
      </Button>
      <ErrorText>{error}</ErrorText>
    </form>
  );
}
