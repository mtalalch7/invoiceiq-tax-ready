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
