import { compare } from "@/lib/compare";
import { timeText, winner } from "@/lib/race";
import { working } from "@/lib/tools";
import { cn } from "@/lib/utils";

const title = (id: string) => working.find((t) => t.id === id)?.title ?? id;

/** The measured times of these tools in both programs. */
export function SpeedTable({ tools }: { tools: string[] }) {
  const rows = tools.flatMap((id) => compare.tools.filter((t) => t.tool === id));
  return (
    <table>
      <thead>
        <tr>
          <th>Tool</th>
          <th>BloodTray</th>
          <th>QUANT</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const first = winner(row);
          return (
            <tr key={`${row.tool} ${row.option}`}>
              <td>
                {title(row.tool)}
                <span className="block text-sm text-muted-foreground/80">{row.what}</span>
              </td>
              <td className={cn("whitespace-nowrap", first === "bloodtray" && "font-semibold text-foreground")}>{timeText(row.bloodtray)}</td>
              <td className={cn("whitespace-nowrap", first === "quant" && "font-semibold text-foreground")}>{timeText(row.quant)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

const ROWS = [
  ["From the start to the window", "openMs", (n: number) => `${n} ms`],
  ["Memory, window open", "workingSetMb", (n: number) => `${n} MB`],
  ["Memory, hidden beside the clock", "hiddenWorkingSetMb", (n: number) => `${n} MB`],
  ["Memory promised by Windows", "privateMb", (n: number) => `${n} MB`],
  ["Processor, window open", "idleOpenPercent", (n: number) => `${n} % of one core`],
  ["Processor, hidden", "idleHiddenPercent", (n: number) => `${n} % of one core`],
  ["The program", "programMb", (n: number) => `${n} MB`],
  ["The setup file", "downloadMb", (n: number) => `${n} MB`],
  ["On the disk", "folderMb", (n: number) => `${n} MB`],
] as const;

/** Start, memory and rest of both programs. */
export function AppTable() {
  return (
    <table>
      <thead>
        <tr>
          <th>While nothing is done</th>
          <th>BloodTray</th>
          <th>QUANT</th>
        </tr>
      </thead>
      <tbody>
        {ROWS.map(([name, key, words]) => {
          const [ours, theirs] = [compare.app.bloodtray[key], compare.app.quant[key]];
          return (
            <tr key={key}>
              <td>{name}</td>
              <td className={cn("whitespace-nowrap", ours < theirs && "font-semibold text-foreground")}>{words(ours)}</td>
              <td className={cn("whitespace-nowrap", theirs < ours && "font-semibold text-foreground")}>{words(theirs)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
