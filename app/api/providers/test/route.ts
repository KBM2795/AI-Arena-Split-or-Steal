import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { testProviderConnection } from "@/lib/providers/adapter";

const TestSchema = z.object({
  provider: z.enum([
    "openai",
    "anthropic",
    "google",
    "deepseek",
    "openrouter",
    "mock",
  ]),
  modelId: z.string().trim().min(1),
  apiKey: z.string().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = TestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, message: "Invalid provider test request" },
        { status: 400 }
      );
    }

    const result = await testProviderConnection(parsed.data);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        message: err instanceof Error ? err.message : "Test connection failed",
        latencyMs: 0,
      },
      { status: 500 }
    );
  }
}
