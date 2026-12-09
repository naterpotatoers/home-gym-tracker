"use client";

import { PlusIcon } from "@/components/icons";
import { Button, ErrorText, Input } from "@/components/ui";
import { useFormAction, type FormAction } from "@/components/use-form-action";

/**
 * "Name + New …" in a section header (new program, new routine). The action
 * redirects to the new editor on success; a failure (a name already taken,
 * the database not answering) shows beside the button, and the button is
 * disabled while it runs so a double tap can't create two.
 */
export function CreateNamedForm({
  action,
  label,
  nameLabel,
}: {
  action: FormAction;
  /** The button's text: "New program". */
  label: string;
  /** The name field's accessible name: "New program name". */
  nameLabel: string;
}) {
  const { error, pending, onSubmit } = useFormAction(action);
  return (
    <form onSubmit={onSubmit} className="flex flex-wrap items-center gap-2 pb-1">
      <Input
        type="text"
        name="name"
        required
        placeholder="Name"
        aria-label={nameLabel}
        size="sm"
        className="w-40"
      />
      <Button type="submit" variant="primary" size="sm" disabled={pending}>
        <PlusIcon size={16} /> {label}
      </Button>
      <ErrorText>{error}</ErrorText>
    </form>
  );
}
