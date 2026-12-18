/** Landing page "Free tax readiness check": 5 yes/no questions, a score and what to fix. Nothing is saved or sent. */
export type QuizQuestion = { id: string; q: string; fix: string; weight: number };

export const QUIZ: QuizQuestion[] = [
  { id: "statements", q: "Do you have your bank statements for all 12 months (July to June)?", fix: "Collect a statement for every month of the tax year. Missing months are the first thing a filer asks for.", weight: 30 },
  { id: "certificates", q: "Do you have the tax deduction certificates from your bank (tax taken from profit on savings)?", fix: "Ask your bank for a tax deduction certificate. That tax is already paid and you can claim it.", weight: 20 },
  { id: "salary", q: "If you get a salary, do you have your salary tax certificate? (Say yes if you don't get a salary.)", fix: "Ask your employer for your salary tax certificate for the year.", weight: 15 },
  { id: "bills", q: "Are your business bills and receipts kept in one place, not only in WhatsApp chats?", fix: "Gather your bills in one place so your expenses can be added up and proved.", weight: 20 },
  { id: "split", q: "Do you know your total sales and total expenses for the year?", fix: "Keep money in and money out apart, so your profit is clear for the return.", weight: 15 },
];

export type QuizAnswers = Partial<Record<string, boolean>>;

/** Score 0–100 from the yes answers, plus the fixes for every "no". */
export function quizResult(answers: QuizAnswers): { score: number; fixes: string[]; answered: number } {
  let score = 0;
  const fixes: string[] = [];
  let answered = 0;
  for (const item of QUIZ) {
    const a = answers[item.id];
    if (a === undefined) continue;
    answered += 1;
    if (a) score += item.weight;
    else fixes.push(item.fix);
  }
  return { score, fixes, answered };
}

export function quizVerdict(score: number): string {
  if (score >= 85) return "You're nearly ready. InvoiceIQ keeps it that way all year.";
  if (score >= 50) return "You're part of the way there. A few gaps would slow your filer down.";
  return "There's some catching up to do, and it's easier to start now than in September.";
}
