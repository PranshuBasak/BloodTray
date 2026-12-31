import Image from "next/image";
import { Doc } from "@/components/pages/doc";
import { facts } from "@/lib/facts";
import { pageMetadata } from "@/lib/page-metadata";
import { creator, site } from "@/lib/site";
import { planned, working } from "@/lib/tools";

export const metadata = pageMetadata("/about", "About", "What BloodTray is, why it exists, what it is built with, and what it owes to QUANT by noqter.");

export default function About() {
  const all = working.length + planned.length;
  return (
    <Doc
      title="About BloodTray"
      intro={
        <p>
          BloodTray is a Windows app that sits beside the clock and does small jobs. It is also an experiment: how far
          does a brand-new programming language carry a real app?
        </p>
      }
      sections={[
        {
          id: "app",
          title: "What it is",
          body: (
            <>
              <p>
                One icon in the tray opens a window with {working.length} tools: crop a photo, take away its background,
                shrink a video, level a recording, format JSON, make a QR code. Each does one thing, and does it on your
                PC.
              </p>
              <p>
                {all} tools are planned. The {planned.length} that are missing, such as screen recording, are marked
                “Soon” in the app and on this site.
              </p>
              <Image src="/shots/window.webp" alt="BloodTray's window with its image tools." width={1960} height={1320} sizes="(min-width: 1024px) 50rem, 92vw" className="mt-8 w-full max-w-[52rem] rounded-xl border" />
            </>
          ),
        },
        {
          id: "why",
          title: "Why it exists",
          body: (
            <>
              <p>
                <a href={site.blood}>Blood</a> is very young, and it was making waves. Reading about a language tells you
                little about how it holds up, so I wanted to ride the wave and test it properly: with a window, a tray
                icon, video, pictures, PDFs and AI models, all in one program.
              </p>
              <p>
                So I took an app I like, rebuilt it in Blood and measured the result. The window is there{" "}
                {facts.openSeconds} seconds after the click. While it waits, it uses under {facts.idleCorePercent} % of
                one processor core and {facts.memoryMb[0]} to {facts.memoryMb[1]} MB of memory. The program is{" "}
                {facts.programMb} MB. {facts.measured}
              </p>
            </>
          ),
        },
        {
          id: "quant",
          title: "What it owes to QUANT",
          body: (
            <>
              <p>
                That app is <a href={site.quant}>QUANT</a> by <a href={site.noqter}>noqter</a> and its contributors. The
                idea, the choice of tools, the look, the icons and most of the words are theirs. The code of BloodTray is
                written anew. Both are under the MIT licence.
              </p>
              <p>QUANT does more than BloodTray does today. If BloodTray is missing something you need, have a look at it.</p>
            </>
          ),
        },
        {
          id: "how",
          title: "How it is built",
          body: (
            <ul>
              <li>The app is written in Blood, with small parts in C++ where Windows asks for it.</li>
              <li>ffmpeg does the video and audio work, U-2-Net finds what stands in front of a background, and Spleeter splits voice from music.</li>
              <li>A file from outside is opened in a process of its own, so a broken one cannot take the app down.</li>
              <li>This site takes its list of tools and its pictures from the app itself.</li>
              <li>
                All of it is open: <a href={site.source}>the source code is on GitHub</a>.
              </li>
            </ul>
          ),
        },
        {
          id: "who",
          title: "Who makes it",
          body: (
            <p>
              BloodTray is made by <a href="/creator">{creator.name}</a>. Problems and ideas are welcome{" "}
              <a href={site.issues}>on GitHub</a> or <a href="/contact">by email</a>.
            </p>
          ),
        },
      ]}
    />
  );
}
