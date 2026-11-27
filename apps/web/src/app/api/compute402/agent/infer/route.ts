import { NextResponse } from "next/server";
import { getServerNodesApiOrigin } from "@/lib/config";

export async function POST(request: Request) {
  const origin = getServerNodesApiOrigin();

  try {
    const body = await request.json();
    const upstream = await fetch(`${origin}/api/agent/infer`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    });

    const data = await upstream.json().catch(() => ({}));
    return NextResponse.json(data, { status: upstream.status });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Agent inference proxy failed",
      },
      { status: 502 }
    );
  }
}
