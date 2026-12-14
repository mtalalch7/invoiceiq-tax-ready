import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { forwardToN8n } from "@/lib/n8n-proxy";

const inputSchema = z.object({ question: z.string().trim().min(1).max(1000) });

// Same-origin route so the browser never needs CORS on n8n (works on preview links too).
// W7 checks the token, role and plan itself; we pass the Authorization header through.
export const Route = createFileRoute("/api/ask")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const parsed = inputSchema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) {
          return Response.json({ error: "Type a question first (up to 1000 characters)." }, { status: 400 });
        }
        return forwardToN8n(request, "ask", parsed.data);
      },
    },
  },
});
