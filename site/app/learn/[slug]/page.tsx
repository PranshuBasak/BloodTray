import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowLeft, Clock } from "lucide-react";
import { Lesson } from "@/components/learn/lesson";
import { learnModule, learnModules, learnNeighbours, moduleLabel } from "@/lib/learn/course";
import { pageMetadata } from "@/lib/page-metadata";

// Known modules are built beforehand; any other address is looked at before the answer, so that it can be a 404.
export const instant = false;

export function generateStaticParams() {
  return learnModules().map((m) => ({ slug: m.slug }));
}

export async function generateMetadata({ params }: PageProps<"/learn/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const m = learnModule(slug);
  return m ? pageMetadata(`/learn/${slug}`, `${m.title}: learn`, m.description) : {};
}

export default async function LearnModulePage({ params }: PageProps<"/learn/[slug]">) {
  const { slug } = await params;
  const m = learnModule(slug);
  if (!m) notFound();
  const { default: Content } = await import(`@/content/learn/${slug}.mdx`);
  const { next } = learnNeighbours(slug);
  return (
    <main className="wide pt-20 pb-28 md:pt-24">
      <div className="mx-auto max-w-3xl">
        <a href="/learn" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-3.5" aria-hidden /> All modules
        </a>
        <p className="learn-eyebrow mt-6 mb-3">{moduleLabel(m)}</p>
        <h1 className="text-4xl sm:text-5xl">{m.title}</h1>
        <p className="mt-4 text-lg text-muted-foreground">{m.description}</p>
        <p className="mt-3 inline-flex items-center gap-1.5 text-sm text-muted-foreground">
          <Clock className="size-3.5" aria-hidden /> about {m.hours} h · {m.steps.length} steps
          {m.quizCount > 0 && ` · ${m.quizCount} questions at the end`}
        </p>
        <div className="mt-8">
          <Lesson slug={slug} steps={m.steps} next={next ? { slug: next.slug, title: next.title } : undefined}>
            <Content />
          </Lesson>
        </div>
      </div>
    </main>
  );
}
