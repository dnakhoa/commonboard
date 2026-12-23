/** The most rows the Data API gives at a time: `max_rows` in supabase/config.toml, and a hosted project's default. */
const PAGE = 1000;

type Page<Row> = PromiseLike<{ data: Row[] | null; error: unknown }>;

/**
 * Every row of a query that can pass the Data API's limit, which cuts a longer answer short without
 * saying so. `read` asks for the rows from `from` to `to`, in an order that ends in something unique:
 * otherwise a row could come twice, or not at all.
 */
export async function everyRow<Row>(read: (from: number, to: number) => Page<Row>): Promise<Row[]> {
  const rows: Row[] = [];
  for (;;) {
    const { data, error } = await read(rows.length, rows.length + PAGE - 1);
    if (error) throw error;
    if (!data) return rows;
    rows.push(...data);
    if (data.length < PAGE) return rows;
  }
}
