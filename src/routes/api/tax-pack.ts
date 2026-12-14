import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { forwardToN8n } from "@/lib/n8n-proxy";

const taxYear = z.number().int().min(2020).max(2100);
const inputSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("preview"), tax_year: taxYear }),
  z.object({ action: z.literal("send"), tax_year: taxYear, filer_email: z.string().trim().email().max(200), note: z.string().max(50_000) }),
]);

// Same-origin route to n8n W4 (tax-pack); W4 checks the token, role and plan itself.
export const Route = createFileRoute("/api/tax-pack")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const parsed = inputSchema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) {
          return Response.json({ error: "Check the tax year and the filer's email address." }, { status: 400 });
        }
        return forwardToN8n(request, "tax-pack", parsed.data);
      },
    },
  },
});
