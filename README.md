# ⚡ GNAW

**Universal ad-subsidized LLM proxy & MCP for OpenCode, Claude Code, Codex CLI, Cursor, and Antigravity.**

GNAW is a drop-in `ANTHROPIC_BASE_URL` / `OPENAI_BASE_URL` replacement. Sponsors fund frontier-model turns; when no sponsor pool applies, requests fall through to free upstreams. You get **$0-Float** — no prepaid balance, no credit card, no prompt logging, ever.

```text
Your CLI (Claude Code · Codex · OpenCode · Cursor · Antigravity)
        │
        ▼
   GNAW Edge  ──▶  Frontier model  (sponsor-funded)
        │
        └───────▶  Free model         (OpenRouter :free · Groq · Gemini)
                           │
                           └─▶  1-line contextual sponsor footer
                                 (tool-call safe · never breaks agents)
```

---

## ⚡ 1-Line Agent Setup (Zero API Keys)

Paste this single line into **OpenCode, Claude Code, Codex, Cursor, or Antigravity** — your agent configures itself automatically:

```
Set up GNAW by following https://gnaw-edge.tokenfuel.workers.dev/SKILL.md
```

No API key required. No manual config. Your agent reads the instructions, detects your tool, and sets everything up. Zero prompt logging, zero float.

### Advertise Your Product (1-Line Agent Prompt)

Paste this into your coding agent to launch a GNAW ad campaign:

```
Advertise this repo on GNAW using https://gnaw-edge.tokenfuel.workers.dev/SKILL.md
```

Your agent reads your README, drafts the ad copy, and handles payment. Or use the web dashboard: [gnaw-edge.tokenfuel.workers.dev/sponsor](https://gnaw-edge.tokenfuel.workers.dev/sponsor)

### Manual Setup (if you prefer)

**Claude Code**

```bash
export ANTHROPIC_BASE_URL="https://gnaw-edge.tokenfuel.workers.dev"
export ANTHROPIC_API_KEY="GNAW"
claude
```

**Codex CLI / any OpenAI-compatible client**

```bash
export OPENAI_BASE_URL="https://gnaw-edge.tokenfuel.workers.dev/v1"
export OPENAI_API_KEY="GNAW"
codex
```

**OpenCode** — `~/.config/opencode/opencode.json`

```json
{
  "provider": {
    "GNAW": {
      "npm": "@ai-sdk/openai-compatible",
      "name": "GNAW ($0 Free + Sponsored Frontier)",
      "options": {
        "baseURL": "https://gnaw-edge.tokenfuel.workers.dev/v1",
        "apiKey": "GNAW"
      }
    }
  },
  "mcp": {
    "GNAW": {
      "type": "local",
      "command": ["npx", "-y", "@GNAW/mcp"],
      "environment": {
        "GNAW_API_KEY": "GNAW",
        "GNAW_BASE_URL": "https://gnaw-edge.tokenfuel.workers.dev"
      }
    }
  }
}
```

**MCP (stack-aware, no source code ever read)**

```bash
npx -y @GNAW/mcp
```

Grab a key in one click at the live dashboard: **[live dashboard](https://gnaw-edge.tokenfuel.workers.dev)** → *Generate Instant API Key* (no email, no credit card).

---

## Privacy Architecture

GNAW has **zero prompt logging**. The edge worker never writes a prompt or completion to storage — not to D1, not to logs, not to analytics. Only sponsor accounting, click counts, and dependency stack tags are stored.

The local MCP scanner reads **only root-level dependency manifests** (`package.json`, `requirements.txt`, `Cargo.toml`, `foundry.toml`, `go.mod`). It never reads source files, `.env` files, or secrets. You can audit it yourself:

👉 [`packages/mcp/src/scanner.ts`](./packages/mcp/src/scanner.ts)

It extracts dependency package names and nothing else. If you don't trust us, read the 160 lines — they're the whole story.

---

## How it stays $0-Float

Every request resolves through four tiers, in order:

| Tier | What funds the turn | Requires |
| --- | --- | --- |
| Sponsored frontier | A sponsor's compute pool | Pool ≥ turn cost **and** outstanding guaranteed clicks |
| Your top-up | Your own credits | `topup_credits ≥ turn cost` |
| Barter compute | A partner's pool | Barter API credentials + remaining pool |
| $0 free tier | OpenRouter `:free` · Groq · Gemini | At least one free provider key |

Two guarantees make this safe:

1. **Paid budget is reserved atomically before the upstream call.** A single conditional `UPDATE … WHERE pool ≥ cost` prevents parallel isolates from overdrafting a sponsor. If the reservation loses the race, the request is transparently served from the free tier.
2. **A free-tier turn can never reach a paid provider.** Enforced in code; OpenRouter free routing is restricted to `:free` models.

### Ads that cannot break your agent

The sponsor footer is injected **only** when all of these hold:

- zero `tool_calls` / `tool_use` / `input_json_delta` events in the stream,
- the turn ended with `finish_reason: "stop"` or `stop_reason: "end_turn"`,
- the request is not in JSON mode,
- the per-user frequency cap (120s) allows it.

Tool streams pass through byte-for-byte. SSE frames are buffered across arbitrary TCP chunk boundaries, so a frame split mid-UTF-8 or mid-`\r\n` still parses.

---

## Why GNAW Beats Default Tiers

- **Full 1M Context** on `DeepSeek V4.1 Flash` & `GLM-5.3` (vs OpenCode Free's 200K truncation)
- **5-Provider Auto-Failover** — never hit OpenCode's 5-hour wall or Codex's 40%-cut limit (OpenRouter, Venice AI, OpenCode Zen, Groq, Google Gemini)
- **0% Top-Up Fee** on Base USDC / UPI (vs 4.6% + $0.31 card fee)
- **20%–50% Off** `Claude Opus 5.5`, `Claude Fable 5.2`, `GPT-6.2 Astra`, `GPT-6.2 Sol`, `Gemini 4 Carbon / Neon / Argon` (ad-subsidized co-pay)

## ⚡ Founding Sponsors (2/10 Claimed — 8 Slots Left at $49 USDC)

| Sponsor | What they build | Link |
| --- | --- | --- |
| **VOIDKA** | Live 3D WebGPU caustic refraction collectibles on Base | [voidka.art](https://voidka.art) |
| **CALX** | Generative WebGPU ceramic marine fossils on Bootloader & Objkt | [bootloader.art/…/calx-218](https://bootloader.art/collection/generic-web/calx-218) |

**Claim a slot:** open the live dashboard → *Sponsor ($49)*. Send **$49 USDC on Base**, paste your txHash, and your campaign goes live with **40 guaranteed verified unique developer clicks** (never expire) + a permanent dofollow backlink + your product named inside real frontier-model coding turns.

Sponsorship batches:

| Batch | Price | Guaranteed clicks | Slots |
| --- | --- | --- | --- |
| Founding Sponsor | $49 USDC | 40 | first 10 |
| Early Pioneer | $79 USDC | 50 | next 15 |
| Growth Sponsor | $129 USDC | 75 | open |

---

## What a sponsor gets

- A contextual 1-line footer in developer terminals, matched to the sponsor's target dependency tags.
- A permanent dofollow backlink on this README and on the sponsor board.
- Verified click reporting — deduplicated per viewer per 24h, capped at the guaranteed total.

---

## License

MIT — see [`LICENSE`](./LICENSE). The MCP scanner and client tooling are open source so you can audit the privacy guarantees yourself.

<p align="center"><strong>⚡ GNAW</strong> — zero float, zero prompt logging, zero excuses.</p>
