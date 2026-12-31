import { ChevronDown } from "lucide-react";
import { DownloadBox } from "@/components/download-box";
import { ImageTrail } from "@/components/effects/image-trail";
import { working } from "@/lib/tools";

const QUESTIONS = [
  ["Is it free?", "Yes. It is open source under the MIT licence."],
  [
    "Does it go online?",
    "Only for the tools that need it, and only when you use them: video downloads, the speed test, the translator, a link to a file, and helper programs that some tools fetch once. Each says so first. There is no account, and the app reports nothing to anyone.",
  ],
  [
    "Why does Windows warn me?",
    "The app is not signed yet, and Windows says so about every new unsigned program. The download shows its SHA-256, so you can check that the file is the one published here.",
  ],
  [
    "How do I update or remove it?",
    "Run the newer setup over the old one: it closes BloodTray first and keeps your settings. To remove it, use Installed apps in the Windows settings.",
  ],
  [
    "What happened to Traylit?",
    "It is the same app. It was called Traylit until version 1.0. The setup of BloodTray replaces it and takes over your settings.",
  ],
  [
    "Does it need anything else?",
    "The video and audio tools and the Mega Converter need ffmpeg. Install it once with “winget install Gyan.FFmpeg”. Word and Excel files need LibreOffice to become PDFs, and making a PDF smaller needs Ghostscript. To use your phone as a microphone in other programs you need VB-CABLE, and as a camera OBS Studio. Everything else works as it is, or fetches what it needs after asking you.",
  ],
  [
    "Is it finished?",
    `All ${working.length} tools are there. The newest, such as screen recording and the phone tools, have run on few PCs so far. If one does not work for you, please say so on GitHub.`,
  ],
  [
    "What is Blood?",
    "A very young programming language. BloodTray is written in it to see how it does in a real Windows app.",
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
            {working.length} tools for Windows 10 and 11, free and open source.
          </p>
          <DownloadBox />
        </div>
      </div>
      <div id="questions" className="wide grid gap-10 pt-16 pb-32 lg:grid-cols-[1fr_1.7fr]">
        <h2 className="text-[clamp(2rem,3.4vw,3.25rem)]">Questions</h2>
        <div className="border-b">
          {QUESTIONS.map(([question, answer]) => (
            <details key={question} className="question border-t">
              <summary className="flex cursor-pointer items-center justify-between gap-6 py-5 text-lg font-medium">
                {question}
                <ChevronDown aria-hidden="true" className="chevron size-5 shrink-0 text-muted-foreground" />
              </summary>
              <p className="lead max-w-[36.7em] pb-6">{answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
