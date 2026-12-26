import { ChevronDown } from "lucide-react";
import { DownloadBox } from "@/components/download-box";
import { ImageTrail } from "@/components/effects/image-trail";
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
    "Does it need anything else?",
    "The video and audio tools and the Mega Converter need ffmpeg. Install it once with “winget install Gyan.FFmpeg”. Word and Excel files need LibreOffice to become PDFs, and making a PDF smaller needs Ghostscript. Everything else works as it is.",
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

const TRAIL = [
  ["fox", 280],
  ["marina", 236],
  ["kingfisher", 278],
  ["milkyway", 280],
  ["whiteford", 280],
  ["lake", 280],
  ["quebec", 260],
] as const;

export function Download() {
  return (
    <section id="download">
      <div className="relative isolate overflow-hidden py-32 md:py-52">
        <ImageTrail pictures={TRAIL.map(([name, height]) => ({ src: `/photos/trail-${name}.webp`, width: 420, height }))} />
        <div data-words className="mx-auto w-fit max-w-full px-(--gutter) text-center">
          <h2>Put it by your clock.</h2>
          <p className="lead mx-auto mt-6 mb-10">
            Preview for Windows 10 and 11. {working.length} of {working.length + planned.length} planned tools
            work today.
          </p>
          <DownloadBox />
        </div>
      </div>
      <div id="questions" className="wide grid gap-10 pt-16 pb-28 lg:grid-cols-[1fr_1.7fr]">
        <h2 className="text-[clamp(2rem,3.4vw,3.25rem)]">Questions</h2>
        <div className="border-b">
          {QUESTIONS.map(([question, answer]) => (
            <details key={question} className="question border-t">
              <summary className="flex cursor-pointer items-center justify-between gap-6 py-5 text-lg font-medium">
                {question}
                <ChevronDown aria-hidden="true" className="chevron size-5 shrink-0 text-muted-foreground" />
              </summary>
              <p className="lead max-w-[60ch] pb-6">{answer}</p>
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
            contributors, and written in Blood. MIT licence.
          </p>
        </div>
      </footer>
    </section>
  );
}
