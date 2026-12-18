import { describe, expect, it } from "vitest";
import { QUIZ, quizResult, quizVerdict } from "@/lib/readiness-quiz";

describe("tax readiness quiz", () => {
  it("has 5 questions worth 100 in total", () => {
    expect(QUIZ).toHaveLength(5);
    expect(QUIZ.reduce((s, q) => s + q.weight, 0)).toBe(100);
  });
  it("scores yes answers and lists fixes for no", () => {
    const all = Object.fromEntries(QUIZ.map((q) => [q.id, true]));
    expect(quizResult(all)).toEqual({ score: 100, fixes: [], answered: 5 });
    const r = quizResult({ ...all, statements: false, bills: false });
    expect(r.score).toBe(50);
    expect(r.fixes).toHaveLength(2);
  });
  it("gives a verdict per band", () => {
    expect(quizVerdict(100)).toMatch(/nearly ready/);
    expect(quizVerdict(60)).toMatch(/part of the way/);
    expect(quizVerdict(10)).toMatch(/catching up/);
  });
});
