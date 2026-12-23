/** Rows per request, and a ceiling on requests so a bad response cannot loop forever. */
const PAGE_SIZE = 1000;
const MAX_PAGES = 50;

/**
 * Reads every row of a query in ordered pages. A single request stops at the
 * API's row cap without saying so, which would quietly drop the rest. The query
 * has to be ordered by something unique, or a row can slip between two pages.
 */
export async function fetchAllRows<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
  what: string,
): Promise<T[]> {
  const rows: T[] = [];
  for (let request = 0; request < MAX_PAGES; request += 1) {
    const { data, error } = await page(rows.length, rows.length + PAGE_SIZE - 1);
    if (error) throw new Error(`Failed to load ${what}: ${error.message}`);
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE_SIZE) break;
  }
  return rows;
}
