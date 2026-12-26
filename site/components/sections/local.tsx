import Image from "next/image";
import { facts } from "@/lib/facts";

export function Local() {
  return (
    <section id="local" className="relative isolate overflow-hidden">
      <Image
        src="/photos/lighthouse-night.webp"
        alt="A lighthouse at night, its lamp and two windows lit."
        width={1600}
        height={1067}
        sizes="100vw"
        className="w-full max-md:mt-24 md:h-[110svh] md:object-cover"
      />
      <div className="wide inset-x-0 bottom-0 py-12 md:absolute md:pb-24">
        <h2 className="max-w-[9ch]">It stays on your PC.</h2>
        <p className="lead mt-6">
          Your files are worked on where they are. The one download is the voice model for Voice Split,{" "}
          {facts.voiceModelMb} MB, the first time you use it.
        </p>
      </div>
    </section>
  );
}
