/** Names and their numbers, the most first, with a line as long as the first number. */
export function List({ title, heads, rows, note }: { title: string; heads: string[]; rows: { name: string; values: number[] }[]; note?: string }) {
  const most = Math.max(1, ...rows.map(({ values }) => values[0]));
  return (
    <section className="min-w-0">
      <table aria-label={title} className="w-full table-fixed text-[0.9375rem]">
        <thead>
          <tr className="border-b align-bottom">
            <th scope="col" className="pb-3 text-left text-lg font-semibold tracking-[-0.01em]">
              {title}
            </th>
            {heads.map((head) => (
              <th key={head} scope="col" className="w-24 pb-3 text-right text-sm font-normal text-muted-foreground">
                {head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ name, values }, i) => (
            <tr key={`${name} ${i}`}>
              <th scope="row" className="pt-3 text-left font-normal">
                <span className="block truncate" title={name}>
                  {name}
                </span>
                <span aria-hidden="true" className="mt-1.5 block h-1 rounded-full bg-primary" style={{ width: `${(values[0] / most) * 100}%` }} />
              </th>
              {values.map((value, column) => (
                <td key={heads[column]} className="pt-3 text-right align-top tabular-nums">
                  {value.toLocaleString("en")}
                </td>
              ))}
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={heads.length + 1} className="pt-3 text-muted-foreground">
                Nothing yet
              </td>
            </tr>
          )}
        </tbody>
      </table>
      {note && <p className="mt-4 text-sm text-muted-foreground">{note}</p>}
    </section>
  );
}
