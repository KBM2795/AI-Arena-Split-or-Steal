import { NextResponse } from "next/server";
import { hasServerEnvKey, PROVIDER_REGISTRY } from "@/lib/providers/registry";
import type { AIProviderId } from "@/types/game";

export async function GET() {
  const providers = (Object.keys(PROVIDER_REGISTRY) as AIProviderId[]).map(
    (id) => ({
      ...PROVIDER_REGISTRY[id],
      hasEnvKey: hasServerEnvKey(id),
    })
  );
  return NextResponse.json({ providers });
}
