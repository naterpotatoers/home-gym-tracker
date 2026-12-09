"use client";

import type { Dispatch, SetStateAction } from "react";
import { PlusIcon, TrashIcon } from "@/components/icons";
import {
  Button,
  Caret,
  Checkbox,
  Field,
  IconButton,
  Input,
  Note,
  NumberInput,
  Select,
  summaryClass,
  toggleChipClass,
} from "@/components/ui";
import { equipment } from "@/lib/data/equipment";
import { modalities } from "@/lib/data/modalities";
import type { UnilateralMode } from "@/lib/types";
import { BAND_ROLES, UNILATERAL_MODES } from "@/lib/validate";
import { newVariantRow, type VariantRow } from "./exercise-editor-rows";

/**
 * "Variants (how it's loaded)": one card per modality the exercise can be
 * performed with — which one is the default, the equipment it needs, band
 * roles, and the rarely-touched knobs under Advanced. Exactly one variant is
 * the default; removing it hands the role to the first that remains.
 */
export function ExerciseVariantRows({
  exerciseId,
  variants,
  setVariants,
  readOnly,
}: {
  /** Names the default-variant radio group. */
  exerciseId: string;
  variants: VariantRow[];
  setVariants: Dispatch<SetStateAction<VariantRow[]>>;
  readOnly: boolean;
}) {
  const usedModalities = new Set(variants.map((v) => v.modalityId));

  function patchVariant(index: number, changes: Partial<VariantRow>) {
    setVariants((prev) => prev.map((row, i) => (i === index ? { ...row, ...changes } : row)));
  }

  /** Removing the default hands the role to the first remaining row — the
   *  save requires exactly one default. */
  function removeVariant(index: number) {
    setVariants((prev) => {
      const next = prev.filter((_, i) => i !== index);
      if (next.length > 0 && !next.some((v) => v.isDefault)) {
        next[0] = { ...next[0], isDefault: true };
      }
      return next;
    });
  }

  function addVariantRow() {
    const next = modalities.find((m) => !usedModalities.has(m.id));
    if (!next) return;
    setVariants((prev) => [...prev, newVariantRow(next.id, prev.length === 0)]);
  }

  return (
    <>
      <h3 className="text-sm font-semibold">Variants (how it&apos;s loaded)</h3>
      <Note>
        One row per way to perform it. Without at least one variant the
        exercise can&apos;t be picked in a routine or session.
      </Note>
      <div className="mt-2 space-y-3">
        {variants.map((variant, index) => (
          <div
            key={variant.rowKey}
            className="rounded-xl border border-border bg-background p-3"
          >
            <div className="flex flex-wrap items-center gap-3">
              <Select
                size="sm"
                value={variant.modalityId}
                onChange={(e) =>
                  patchVariant(index, {
                    modalityId: e.target.value as VariantRow["modalityId"],
                    bandRoles: e.target.value === "band" ? variant.bandRoles : [],
                    ...(e.target.value !== "dumbbell" && {
                      implements: null,
                      loadIncludesBodyweight: false,
                    }),
                  })
                }
                disabled={readOnly}
              >
                {modalities
                  .filter(
                    (m) => m.id === variant.modalityId || !usedModalities.has(m.id),
                  )
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
              </Select>
              <label className="flex min-h-11 items-center gap-1.5 text-sm">
                <input
                  type="radio"
                  name={`default-variant-${exerciseId}`}
                  checked={variant.isDefault}
                  onChange={() =>
                    setVariants((prev) =>
                      prev.map((v, i) => ({ ...v, isDefault: i === index })),
                    )
                  }
                  disabled={readOnly}
                  className="size-4 accent-(--color-accent)"
                />
                Default
              </label>
              {!readOnly && (
                <IconButton
                  variant="ghost"
                  size="sm"
                  className="ml-auto"
                  onClick={() => removeVariant(index)}
                  aria-label={`Remove ${
                    modalities.find((m) => m.id === variant.modalityId)?.name ??
                    variant.modalityId
                  } variant`}
                >
                  <TrashIcon size={16} />
                </IconButton>
              )}
            </div>

            <div className="mt-2">
              <span className="text-[11px] uppercase tracking-wide text-muted">
                Needs equipment
              </span>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {equipment.map((item) => {
                  const on = variant.requiredEquipment.includes(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={readOnly}
                      onClick={() =>
                        patchVariant(index, {
                          requiredEquipment: on
                            ? variant.requiredEquipment.filter((id) => id !== item.id)
                            : [...variant.requiredEquipment, item.id],
                        })
                      }
                      aria-pressed={on}
                      className={toggleChipClass(
                        on,
                        "min-h-9 pointer-coarse:min-h-11 rounded-full px-2.5 text-xs",
                      )}
                    >
                      {item.name}
                    </button>
                  );
                })}
              </div>
            </div>

            {variant.modalityId === "band" && (
              <div className="mt-2 flex flex-wrap items-center gap-x-3">
                <span className="text-[11px] uppercase tracking-wide text-muted">
                  Band roles
                </span>
                {BAND_ROLES.map((role) => (
                  <label key={role} className="flex min-h-11 items-center gap-1.5 text-sm">
                    <Checkbox
                      checked={variant.bandRoles.includes(role)}
                      onChange={(e) =>
                        patchVariant(index, {
                          bandRoles: e.target.checked
                            ? [...variant.bandRoles, role]
                            : variant.bandRoles.filter((r) => r !== role),
                        })
                      }
                      disabled={readOnly}
                    />
                    {role}
                  </label>
                ))}
              </div>
            )}

            {/* Rarely-touched knobs stay folded so the card reads at a glance. */}
            <details className="group mt-2 rounded-md border border-border">
              <summary className={summaryClass("rounded-md px-2 text-sm")}>
                <Caret /> Advanced
              </summary>
              {/* A disabled fieldset covers controls without their own
                  disabled prop (NumberInput) when the catalog is read-only. */}
              <fieldset
                disabled={readOnly}
                className="m-0 min-w-0 space-y-2 border-0 border-t border-border p-2"
              >
                <div className="flex flex-wrap items-end gap-3">
                  <Field label="Unilateral mode">
                    <Select
                      size="sm"
                      value={variant.defaultUnilateralMode}
                      onChange={(e) =>
                        patchVariant(index, {
                          defaultUnilateralMode: e.target.value as UnilateralMode,
                        })
                      }
                    >
                      {UNILATERAL_MODES.map((mode) => (
                        <option key={mode} value={mode}>
                          {mode.replace("_", " ")}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <label className="flex min-h-11 items-center gap-1.5 text-sm">
                    <Checkbox
                      checked={variant.pinRisk}
                      onChange={(e) => patchVariant(index, { pinRisk: e.target.checked })}
                    />
                    Pin risk
                  </label>
                </div>

                {variant.modalityId === "dumbbell" && (
                  <div className="flex flex-wrap items-end gap-3">
                    <Field label="Dumbbells per rep">
                      <Select
                        value={variant.implements === null ? "" : String(variant.implements)}
                        onChange={(e) =>
                          patchVariant(index, {
                            implements:
                              e.target.value === ""
                                ? null
                                : (Number(e.target.value) as 1 | 2),
                          })
                        }
                      >
                        <option value="">Auto (from unilateral mode)</option>
                        <option value="1">One</option>
                        <option value="2">Two</option>
                      </Select>
                    </Field>
                    <label className="flex min-h-11 items-center gap-1.5 text-sm">
                      <Checkbox
                        checked={variant.loadIncludesBodyweight}
                        onChange={(e) =>
                          patchVariant(index, { loadIncludesBodyweight: e.target.checked })
                        }
                      />
                      Load includes bodyweight
                    </label>
                  </div>
                )}

                <div className="flex flex-wrap items-end gap-3">
                  <Field label="Load factor override">
                    <NumberInput
                      size="sm"
                      value={variant.loadFactorOverride}
                      step={0.05}
                      min={0.05}
                      placeholder="—"
                      onChange={(v) => patchVariant(index, { loadFactorOverride: v })}
                    />
                  </Field>
                  <div className="min-w-48 flex-1">
                    <Field label="Notes">
                      <Input
                        type="text"
                        size="sm"
                        value={variant.notes}
                        onChange={(e) => patchVariant(index, { notes: e.target.value })}
                        placeholder="—"
                        className="w-full"
                      />
                    </Field>
                  </div>
                </div>
              </fieldset>
            </details>
          </div>
        ))}
      </div>
      {!readOnly && (
        <Button
          size="sm"
          className="mt-2"
          onClick={addVariantRow}
          disabled={usedModalities.size >= modalities.length}
        >
          <PlusIcon size={14} /> Add variant
        </Button>
      )}
    </>
  );
}
