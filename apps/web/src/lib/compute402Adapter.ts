import { liveAdapter } from "@/lib/liveAdapter";
import { mockAdapter } from "@/lib/mockAdapter";
import type { ICompute402Adapter } from "@/lib/types";

export const isMockMode = process.env.NEXT_PUBLIC_USE_MOCK !== "false";

export const compute402Adapter: ICompute402Adapter = isMockMode
  ? mockAdapter
  : liveAdapter;
