import type { Metadata } from "next";
import { Mark } from "@/components/mark";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Not found | Traylit" };

export default function NotFound() {
  return (
    <main className="wide grid min-h-[70svh] place-content-center justify-items-center py-24 text-center">
      <Mark className="size-20 text-border" />
      <h1 className="mt-10 text-[clamp(2.25rem,5.6vw,5rem)] leading-[1.02]">This light is off.</h1>
      <p className="lead mt-6">There is no page at this address. It may have moved, or never have been here.</p>
      <Button asChild className="mt-10 h-12 px-6 text-base font-semibold">
        <a href="/">Back to Traylit</a>
      </Button>
    </main>
  );
}
