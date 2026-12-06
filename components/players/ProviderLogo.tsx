"use client";

import React from "react";
import { Bot, Cpu, Globe, Sparkles } from "lucide-react";
import type { AIProviderId } from "@/types/game";
import { cn } from "@/lib/utils";

interface ProviderLogoProps {
  provider: AIProviderId;
  size?: "sm" | "md" | "lg";
  className?: string;
}

export function ProviderLogo({
  provider,
  size = "md",
  className,
}: ProviderLogoProps) {
  const boxSize =
    size === "sm"
      ? "h-8 w-8 rounded-xl"
      : size === "lg"
      ? "h-16 w-16 rounded-2xl"
      : "h-12 w-12 rounded-2xl";

  const iconSize =
    size === "sm" ? "h-4 w-4" : size === "lg" ? "h-8 w-8" : "h-6 w-6";

  if (provider === "openai") {
    return (
      <div
        className={cn(
          "flex items-center justify-center bg-[#0f172a] text-white shadow-sm",
          boxSize,
          className
        )}
      >
        <svg viewBox="0 0 24 24" className={iconSize} fill="currentColor">
          <path d="M22.28 9.82a5.98 5.98 0 0 0-.52-4.91 6.05 6.05 0 0 0-6.51-2.9A6.07 6.07 0 0 0 4.98 4.18a5.98 5.98 0 0 0-4 2.9 6.05 6.05 0 0 0 .74 7.1 5.98 5.98 0 0 0 .51 4.91 6.05 6.05 0 0 0 6.51 2.9A5.98 5.98 0 0 0 13.26 24a6.06 6.06 0 0 0 5.77-4.21 5.99 5.99 0 0 0 4-2.9 6.06 6.06 0 0 0-.75-7.07ZM13.26 22.43a4.48 4.48 0 0 1-2.88-1.04l.14-.08 4.78-2.76a.8.8 0 0 0 .39-.68v-6.74l2.02 1.17a.07.07 0 0 1 .04.05v5.58a4.5 4.5 0 0 1-4.49 4.5Zm-9.66-4.13a4.47 4.47 0 0 1-.54-3.01l.14.08 4.78 2.76a.77.77 0 0 0 .78 0l5.84-3.37v2.33a.08.08 0 0 1-.03.06L9.74 19.95a4.5 4.5 0 0 1-6.14-1.65ZM2.34 7.9a4.49 4.49 0 0 1 2.37-1.97V11.6a.77.77 0 0 0 .39.68l5.81 3.35-2.02 1.17a.08.08 0 0 1-.07 0l-4.83-2.79A4.5 4.5 0 0 1 2.34 7.87Zm16.6 3.86-5.83-3.39 2.02-1.16a.08.08 0 0 1 .07 0l4.83 2.79a4.49 4.49 0 0 1-.68 8.1v-5.68a.79.79 0 0 0-.41-.66Zm2.01-3.02-.14-.09-4.77-2.78a.78.78 0 0 0-.79 0L9.41 9.23V6.9a.07.07 0 0 1 .03-.06l4.83-2.79a4.5 4.5 0 0 1 6.68 4.66ZM8.31 12.86l-2.02-1.16a.08.08 0 0 1-.04-.06V6.07a4.5 4.5 0 0 1 7.38-3.45l-.14.08L8.7 5.46a.8.8 0 0 0-.39.68v6.72Zm1.1-2.37 2.6-1.5 2.6 1.5v3l-2.6 1.5-2.6-1.5v-3Z" />
        </svg>
      </div>
    );
  }

  if (provider === "anthropic") {
    return (
      <div
        className={cn(
          "flex items-center justify-center bg-[#D97757] text-white shadow-sm",
          boxSize,
          className
        )}
      >
        {/* Claude sunburst mark */}
        <svg viewBox="0 0 24 24" className={iconSize} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
          <path d="M12 2v20M2 12h20M4.93 4.93l14.14 14.14M19.07 4.93 4.93 19.07" />
        </svg>
      </div>
    );
  }

  if (provider === "google") {
    return (
      <div
        className={cn(
          "flex items-center justify-center bg-[#1D4ED8] text-white shadow-sm",
          boxSize,
          className
        )}
      >
        <Sparkles className={iconSize} />
      </div>
    );
  }

  if (provider === "deepseek") {
    return (
      <div
        className={cn(
          "flex items-center justify-center bg-[#0284C7] text-white shadow-sm",
          boxSize,
          className
        )}
      >
        <Cpu className={iconSize} />
      </div>
    );
  }

  if (provider === "openrouter") {
    return (
      <div
        className={cn(
          "flex items-center justify-center bg-[#475569] text-white shadow-sm",
          boxSize,
          className
        )}
      >
        <Globe className={iconSize} />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex items-center justify-center bg-slate-800 text-white shadow-sm",
        boxSize,
        className
      )}
    >
      <Bot className={iconSize} />
    </div>
  );
}
