/** Pull the answer text out of whatever shape the ask workflow returns. */
export function askAnswer(payload: unknown): string | null {
  if (typeof payload === "string") return payload.trim() || null;
  if (Array.isArray(payload)) return payload.length ? askAnswer(payload[0]) : null;
  if (payload && typeof payload === "object") {
    const body = payload as Record<string, unknown>;
    for (const key of ["answer", "output", "text", "reply", "message"]) {
      const v = body[key];
      if (typeof v === "string" && v.trim()) return v.trim();
    }
  }
  return null;
}

/** Message for a failed ask: the workflow's own text for 4xx, a generic line otherwise. */
export function askError(status: number, payload: unknown): string {
  if (status >= 400 && status < 500 && payload && typeof payload === "object") {
    const body = payload as Record<string, unknown>;
    for (const key of ["error", "message"]) {
      const v = body[key];
      if (typeof v === "string" && v.trim()) return v.trim();
    }
  }
  if (status === 401) return "Please sign in again.";
  if (status === 403) return "Only the owner or accountant can ask questions.";
  if (status === 402) return "Asking questions needs a paid plan.";
  return "The assistant couldn't answer right now. Please try again.";
}

/** Ask the agent (W7 via /api/ask) one question about the signed-in customer's own records. */
export async function askAgent(question: string, getToken: () => Promise<string | null | undefined>): Promise<{ answer: string } | { error: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60_000);
  try {
    const token = await getToken();
    if (!token) return { error: "Please sign in again." };
    const res = await fetch("/api/ask", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ question }),
      signal: controller.signal,
    });
    const raw = await res.text();
    let payload: unknown = raw;
    try { payload = JSON.parse(raw); } catch { /* plain text reply */ }
    if (!res.ok) return { error: askError(res.status, payload) };
    return { answer: askAnswer(payload) ?? "No answer came back. Please try again." };
  } catch {
    return { error: "The assistant couldn't answer right now. Please try again." };
  } finally {
    clearTimeout(timer);
  }
}

/** The question behind "Explain my month": plain words, only the customer's own records. */
export const EXPLAIN_MONTH_QUESTION =
  "Explain my money this month so far in 4 or 5 short bullet points: total money in (sales) and money out (expenses), " +
  "profit compared with last month, the biggest expense categories or vendors, any bills due soon, and one practical suggestion. " +
  "Use only my records and say Rs amounts.";
