import { NextResponse } from "next/server";
import { getServerNodesApiOrigin } from "@/lib/config";

export async function POST(
  _request: Request,
  context: { params: Promise<{ requestId: string }> }
) {
  const { requestId } = await context.params;
  const origin = getServerNodesApiOrigin();

  try {
    const upstream = await fetch(
      `${origin}/api/escrows/${encodeURIComponent(requestId)}/refund`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
      }
    );

    const data = await upstream.json().catch(() => ({}));
    return NextResponse.json(data, { status: upstream.status });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Refund proxy failed",
      },
      { status: 502 }
    );
  }
}
