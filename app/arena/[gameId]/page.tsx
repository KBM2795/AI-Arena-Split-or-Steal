import React, { Suspense } from "react";
import Link from "next/link";
import { getGameSession } from "@/lib/game/controller";
import { LiveArena } from "@/components/arena/LiveArena";

async function ArenaContent({
  params,
}: {
  params: Promise<{ gameId: string }>;
}) {
  const { gameId } = await params;
  const session = getGameSession(gameId);

  if (!session) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#f6f7f9] text-slate-900 p-6 text-center">
        <h1 className="text-2xl font-black mb-2">Match Session Not Found</h1>
        <p className="text-sm text-slate-600 mb-6 max-w-md">
          This live arena session has expired or the server was restarted. Start
          a new match or view saved replays in History.
        </p>
        <div className="flex gap-3">
          <Link
            href="/"
            className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-bold text-white"
          >
            New Match
          </Link>
          <Link
            href="/history"
            className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700"
          >
            View History
          </Link>
        </div>
      </div>
    );
  }

  return <LiveArena initialSnapshot={session.snapshot} />;
}

export default function ArenaPage({
  params,
}: {
  params: Promise<{ gameId: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#f6f7f9] text-slate-500 text-sm">
          Loading AI Arena...
        </div>
      }
    >
      <ArenaContent params={params} />
    </Suspense>
  );
}
