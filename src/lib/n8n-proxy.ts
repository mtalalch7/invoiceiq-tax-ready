/** Server-side: forward a signed-in request to an n8n webhook and stream the reply back. */
export async function forwardToN8n(request: Request, webhook: string, body: unknown): Promise<Response> {
  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) {
    return Response.json({ error: "Please sign in again." }, { status: 401 });
  }
  try {
    const upstream = await fetch(`https://n8n.devplusops.com/webhook/${webhook}`, {
      method: "POST",
      headers: { Authorization: authorization, "Content-Type": "application/json" },
      body: JSON.stringify(body),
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
    return Response.json({ error: "The service could not be reached. Please try again." }, { status: 502 });
  }
}
