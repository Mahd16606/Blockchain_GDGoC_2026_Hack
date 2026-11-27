import { NextResponse } from "next/server";
import { getServerNodesApiOrigin } from "@/lib/config";

export async function POST(
  request: Request,
  context: { params: Promise<{ nodeId: string }> }
) {
  const { nodeId } = await context.params;
  const origin = getServerNodesApiOrigin();

  try {
    const body = await request.json();
    const upstream = await fetch(
      `${origin}/api/nodes/${encodeURIComponent(nodeId)}/kill-switch`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        cache: "no-store",
      }
    );

    const data = await upstream.json().catch(() => ({}));
    return NextResponse.json(data, { status: upstream.status });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Kill-switch proxy failed",
      },
      { status: 502 }
    );
  }
}
