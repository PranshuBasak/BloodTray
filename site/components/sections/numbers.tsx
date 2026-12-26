import { facts } from "@/lib/facts";
import { byGroup, GROUP_NAMES, GROUPS, planned, working } from "@/lib/tools";

const NUMBERS = [
  [`${facts.openSeconds} s`, "from the click to the window"],
  [`< ${facts.idleCorePercent} %`, "of one processor core while it waits"],
  [`${facts.memoryMb[0]}–${facts.memoryMb[1]} MB`, "of memory"],
  [`${facts.programMb} MB`, "for the whole program"],
];

export function Numbers() {
  const done = byGroup(working);
  const later = byGroup(planned);
  const most = Math.max(...GROUPS.map((group) => done[group].length + later[group].length));
  return (
    <section id="numbers" className="flood bg-primary text-primary-foreground">
      <div className="wide py-24 md:py-36">
        <h2>Small on purpose.</h2>
        <dl className="mt-16 grid gap-x-10 gap-y-12 sm:grid-cols-2">
          {NUMBERS.map(([value, words]) => (
            <div key={words} className="flex flex-col-reverse border-t border-primary-foreground/30 pt-5">
              <dt className="mt-3 text-lg">{words}</dt>
              <dd className="font-heading text-[clamp(2.5rem,6vw,5.75rem)] leading-none tracking-[-0.03em]">
                {value}
              </dd>
            </div>
          ))}
        </dl>
        <p className="mt-10">{facts.measured}</p>

        <div className="mt-28 grid gap-14 lg:grid-cols-2">
          <div>
            <h3>
              {working.length} of {working.length + planned.length} planned tools work today
            </h3>
            <p className="mt-4 flex gap-6 text-sm" aria-hidden="true">
              <span className="flex items-center gap-2">
                <span className="size-3 rounded-[3px] bg-(--chart-1)" /> Working
              </span>
              <span className="flex items-center gap-2">
                <span className="size-3 rounded-[3px] bg-(--chart-2)" /> Still to come
              </span>
            </p>
            <table className="mt-4 w-full tabular-nums">
              <thead className="sr-only">
                <tr>
                  <th scope="col">Kind</th>
                  <th scope="col">Working</th>
                  <th scope="col">Planned</th>
                </tr>
              </thead>
              <tbody>
                {GROUPS.map((group) => {
                  const all = done[group].length + later[group].length;
                  return (
                    <tr key={group}>
                      <th scope="row" className="w-24 py-2 text-left font-normal">
                        {GROUP_NAMES[group]}
                      </th>
                      <td aria-hidden="true" className="px-3">
                        <span className="flex h-4 gap-0.5">
                          <span className="rounded-r-[3px] bg-(--chart-1)" style={{ width: `${(done[group].length / most) * 100}%` }} />
                          <span className="rounded-r-[3px] bg-(--chart-2)" style={{ width: `${(later[group].length / most) * 100}%` }} />
                        </span>
                      </td>
                      <td className="w-8 text-right font-semibold">{done[group].length}</td>
                      <td className="w-14 text-right">
                        <span aria-hidden="true">of </span>
                        <span data-all>{all}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div id="why">
            <h3>Why it exists</h3>
            <p className="mt-5 max-w-[30.1em] text-lg leading-relaxed text-pretty">
              Blood is a brand-new language, and it was making waves. I wanted to know how it holds up in a real
              app, so I rebuilt one I like in it and measured the result.
            </p>
            <p className="mt-4 max-w-[30.1em] text-lg leading-relaxed text-pretty">
              That one is{" "}
              <a className="underline underline-offset-4" href="https://github.com/noqter/QUANT">QUANT</a> by{" "}
              <a className="underline underline-offset-4" href="https://github.com/noqter">noqter</a>. The idea,
              the tools and the look started there.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
