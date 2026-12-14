import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const inputSchema = z.object({ question: z.string().trim().min(1).max(1000) });

// Same-origin route so the browser never needs CORS on n8n (works on preview links too).
// W7 checks the token, role and plan itself; we just pass the Authorization header through.
export const Route = createFileRoute("/api/ask")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authorization = request.headers.get("Authorization");
        if (!authorization?.startsWith("Bearer ")) {
          return Response.json({ error: "Please sign in again." }, { status: 401 });
        }
        const parsed = inputSchema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) {
          return Response.json({ error: "Type a question first (up to 1000 characters)." }, { status: 400 });
        }
        try {
          const upstream = await fetch("https://n8n.devplusops.com/webhook/ask", {
            method: "POST",
            headers: { Authorization: authorization, "Content-Type": "application/json" },
            body: JSON.stringify(parsed.data),
            signal: request.signal,
            redirect: "manual",
          });
          return new Response(upstream.body, {
            status: upstream.status,
            headers: {
              "Content-Type": upstream.headers.get("Content-Type") ?? "application/json",
              "Cache-Control": "no-store",
            },
          });
        } catch {
          return Response.json({ error: "The assistant could not be reached. Please try again." }, { status: 502 });
        }
      },
    },
  },
});
