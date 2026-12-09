/** PostgREST caps every response (Supabase's default `max_rows` is 1000) and
 *  truncates silently, so whole-table reads must page. The caller's ORDER BY
 *  must be total (end on a unique key) or rows can repeat/skip across page
 *  boundaries. */
export const PAGE_SIZE = 1000;

/** One page of a read — and, when the reader was asked for it (`withTotal`),
 *  how many rows the whole query holds. */
export type PageResult<T> = { rows: T[]; total: number | null };

type PageReader<T> = (from: number, to: number, withTotal: boolean) => PromiseLike<T[] | PageResult<T>>;

/**
 * Every row of a paged read.
 *
 * The first page asks for the total; with it, the remaining pages are
 * requested together instead of one after another — a table of N pages costs
 * two round trips, not N (set_logs grows by a page every few weeks, and it is
 * read on every page load and mid-workout). Without a total (the reader
 * returns bare rows, or the count is missing) pages are read in turn until
 * one comes back short, as they always were.
 *
 * The table can change between the count and the pages. If it grew, the last
 * counted page comes back full and reading simply continues; if it shrank, an
 * earlier page comes back short, the offsets no longer line up, and the read
 * starts over in order. Either way the result is what one-at-a-time paging
 * would have returned.
 */
export async function fetchAllPages<T>(fetchPage: PageReader<T>, pageSize = PAGE_SIZE): Promise<T[]> {
  const first = asPage(await fetchPage(0, pageSize - 1, true));
  if (first.rows.length < pageSize) return first.rows;
  if (first.total === null || first.total < first.rows.length) {
    return readInTurn(fetchPage, pageSize, first.rows);
  }

  const pageCount = Math.ceil(first.total / pageSize);
  const rest = await Promise.all(
    Array.from({ length: pageCount - 1 }, (_, i) =>
      fetchPage((i + 1) * pageSize, (i + 2) * pageSize - 1, false),
    ),
  );
  const pages = [first.rows, ...rest.map((page) => asPage(page).rows)];
  // Shrank mid-read: a page before the last is short, so later offsets moved.
  if (pages.slice(0, -1).some((page) => page.length < pageSize)) {
    return readInTurn(fetchPage, pageSize, []);
  }
  // A full last page may not be the end (an exact multiple, or it grew).
  return readInTurn(fetchPage, pageSize, pages.flat());
}

/** Pages one after another, starting after `have`, until one comes back short
 *  (`have` must be whole pages — or end on a short one, which is the end). */
async function readInTurn<T>(fetchPage: PageReader<T>, pageSize: number, have: T[]): Promise<T[]> {
  const rows = have;
  if (rows.length % pageSize !== 0) return rows;
  for (let from = rows.length; ; from += pageSize) {
    const page = asPage(await fetchPage(from, from + pageSize - 1, false)).rows;
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}

function asPage<T>(result: T[] | PageResult<T>): PageResult<T> {
  return Array.isArray(result) ? { rows: result, total: null } : result;
}
