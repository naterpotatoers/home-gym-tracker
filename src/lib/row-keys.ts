/**
 * Editor rows that have no id of their own (a routine row's key is routine ×
 * position; a score row's is exercise × muscle, and the muscle is editable)
 * carry a client-only `rowKey` so React keeps a row mounted through reorders
 * and edits. It is stripped again before a snapshot or a save.
 */
export function withoutKey<T extends { rowKey: string }>({ rowKey, ...row }: T): Omit<T, "rowKey"> {
  void rowKey;
  return row;
}
