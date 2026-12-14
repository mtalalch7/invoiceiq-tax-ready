import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const inputSchema = z.object({
  file_path: z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/(?:sample-)?[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(jpg|jpeg|png|pdf)$/i),
  kind: z.enum(["bill", "statement"]),
}).refine((v) => v.kind === "bill" || v.file_path.toLowerCase().endsWith(".pdf"), { message: "Statements must be PDF files." });

const userSchema = z.object({ id: z.string().uuid() });
const membershipSchema = z.array(z.object({ business_id: z.string().uuid() }));

export const Route = createFileRoute("/api/extract-bill")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authorization = request.headers.get("Authorization");
        if (!authorization?.startsWith("Bearer ")) {
          return Response.json({ message: "Please sign in again." }, { status: 401 });
        }

        const parsed = inputSchema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) {
          return Response.json({ message: "The uploaded file path is invalid." }, { status: 400 });
        }

        const supabaseUrl = process.env["SUPABASE_URL"];
        const supabaseKey = process.env["SUPABASE_PUBLISHABLE_KEY"];
        if (!supabaseUrl || !supabaseKey) {
          return Response.json({ message: "The account service is unavailable." }, { status: 503 });
        }

        try {
          const authResponse = await fetch(`${supabaseUrl}/auth/v1/user`, {
            headers: { apikey: supabaseKey, Authorization: authorization },
            redirect: "manual",
          });
          if (!authResponse.ok) {
            return Response.json({ message: "Please sign in again." }, { status: 401 });
          }
          const user = userSchema.safeParse(await authResponse.json());
          if (!user.success) {
            return Response.json({ message: "Please sign in again." }, { status: 401 });
          }

          const businessId = parsed.data.file_path.split("/")[0]!;
          const membershipUrl = new URL(`${supabaseUrl}/rest/v1/members`);
          membershipUrl.searchParams.set("select", "business_id");
          membershipUrl.searchParams.set("business_id", `eq.${businessId}`);
          membershipUrl.searchParams.set("user_id", `eq.${user.data.id}`);
          membershipUrl.searchParams.set("limit", "1");
          const membershipResponse = await fetch(membershipUrl, {
            headers: { apikey: supabaseKey, Authorization: authorization },
            redirect: "manual",
          });
          const membership = membershipResponse.ok
            ? membershipSchema.safeParse(await membershipResponse.json())
            : null;
          if (!membership?.success || membership.data.length === 0) {
            return Response.json({ message: "You do not have access to this business." }, { status: 403 });
          }

          const upstream = await fetch("https://n8n.devplusops.com/webhook/extract-bill", {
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
          return Response.json({ message: "The reading service could not be reached." }, { status: 502 });
        }
      },
    },
  },
});
