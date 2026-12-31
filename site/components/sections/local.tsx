import { HalftonePicture } from "@/components/effects/halftone-picture";

export function Local() {
  return (
    <section id="local" className="relative isolate overflow-hidden">
      <HalftonePicture src="/photos/lighthouse-night.webp" alt="A lighthouse at night, its lamp and two windows lit." />
      <div className="wide pointer-events-none inset-x-0 bottom-0 py-12 md:absolute md:pb-[calc(18svh+2rem)]">
        <div data-words className="w-fit">
          <h2 className="max-w-[5.6em]">It stays on your PC.</h2>
          <p className="lead mt-6 text-foreground/85">
            Your files are worked on where they are. Only a tool that needs the internet uses it, such as a video
            download or the translator, and it says so first.
          </p>
        </div>
      </div>
    </section>
  );
}
