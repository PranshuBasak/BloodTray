import { facts } from "@/lib/facts";
import { byGroup, GROUP_NAMES, GROUPS, working } from "@/lib/tools";

const NUMBERS = [
  [`${facts.openSeconds} s`, "from the click to the window"],
  [`< ${facts.idleCorePercent} %`, "of one processor core while it waits"],
  [`${facts.memoryMb[0]}–${facts.memoryMb[1]} MB`, "of memory"],
  [`${facts.programMb} MB`, "for the whole program"],
];

export function Numbers() {
  const done = byGroup(working);
  const most = Math.max(...GROUPS.map((group) => done[group].length));
  return (
    <section id="numbers" className="flood bg-primary text-primary-foreground">
      <div className="wide py-24 md:py-36">
        <h2>Small on purpose.</h2>
        <dl className="mt-16 grid gap-x-10 gap-y-12 sm:grid-cols-2">
          {NUMBERS.map(([value, words]) => (
            <div key={words} className="flex flex-col-reverse border-t border-primary-foreground/30 pt-5">
              <dt className="mt-3 text-lg">{words}</dt>
              <dd className="text-[clamp(3rem,7.4vw,7rem)] leading-none font-semibold tracking-[-0.045em]">
                {value}
              </dd>
            </div>
          ))}
        </dl>
        <p className="mt-10">{facts.measured}</p>

        <div className="mt-28 grid gap-14 lg:grid-cols-2">
          <div>
            <h3>{working.length} tools, six kinds of work</h3>
            <table className="mt-4 w-full tabular-nums">
              <thead className="sr-only">
                <tr>
                  <th scope="col">Kind</th>
                  <th scope="col">Tools</th>
                </tr>
              </thead>
              <tbody>
                {GROUPS.map((group) => (
                  <tr key={group}>
                    <th scope="row" className="w-24 py-2 text-left font-normal">
                      {GROUP_NAMES[group]}
                    </th>
                    <td aria-hidden="true" className="px-3">
                      <span className="block h-4 rounded-r-[3px] bg-primary-foreground" style={{ width: `${(done[group].length / most) * 100}%` }} />
                    </td>
                    <td className="w-8 text-right font-semibold">{done[group].length}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div id="why">
            <h3>Why it exists</h3>
            <p className="mt-5 max-w-[28.1em] text-lg leading-relaxed text-pretty">
              Blood is a brand-new language, and it was making waves. I wanted to know how it holds up in a real
              app, so I rebuilt one I like in it and measured the result.
            </p>
            <p className="mt-4 max-w-[28.1em] text-lg leading-relaxed text-pretty">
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
