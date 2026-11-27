import { getServerNodesApiOrigin } from "@/lib/config";

export async function GET(request: Request) {
  const origin = getServerNodesApiOrigin();

  try {
    const upstream = await fetch(`${origin}/api/trace/stream`, {
      headers: { Accept: "text/event-stream" },
      cache: "no-store",
      signal: request.signal,
    });

    if (!upstream.ok || !upstream.body) {
      return new Response("Trace stream unavailable", { status: 502 });
    }

    return new Response(upstream.body, {
      status: 200,
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      },
    });
  } catch {
    return new Response("Trace stream disconnected", { status: 503 });
  }
}
