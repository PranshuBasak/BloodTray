"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, CalendarCheck } from "lucide-react";
import questions from "@/content/learn-questions.json";
import { learnModule, moduleLabel } from "@/lib/learn/course";
import type { AnswerValue } from "@/lib/learn/quiz";
import { dueNow, nextDue, recordReview, type Card } from "@/lib/learn/review";
import { QuestionCard } from "./question";
import { useProgress } from "./use-progress";

const cards = new Map((questions as unknown as Card[]).map((c) => [`${c.slug} ${c.id}`, c]));

/** One question after the other, those that were wrong first. */
export function Review() {
  const [progress, change] = useProgress();
  const [now, setNow] = useState<{ card: Card; value: AnswerValue; correct: boolean } | null>(null);
  const [round, setRound] = useState({ asked: 0, right: 0 });
  const waiting = dueNow(progress).flatMap((d) => cards.get(`${d.slug} ${d.id}`) ?? []);
  const card = now?.card ?? waiting[0];

  if (!card) {
    const next = nextDue(progress);
    return (
      <div className="mt-10 rounded-xl border border-border bg-card p-8">
        <CalendarCheck className="size-8 text-good" aria-hidden />
        <p className="mt-4 text-2xl font-semibold">{round.asked ? `Done: ${round.right} of ${round.asked} right` : "Nothing to review"}</p>
        <p className="mt-2 max-w-xl text-muted-foreground">
          {next
            ? `The next question comes back on ${new Date(next).toLocaleDateString("en", { day: "numeric", month: "long" })}.`
            : "Answer some questions in the lessons. The ones you get wrong wait here at once, the others come back after a day."}
        </p>
        <Link href="/learn" className="mt-6 inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary-ink">
          Course map <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
    );
  }

  const from = learnModule(card.slug);
  const left = waiting.filter((c) => c !== card).length;
  return (
    <div className="mt-10">
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {left === 0 ? "The last one" : `${left} more after this`}
        {from && (
          <>
            {" · from "}
            <Link href={`/learn/${card.slug}#${card.step}`} className="text-foreground underline underline-offset-4">
              {moduleLabel(from)}, {from.title}
            </Link>
          </>
        )}
      </p>
      <QuestionCard
        key={`${card.slug} ${card.id} ${round.asked}`}
        q={card.q}
        qid={`${card.id} ${round.asked}`}
        saved={now ? { value: now.value, correct: now.correct } : undefined}
        onAnswer={(value, correct) => {
          setNow({ card, value, correct });
          change((p) => recordReview(p, card.slug, card.id, correct));
        }}
        onReset={() => setNow(null)}
      />
      {now && (
        <button
          type="button"
          onClick={() => (setRound((r) => ({ asked: r.asked + 1, right: r.right + (now.correct ? 1 : 0) })), setNow(null))}
          className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary-ink"
        >
          {left === 0 && now.correct ? "Finish" : "Next question"} <ArrowRight className="size-4" aria-hidden />
        </button>
      )}
    </div>
  );
}
