import { describe, expect, it } from "vitest";
import { fetchAllPages } from "./paging";

function fakeTable(size: number) {
  const rows = Array.from({ length: size }, (_, i) => i);
  const calls: [number, number][] = [];
  const fetchPage = async (from: number, to: number) => {
    calls.push([from, to]);
    return rows.slice(from, to + 1);
  };
  return { rows, calls, fetchPage };
}

describe("fetchAllPages", () => {
  it("reads past the page cap", async () => {
    const table = fakeTable(2500);
    expect(await fetchAllPages(table.fetchPage, 1000)).toEqual(table.rows);
    expect(table.calls).toEqual([
      [0, 999],
      [1000, 1999],
      [2000, 2999],
    ]);
  });

  it("issues one extra empty read on an exact multiple", async () => {
    const table = fakeTable(2000);
    expect(await fetchAllPages(table.fetchPage, 1000)).toHaveLength(2000);
    expect(table.calls).toHaveLength(3);
  });

  it("handles an empty table", async () => {
    const table = fakeTable(0);
    expect(await fetchAllPages(table.fetchPage, 1000)).toEqual([]);
  });
});

/** A table whose reader reports its size, like the snapshot's. `inFlight`
 *  shows whether pages were asked for together. */
function countedTable(size: number) {
  const state = { rows: Array.from({ length: size }, (_, i) => i) };
  const calls: [number, number, boolean][] = [];
  let open = 0;
  let mostOpen = 0;
  const fetchPage = async (from: number, to: number, withTotal: boolean) => {
    calls.push([from, to, withTotal]);
    open++;
    mostOpen = Math.max(mostOpen, open);
    await new Promise((resolve) => setTimeout(resolve, 1));
    open--;
    return { rows: state.rows.slice(from, to + 1), total: withTotal ? state.rows.length : null };
  };
  return { state, calls, fetchPage, mostOpen: () => mostOpen };
}

describe("fetchAllPages with a row count", () => {
  it("asks for the count once, then reads the other pages together", async () => {
    const table = countedTable(3500);
    expect(await fetchAllPages(table.fetchPage, 1000)).toEqual(table.state.rows);
    expect(table.calls).toEqual([
      [0, 999, true],
      [1000, 1999, false],
      [2000, 2999, false],
      [3000, 3999, false],
    ]);
    expect(table.mostOpen()).toBe(3); // pages 2–4 in flight at once
  });

  it("a table that fits one page is one request", async () => {
    const table = countedTable(400);
    expect(await fetchAllPages(table.fetchPage, 1000)).toHaveLength(400);
    expect(table.calls).toEqual([[0, 999, true]]);
  });

  it("an exact multiple still checks for more, as before", async () => {
    const table = countedTable(2000);
    expect(await fetchAllPages(table.fetchPage, 1000)).toEqual(table.state.rows);
    expect(table.calls.map(([from]) => from)).toEqual([0, 1000, 2000]);
  });

  it("keeps reading when the table grew after it was counted", async () => {
    const table = countedTable(2000);
    const grow = async (from: number, to: number, withTotal: boolean) => {
      const page = await table.fetchPage(from, to, withTotal);
      // 300 sets are logged right after the first page (and its count) came back.
      if (from === 0) table.state.rows = Array.from({ length: 2300 }, (_, i) => i);
      return page;
    };
    const rows = await fetchAllPages(grow, 1000);
    expect(rows).toEqual(Array.from({ length: 2300 }, (_, i) => i));
  });

  it("starts over in order when the table shrank after it was counted", async () => {
    const table = countedTable(3500);
    const shrink = async (from: number, to: number, withTotal: boolean) => {
      const page = await table.fetchPage(from, to, withTotal);
      // A session is discarded mid-read: 2,000 rows go, the offsets all move.
      if (from === 0 && withTotal) table.state.rows = table.state.rows.slice(0, 1500);
      return page;
    };
    const rows = await fetchAllPages(shrink, 1000);
    expect(rows).toEqual(Array.from({ length: 1500 }, (_, i) => i)); // no gap, nothing twice
  });

  it("falls back to one page at a time when no count comes back", async () => {
    const table = countedTable(2500);
    const noCount = async (from: number, to: number) => ({
      rows: (await table.fetchPage(from, to, false)).rows,
      total: null,
    });
    expect(await fetchAllPages(noCount, 1000)).toEqual(table.state.rows);
    expect(table.mostOpen()).toBe(1);
  });
});
