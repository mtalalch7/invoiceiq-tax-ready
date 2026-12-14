/** Helpers for the Tax pack page. The note from the workflow is HTML; we edit it as plain text. */

export const TAX_PACK_DISCLAIMER =
  "InvoiceIQ organises your records for your tax filer. It does not file your return or give tax advice.";

export const TAX_PACK_ROLES = ["owner", "tax_filer"];

export function noteFromPayload(payload: unknown): string | null {
  if (typeof payload === "string") return payload.trim() || null;
  if (Array.isArray(payload)) return payload.length ? noteFromPayload(payload[0]) : null;
  if (payload && typeof payload === "object") {
    const body = payload as Record<string, unknown>;
    for (const key of ["note", "html", "note_html", "output", "text"]) {
      const v = body[key];
      if (typeof v === "string" && v.trim()) return v.trim();
    }
  }
  return null;
}

const BLOCK = new Set(["P", "DIV", "H1", "H2", "H3", "H4", "LI", "TR", "TABLE", "UL", "OL", "SECTION"]);

/** Readable plain text from the HTML note (never rendered as HTML). */
export function htmlToText(html: string): string {
  if (!/[<&]/.test(html)) return html.trim();
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("script, style").forEach((n) => n.remove());
  let out = "";
  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) { out += (node.textContent ?? "").replace(/\s+/g, " "); return; }
    if (!(node instanceof Element)) return;
    const tag = node.tagName;
    if (tag === "BR") { out += "\n"; return; }
    if (tag === "LI") out += "\n• ";
    else if (BLOCK.has(tag)) out += "\n";
    node.childNodes.forEach((child, i) => {
      if ((tag === "TR") && i > 0 && child instanceof Element) out += " | ";
      walk(child);
    });
    if (BLOCK.has(tag)) out += "\n";
  };
  walk(doc.body);
  return out
    .split("\n").map((l) => l.trim()).join("\n")
    .replace(/•\s*\n+/g, "• ") // text inside a list item sits on the bullet's line
    .replace(/\n{3,}/g, "\n\n")
    .replace(/\n\n(?=• )/g, "\n") // keep a list tight: no blank line before each bullet
    .trim();
}

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The edited text back as simple, safe HTML for the email. */
export function textToHtml(text: string): string {
  return text.trim().split(/\n{2,}/).map((p) => `<p>${escape(p).replace(/\n/g, "<br>")}</p>`).join("\n");
}

export function taxPackError(status: number, payload: unknown): string {
  if (payload && typeof payload === "object" && !Array.isArray(payload) && status < 500) {
    const body = payload as Record<string, unknown>;
    for (const key of ["error", "message"]) {
      const v = body[key];
      if (typeof v === "string" && v.trim()) return v.trim();
    }
  }
  if (status === 401) return "Please sign in again.";
  if (status === 402) return "The tax pack needs the Student or Business Pro plan.";
  if (status === 403) return "Only the owner or the tax filer can use the tax pack.";
  return "Something went wrong. Please try again.";
}
