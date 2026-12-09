/** `crypto.randomUUID` only exists in secure contexts — over plain-http LAN
 *  (iPad → dev server) it is undefined, so fall back to getRandomValues. */
export function randomSuffix(length: number): string {
  if (typeof crypto.randomUUID === "function") {
    return crypto.randomUUID().replace(/-/g, "").slice(0, length);
  }
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return [...bytes].map((b) => (b % 36).toString(36)).join("");
}

/** Random characters in a new id. 8 hex characters is 32 bits: at the
 *  ~20k set rows a year this gym logs, two sets sharing an id becomes likely
 *  within a few years — and a clashing set id fails every retry of that
 *  session's sync ("set belongs to another session"). 12 is 48 bits. Ids
 *  already stored keep their length. */
export const ID_SUFFIX_LENGTH = 12;

/** New-record ids keep the readable-slug convention: a short prefix says what
 *  the row is, a random suffix keeps it unique without a counter. */
export function newId(prefix: string): string {
  return `${prefix}_${randomSuffix(ID_SUFFIX_LENGTH)}`;
}

/** For rows the user names (routines, programs): the name is the readable part
 *  and a short suffix guards against rename collisions. */
export function slugId(prefix: string, name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 32);
  return `${prefix}_${slug || "untitled"}_${randomSuffix(4)}`;
}
