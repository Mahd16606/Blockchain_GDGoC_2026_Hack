import { NextResponse } from "next/server";
import { getServerNodesApiOrigin } from "@/lib/config";

export async function GET() {
  const origin = getServerNodesApiOrigin();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);

  try {
    const [nodesRes, healthRes] = await Promise.all([
      fetch(`${origin}/api/nodes`, {
        cache: "no-store",
        signal: controller.signal,
      }),
      fetch(`${origin}/api/health`, {
        cache: "no-store",
        signal: controller.signal,
      }).catch(() => null),
    ]);

    if (!nodesRes.ok) {
      return NextResponse.json(
        { reachable: false, nodes: [], error: `Nodes HTTP ${nodesRes.status}` },
        { status: 502 }
      );
    }

    const nodes = await nodesRes.json();
    const health = healthRes && healthRes.ok ? await healthRes.json() : null;

    return NextResponse.json({
      reachable: true,
      nodes,
      health,
    });
  } catch (error) {
    return NextResponse.json(
      {
        reachable: false,
        nodes: [],
        error:
          error instanceof Error ? error.message : "Backend nodes unreachable",
      },
      { status: 503 }
    );
  } finally {
    clearTimeout(timeout);
  }
}
