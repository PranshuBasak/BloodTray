import { ArrowLeft } from "lucide-react";
import { Review } from "@/components/learn/review";
import { pageMetadata } from "@/lib/page-metadata";

export const metadata = pageMetadata("/learn/review", "Review", "The questions of the course that you got wrong, and those that are worth asking again.");

export default function ReviewPage() {
  return (
    <main className="wide pt-20 pb-28 md:pt-24">
      <div className="mx-auto max-w-3xl">
        <a href="/learn" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-3.5" aria-hidden /> All modules
        </a>
        <h1 className="mt-6 text-4xl sm:text-5xl">Review</h1>
        <p className="mt-4 text-lg text-muted-foreground">
          What you got wrong comes back at once. What you knew comes back after a day, then after three, seven and
          twenty-one: just before you would forget it.
        </p>
        <Review />
      </div>
    </main>
  );
}
