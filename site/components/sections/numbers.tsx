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
  return (
    <section id="numbers" className="bg-primary text-primary-foreground">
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
            <h3>
              {working.length} of {working.length + planned.length} planned tools work today
            </h3>
            <table className="mt-6 w-full tabular-nums">
              <thead>
                <tr className="text-left">
                  <th scope="col" className="py-2 font-medium">Kind</th>
                  <th scope="col" className="py-2 text-right font-medium">Working</th>
                  <th scope="col" className="py-2 text-right font-medium">Planned</th>
                </tr>
              </thead>
              <tbody>
                {GROUPS.map((group) => (
                  <tr key={group} className="border-t border-primary-foreground/30">
                    <th scope="row" className="py-2.5 text-left font-normal">{GROUP_NAMES[group]}</th>
                    <td className="text-right">{done[group].length}</td>
                    <td className="text-right">{done[group].length + later[group].length}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div id="why">
            <h3>Why it exists</h3>
            <p className="mt-5 max-w-[46ch] text-lg leading-relaxed text-pretty">
              Blood is a brand-new language, and it was making waves. I wanted to know how it holds up in a real
              app, so I rebuilt one I like in it and measured the result.
            </p>
            <p className="mt-4 max-w-[46ch] text-lg leading-relaxed text-pretty">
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
