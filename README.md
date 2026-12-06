# AI Arena: Split or Steal

An interactive, game-show-style multi-agent web application where two autonomous AI agents negotiate, reveal audience-only private strategy clouds, and independently choose **SPLIT** or **STEAL** across multiple rounds.

## Features

- **Multi-Provider AI Support**: OpenAI, Anthropic Claude, Google Gemini, DeepSeek, OpenRouter, plus a clearly labelled **Mock Arena AI** for zero-key testing.
- **UI & `.env` API Key Configuration**: Enter API keys directly in the UI configuration panel or via server `.env` variables, with a **Test Connection** button per player. Keys stay server-side during matches and are never logged, exported, or placed in AI contexts.
- **LangGraph.js Multi-Agent Orchestration**: Stateful negotiation loop with alternating first-speaker turns, concurrent independent final decisions, deterministic reward calculation, and persistent per-agent memory isolation.
- **Live Private Strategy Cloud Bubbles**: Animated thought bubbles above each AI avatar showing audience-only strategic intentions with typewriter animations and strategy-shift highlights.
- **Simultaneous Decision Reveal**: Face-down cards, `3 → 2 → 1` countdown, simultaneous 3D card flip, and zero-API-call replay.
- **Instagram Reel / YouTube Shorts Recording Mode**: Dedicated `9:16`, `16:9`, and `1:1` recording stage with safe margins and playback speed controls.
- **Three Experimental Modes**: Full Negotiation, Silent Battle, and No Memory.
- **Local History & Export**: `localStorage` match history, replay mode, JSON/CSV export, and transcript copy.

## Getting Started

1. Install dependencies:

```bash
npm install
```

2. (Optional) Configure server-side API keys in `.env.local` (or enter them directly in the UI):

```bash
cp .env.example .env.local
```

3. Start the development server:

```bash
npm run dev
```

4. Open [http://localhost:3000](http://localhost:3000). Click **Quick Mock Demo (No Key)** to test immediately, or configure your own AI providers and click **Test Connection**.

## Running Tests

```bash
npx vitest run
```
