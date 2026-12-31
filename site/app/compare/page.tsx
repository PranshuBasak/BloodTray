import Image from "next/image";
import { Perspectives } from "@/components/compare/perspectives";
import { AllTimes, ToolCompare } from "@/components/compare/tool-compare";
import how from "@/content/how.json";
import { ImageCompare } from "@/components/ui/image-compare";
import { compare } from "@/lib/compare";
import { pageMetadata } from "@/lib/page-metadata";
import { winner } from "@/lib/race";
import { site } from "@/lib/site";
import { working } from "@/lib/tools";

export const metadata = pageMetadata(
  "/compare",
  "Beside QUANT",
  "BloodTray and QUANT side by side: drag over the pages of all 103 tools, drag the clock over 48 measured jobs, and see where each is ahead.",
);

const count = { ahead: 0, even: 0, behind: 0 };
for (const timing of compare.tools) {
  const first = winner(timing);
  count[first === "bloodtray" ? "ahead" : first === "quant" ? "behind" : "even"]++;
}
const names = Object.fromEntries(working.map((tool) => [tool.id, tool.title]));
const { about } = compare;

export default function Compare() {
  return (
    <main className="wide pt-24 pb-28 md:pt-32">
      <header className="max-w-[60rem]">
        <h1 className="text-[clamp(2.75rem,6.6vw,6rem)] leading-[0.95]">Beside QUANT</h1>
        <p className="lead mt-8 max-w-[34em] text-foreground/85">
          BloodTray is a rewrite of <a href={site.quant} className="underline decoration-primary-ink underline-offset-4 hover:text-primary-ink">QUANT</a> in
          another language. So how do the two compare? Of {compare.tools.length} measured jobs BloodTray is faster at{" "}
          {count.ahead}, {count.even} are about even{count.behind > 0 ? `, and QUANT is faster at ${count.behind}` : ""}. With its window open QUANT needs less memory.
        </p>
      </header>

      <section className="mt-20" aria-labelledby="home">
        <h2 id="home" className="sr-only">
          The two windows
        </h2>
        <ImageCompare
          before={<Image src="/quant/window.webp" alt="QUANT’s window with its tools" width={1960} height={1320} unoptimized draggable={false} className="block h-auto w-full" />}
          after={<Image src="/shots/home.webp" alt="BloodTray’s window with its tools" width={1960} height={1320} unoptimized draggable={false} className="block h-auto w-full" />}
          tags={["QUANT", "BloodTray"]}
          low
          label="The two windows: drag to see QUANT on the left and BloodTray on the right"
          className="mx-auto max-w-5xl rounded-xl border"
        />
      </section>

      <section className="mt-28" aria-labelledby="program">
        <h2 id="program" className="text-[clamp(2rem,4vw,3.25rem)]!">
          The program itself
        </h2>
        <div className="mt-10">
          <Perspectives />
        </div>
      </section>

      <section className="mt-28" aria-labelledby="by-tool">
        <h2 id="by-tool" className="text-[clamp(2rem,4vw,3.25rem)]!">
          Tool by tool
        </h2>
        <p className="lead mt-5 mb-12">Drag the line over the pages, and drag the clock to see who is done first.</p>
        <ToolCompare tools={working} timings={compare.tools} how={how} />
      </section>

      <section className="mt-28" aria-labelledby="times">
        <h2 id="times" className="text-[clamp(2rem,4vw,3.25rem)]!">
          All times
        </h2>
        <div className="mt-10">
          <AllTimes timings={compare.tools} names={names} />
        </div>
      </section>

      <section className="mt-28 max-w-[46em]" aria-labelledby="fair">
        <h2 id="fair" className="text-[clamp(2rem,4vw,3.25rem)]!">
          How it was measured
        </h2>
        <div className="mt-8 space-y-4 text-[1.0625rem] leading-relaxed text-foreground/85">
          <p>
            On one PC: {about.processor}, {about.threads} threads, {about.memoryGb} GB of memory, Windows 11, on {about.date}. BloodTray is
            version {about.bloodtray}, which isn’t released yet, and QUANT {about.quant}, the newest when this was measured.
          </p>
          <p>
            Both did the same job with the same file and the same ffmpeg, in turns, {about.rounds} rounds after one that didn’t
            count. The number is the one in the middle. The time runs from the call that the button makes until the
            result has its name. QUANT was built from its source with its own settings.
          </p>
          <p>
            QUANT’s times for writing a JPEG are not a weakness of Rust. It hands the file to Windows in very small
            pieces, and that would be easy to mend.
          </p>
          <p>
            Not measured: anything that depends on the internet, a phone, a microphone or real time. How well something
            works isn’t in these numbers either. QUANT also runs on Linux and macOS, and it has been in use for longer.
          </p>
          <p>
            <a href={`${site.source}/tree/main/bench`} className="underline decoration-primary-ink underline-offset-4 hover:text-primary-ink">
              The programs that measured this
            </a>{" "}
            are in the repository, so you can do it again on your PC. QUANT’s pictures are from its repository and its own
            preview, under the MIT licence.
          </p>
        </div>
      </section>
    </main>
  );
}
