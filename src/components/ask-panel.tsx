import { useState } from "react";
import { LoaderCircle, MessageCircleQuestion } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { askAnswer, askError } from "@/lib/ask";

const EXAMPLES = ["How much did I spend on food last month?", "Which bills are due this week?", "Can I afford my bills this month?"];

export function AskPanel() {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function ask(q: string) {
    const text = q.trim();
    if (!text || busy) return;
    setBusy(true);
    setError(null);
    setAnswer(null);
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 60_000);
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error("Please sign in again.");
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ question: text }),
        signal: controller.signal,
      });
      const raw = await res.text();
      let payload: unknown = raw;
      try { payload = JSON.parse(raw); } catch { /* plain text reply */ }
      if (!res.ok) { setError(askError(res.status, payload)); return; }
      setAnswer(askAnswer(payload) ?? "No answer came back. Please try again.");
    } catch (e) {
      setError(e instanceof Error && e.message === "Please sign in again." ? e.message : "The assistant couldn't answer right now. Please try again.");
    } finally {
      window.clearTimeout(timer);
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      <div className="flex items-center gap-2">
        <MessageCircleQuestion className="h-5 w-5 text-primary" aria-hidden />
        <h2 className="text-lg font-semibold">Ask about your money</h2>
      </div>
      <form className="mt-3 flex flex-col gap-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); void ask(question); }}>
        <input
          className="w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm outline-hidden focus:ring-2 focus:ring-ring"
          value={question}
          maxLength={1000}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="e.g. How much did I spend on food last month?"
          aria-label="Your question"
        />
        <button disabled={busy || !question.trim()} className="rounded-md bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60">
          {busy ? "Thinking…" : "Ask"}
        </button>
      </form>
      <div className="mt-2 flex flex-wrap gap-2">
        {EXAMPLES.map((ex) => (
          <button key={ex} type="button" onClick={() => { setQuestion(ex); void ask(ex); }} disabled={busy} className="rounded-full border border-border px-3 py-1 text-xs text-muted-foreground hover:bg-muted disabled:opacity-60">
            {ex}
          </button>
        ))}
      </div>
      <div aria-live="polite">
        {busy && <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> Reading your records…</p>}
        {answer && <p className="mt-4 whitespace-pre-wrap rounded-xl bg-muted p-4 text-sm">{answer}</p>}
        {error && <p className="mt-4 rounded-md border border-destructive p-3 text-sm text-destructive">{error}</p>}
      </div>
    </section>
  );
}
