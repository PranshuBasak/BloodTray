import type { ReactNode } from "react";
import { Mark } from "@/components/mark";

/** A small form in the middle of the page, and the line that answers it. */
export function Panel({ title, said, children }: { title: string; said: string; children: ReactNode }) {
  return (
    <div className="mx-auto grid min-h-[75svh] max-w-sm content-center">
      <Mark className="size-10 text-primary" />
      <h1 className="mt-6 text-3xl">{title}</h1>
      {children}
      <p role="status" className="mt-5 min-h-12 text-sm leading-relaxed text-foreground/85">
        {said}
      </p>
    </div>
  );
}
