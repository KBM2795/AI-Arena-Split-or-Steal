"use client";

import React, { useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Loader2 } from "lucide-react";
import type { NegotiationMessage, PlayerId } from "@/types/game";
import { cn } from "@/lib/utils";

interface ConversationFeedProps {
  messages: NegotiationMessage[];
  thinkingPlayer: PlayerId | null;
  playerAName: string;
  playerBName: string;
  maxMessages: number;
  currentRound: number;
}

export function ConversationFeed({
  messages,
  thinkingPlayer,
  playerAName,
  playerBName,
}: ConversationFeedProps) {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, thinkingPlayer]);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
      <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between">
        <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">
          LIVE NEGOTIATION
        </span>
        <span className="text-[11px] font-mono text-slate-400">
          {messages.length} {messages.length === 1 ? "message" : "messages"}
        </span>
      </div>

      <div className="max-h-56 overflow-y-auto px-5 py-3.5 space-y-2.5 text-sm">
        {messages.length === 0 && !thinkingPlayer && (
          <p className="text-xs text-slate-400 italic py-4 text-center">
            Negotiation transcript will stream here as agents speak...
          </p>
        )}

        <AnimatePresence initial={false}>
          {messages.map((msg) => {
            const isA = msg.playerId === "A";
            return (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
                className="leading-relaxed"
              >
                <span
                  className={cn(
                    "font-bold mr-1.5",
                    isA ? "text-blue-600" : "text-violet-600"
                  )}
                >
                  {msg.playerName}:
                </span>
                <span className="text-slate-800">{msg.publicMessage}</span>
              </motion.div>
            );
          })}
        </AnimatePresence>

        {thinkingPlayer && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="flex items-center gap-2 text-xs text-slate-500 pt-1"
          >
            <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />
            <span>
              <strong
                className={
                  thinkingPlayer === "A" ? "text-blue-600" : "text-violet-600"
                }
              >
                {thinkingPlayer === "A" ? playerAName : playerBName}
              </strong>{" "}
              is thinking...
            </span>
          </motion.div>
        )}

        <div ref={bottomRef} />
      </div>
    </div>
  );
}
