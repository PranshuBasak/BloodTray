import { Mark } from "@/components/mark";
import { planned, working } from "@/lib/tools";

const QUESTIONS = [
  ["Is it free?", "Yes. It is open source under the MIT licence."],
  [
    "Does it go online?",
    "Only when you first use Voice Split, which fetches its voice models from GitHub. There is no account and no tracking.",
  ],
  [
    "Why does Windows warn me?",
    "The app is not signed yet, and Windows says so about every new unsigned program. The download shows its SHA-256, so you can check that the file is the one published here.",
  ],
  [
    "What needs ffmpeg?",
    "The video and audio tools and the Mega Converter. Install it once with “winget install Gyan.FFmpeg”. Everything else works without it.",
  ],
  [
    "Which tools are missing?",
    `${planned.length} of the ${planned.length + working.length} planned ones, such as screen recording, clipping and online media. The app lists them as “Soon”.`,
  ],
  [
    "What is Blood?",
    "A very young programming language. Traylit is written in it to see how it does in a real Windows app.",
  ],
];

export function Download() {
  return (
    <section id="download" className="relative isolate pt-24 md:pt-36">
      <div className="wide text-center">
        <h2>Put it by your clock.</h2>
        <p className="lead mx-auto mt-6">
          Preview for Windows 10 and 11. {working.length} of {working.length + planned.length} planned tools work
          today.
        </p>
      </div>
      <div id="questions" className="wide mt-28 grid gap-10 pb-24 lg:grid-cols-[1fr_1.7fr]">
        <h3>Questions</h3>
        <div>
          {QUESTIONS.map(([question, answer]) => (
            <details key={question} className="border-t py-5">
              <summary className="cursor-pointer text-lg font-medium">{question}</summary>
              <p className="lead mt-3 max-w-[60ch]">{answer}</p>
            </details>
          ))}
        </div>
      </div>
      <footer className="border-t">
        <div className="wide flex flex-wrap items-center gap-x-8 gap-y-4 py-8 text-sm text-muted-foreground">
          <Mark className="size-6 text-foreground" />
          <p className="max-w-[70ch]">
            Inspired by and rewritten from{" "}
            <a className="text-foreground underline underline-offset-4" href="https://github.com/noqter/QUANT">QUANT</a> by{" "}
            <a className="text-foreground underline underline-offset-4" href="https://github.com/noqter">noqter</a> and its
            contributors. MIT licence.
          </p>
        </div>
      </footer>
    </section>
  );
}
