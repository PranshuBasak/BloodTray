import { describe, expect, it } from "vitest";
import questions from "@/content/learn-questions.json";
import { learnModules } from "@/lib/learn/course";
import { EMPTY, moduleOf, parseProgress, recordAnswer } from "@/lib/learn/progress";
import { grade, hash, type AnswerValue, type Question } from "@/lib/learn/quiz";
import { AFTER_DAYS, dueAt, nextDue, nextTurn, recordReview } from "@/lib/learn/review";

const DAY = 86_400_000;

describe("review", () => {
  it("brings a wrong answer back at once and a right one after a day", () => {
    let p = recordAnswer(EMPTY, "m", "wrong", 0, false, 1000);
    p = recordAnswer(p, "m", "right", 1, true, 1000);
    expect(dueAt(p, 1000).map((d) => d.id)).toEqual(["wrong"]);
    expect(dueAt(p, 1000 + DAY).map((d) => d.id)).toEqual(["wrong", "right"]);
    expect(nextDue(p)).toBe(1000);
  });

  it("isn't fooled by a second try in the lesson", () => {
    let p = recordAnswer(EMPTY, "m", "a", 0, false, 1000);
    p = recordAnswer(p, "m", "a", 1, true, 2000);
    expect(moduleOf(p, "m").answers.a.correct).toBe(true);
    expect(dueAt(p, 2000)).toHaveLength(1);
  });

  it("waits longer each time and starts again after a mistake", () => {
    let p = recordAnswer(EMPTY, "m", "a", 0, false, 0);
    const waits: number[] = [];
    let now = 0;
    for (let i = 0; i < 7; i++) {
      p = recordReview(p, "m", "a", true, now);
      waits.push((nextDue(p)! - now) / DAY);
      now = nextDue(p)!;
    }
    expect(waits).toEqual([1, 3, 7, 21, 60, 60, 60]);
    expect(nextTurn({ box: 4, due: 0 }, false, 5)).toEqual({ box: 0, due: 5 });
    expect(AFTER_DAYS[0]).toBe(0);
  });

  it("is kept, and anything odd is refused", () => {
    const p = recordAnswer(EMPTY, "m", "a", 0, true, 5);
    expect(parseProgress(JSON.stringify(p))).toEqual(p);
    expect(parseProgress(JSON.stringify({ v: 1, modules: { m: { review: { a: { box: -1, due: 0 } } } } }))).toBeNull();
  });

  it("knows every question of the course, by the id that the lesson gives it", () => {
    const wanted = learnModules().reduce((n, m) => n + m.checks + m.quizCount, 0);
    expect(questions).toHaveLength(wanted);
    expect(new Set(questions.map((c) => `${c.slug} ${c.id}`)).size).toBe(wanted);
    for (const { slug, step, id, q } of questions as unknown as { slug: string; step: string; id: string; q: Question }[]) {
      expect(id.slice(2)).toBe(String(hash(q.q)));
      expect(learnModules().find((m) => m.slug === slug)!.steps.map((s) => s.id)).toContain(step);
      const right: AnswerValue = q.type === "input" ? q.answer[0] : q.type === "order" ? q.items.map((_, i) => i) : q.answer;
      expect(grade(q, right), q.q).toBe(true);
    }
  });
});
