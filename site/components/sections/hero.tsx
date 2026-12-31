import { Fluid } from "@/components/effects/fluid";
import { Button } from "@/components/ui/button";
import { working } from "@/lib/tools";

export function Hero() {
  return (
    <section
      id="top"
      className="relative isolate flex min-h-[calc(100svh-var(--bar))] flex-col justify-center overflow-hidden"
    >
      <Fluid />
      <div className="wide w-full pt-16 pb-24">
        <div data-words className="hero-words w-fit">
          <h1 className="max-w-[6.9em] text-[clamp(3rem,8.6vw,8.5rem)] leading-[0.92]">
            {working.length} small tools, one click from the clock.
          </h1>
          <p className="lead mt-8 text-foreground/85">
            BloodTray sits in the Windows tray and does the small jobs: convert a photo, cut a clip, record the
            screen. It works on your PC and needs no account.
          </p>
          <div className="mt-10 flex flex-wrap gap-3">
            <Button asChild className="h-12 px-6 text-base font-semibold">
              <a href="#download" data-track="cta_click">Download for Windows</a>
            </Button>
            <Button asChild variant="outline" className="h-12 border-foreground/25 bg-background/40 px-6 text-base">
              <a href="#tools" data-track="cta_click">See all {working.length} tools</a>
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
