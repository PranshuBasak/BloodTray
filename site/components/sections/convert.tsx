import Image from "next/image";
import { facts } from "@/lib/facts";

export function Convert() {
  return (
    <section id="convert" className="py-24 md:py-36">
      <div className="wide">
        <div className="grid items-end gap-6 md:grid-cols-[1.4fr_1fr]">
          <h2>Drop one format, get another.</h2>
          <p className="lead">
            The Mega Converter writes {facts.formats} formats of pictures, video, sound and subtitles, one file
            or a whole batch at a time.
          </p>
        </div>
        <Image
          src="/photos/marina.webp"
          alt="Cliffs above the sea at dusk, with a striped lighthouse."
          width={1600}
          height={900}
          sizes="92vw"
          className="mt-12 rounded-xl"
        />
        <p className="mt-6 font-mono text-[clamp(1.25rem,3.4vw,2.75rem)] tracking-tight">coast.png</p>
      </div>
    </section>
  );
}
