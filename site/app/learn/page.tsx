import { CourseMap } from "@/components/learn/course-map";
import { learnModules, totalHours } from "@/lib/learn/course";
import { pageMetadata } from "@/lib/page-metadata";

export const metadata = pageMetadata(
  "/learn",
  "Learn how BloodTray is built",
  "A free course from the first line of Blood to a Windows app with 103 tools: the language, how every tool works, how the parts are connected, and where the speed comes from.",
);

export default function LearnPage() {
  return (
    <main className="wide pt-24 pb-28 md:pt-32">
      <div className="mx-auto max-w-5xl">
        <h1 className="text-[clamp(2.5rem,6vw,4.75rem)] leading-[0.97]">Learn how BloodTray is built</h1>
        <p className="lead mt-7 max-w-[36em] text-foreground/85">
          From your first line of Blood to a Windows app with 103 tools: the language, how each tool works, how it is all
          connected, and where the speed comes from. One short step at a time, with drawings you can step through and
          questions you can answer. Your progress stays in this browser.
        </p>
        <CourseMap modules={learnModules()} hours={totalHours()} />
      </div>
    </main>
  );
}
