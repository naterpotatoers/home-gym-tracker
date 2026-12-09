/** `n` held inside [min, max]. */
export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

/** A number field's text as its value: empty (or not a number) is null; a
 *  count (`integer`) keeps only its whole part — "8.5" reps is 8. */
export function parseNumberField(text: string, integer = false): number | null {
  if (text.trim() === "") return null;
  const value = Number(text);
  if (!Number.isFinite(value)) return null;
  return integer ? Math.trunc(value) : value;
}
