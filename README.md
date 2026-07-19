# The Negotiator

**AI voice agents that call used-car dealers, negotiate the price down on real market data, and hand you a ranked out-the-door report — with the receipts.**

HackNation 6th Global AI Hackathon · **Challenge 1: The Negotiator** (sponsored by ElevenLabs)

> Core thesis: **market price = ground truth.** Every comparison, red-flag, and negotiation target is anchored to a real market value — never invented.

---

## What it does

You describe the car you want by **voice**. From there:

1. 🎙️ **Intake** — an ElevenLabs voice agent (or a text box) turns your requirements into a structured `job_spec`.
2. ✓ **Confirm** — you approve the spec. Nothing calls a dealer until you do (a hard gate).
3. 📞 **Call** — a buyer agent negotiates with **three dealer counter-agents** (firm · lowball-with-hidden-fees · upseller), live, agent-to-agent. The price actually **moves during the call**, driven by real leverage (a competing quote + cash).
4. 📊 **Report** — every itemized quote is normalized to an **out-the-door (OTD)** total, ranked lowest-first, with the best deal recommended and **each number linked to the transcript it came from**.

**Live demo:** https://kimchicat-production.up.railway.app  ·  **Tech deck:** [`slides/tech-deck.pdf`](slides/tech-deck.pdf)

---

## How it meets the challenge

| Requirement | How |
|---|---|
| **Voice intake → structured spec** | ElevenLabs Conversational AI agent; also a text path. Both converge on the same `job_spec`. |
| **3+ live calls to distinct dealer styles** | Buyer agent ↔ 3 seller counter-agents (firm / lowball-hidden-fees / upseller), one click via **"Run all 3 dealers."** |
| **Price moves from real leverage (not scripted)** | e.g. `$18,300 → $17,800` in-call, driven by a real competing quote + cash — logged mid-call via MCP tools. |
| **Honesty** | Agents disclose they're AI; leverage uses **only quotes actually collected** — no fabricated competitors or inventory. |
| **Ranked report with evidence** | OTD-normalized ranking + recommendation + a **source transcript** behind every quote. |

---

## How it works

```
Intake (voice / text) ──▶ job_spec ──▶ Caller (buyer ⇄ seller ×3) ──▶ Report (ranked OTD)
                          confirmed    agent-to-agent, MCP tools      recommend + evidence
                            once,       log itemized quotes live
                          reused
                          verbatim
        ▲ Deterministic core (no LLM): Pricing Anchor · red-flags · OTD · nextMove
          feeds every call via MCP: lookup_market_price · get_competing_best · log_quote
```

**The architecture bet — judgment is code, expression is agents.**
Pricing, red-flag rules, OTD math, and the `nextMove` strategy engine are **pure TypeScript functions — deterministic, tested (114 unit tests), LLM-free.** The ElevenLabs agents only *speak* the moves the engine decides; they never invent a price. The `job_spec` is the contract: confirmed once, reused verbatim on every call.

Prices are anchored to a **KBB-style market value**, adjusted for mileage, condition (KBB scale), and certification (CPO / third-party carry a premium).

### Winning differentiators
- **OTD normalization** — compare the true out-the-door total (vehicle + doc fee + add-ons + tax), not the sticker.
- **Market anchor as leverage** — "KBB fair is $17,400, your OTD is $19,200" is how the buyer pushes down.
- **Red-flag detection (rules)** — 30% below market → title/accident risk; fees > 12% of vehicle price → excessive-fees flag. Shown as information, never hidden.

---

## Tech stack

TypeScript · Next.js (App Router) · **ElevenLabs Agents Platform** · **Claude** (Opus 4.8, intake extraction) · **MCP** client tools · Vitest · deployed on **Railway** (single always-on container).

## Run it locally

```bash
npm install
npm run dev        # dashboard at http://localhost:3000
npm test           # 114 unit tests (deterministic core)
npm run typecheck  # tsc --noEmit
npm run build      # production build
npm run dealers    # dealer call-list demo (Google Places, needs GOOGLE_MAPS_API_KEY)
```

Environment variables (server-side only — see [`DEPLOY.md`](docs/DEPLOY.md)):

| Var | Required | Purpose |
|---|---|---|
| `ELEVENLABS_API_KEY` | ✅ | voice intake + live agent-to-agent calls |
| `ANTHROPIC_API_KEY` | ✅ | text/voice intake extraction |
| `GOOGLE_MAPS_API_KEY` | optional | live dealer call-list (`/dealers`); falls back to sample data |

## Deploy

Single always-on container (the session store is in-memory and calls run ~90s, so **not** serverless). Railway / Render config and the full checklist are in [`DEPLOY.md`](docs/DEPLOY.md).

## Repository layout

| Path | What |
|---|---|
| [`src/core/`](src/core/) | Deterministic engine — pricing anchor, red-flags, OTD, `nextMove`, config-driven thresholds. Pure functions + tests. |
| [`src/intake/`](src/intake/) | Requirement extraction into `job_spec`. |
| [`src/agents/`](src/agents/) | ElevenLabs agents — voice intake, buyer↔seller relay (SSE-streamed), campaign. |
| [`src/mcp/`](src/mcp/) | MCP tool handlers (`log_quote`, `lookup_market_price`, `get_competing_best`, `flag_redflag`). |
| [`src/seller/`](src/seller/) | Seller counter-agent presets + deterministic negotiation simulation. |
| [`src/store/`](src/store/) | In-memory session store (draft → confirmed gate, quotes, call transcripts). |
| [`src/app/`](src/app/) | Next.js dashboard — `/intake`, `/session/[id]`, `/demo`, `/dealers`, API routes. |
| [`slides/`](slides/) | Tech-video deck (HTML + PDF). |

## Non-negotiables (honesty)

- Agents **disclose they are AI** and answer "are you a robot?" honestly — without losing the quote.
- **No fabricated competing quotes, inventory, or work.** Leverage comes only from real collected quotes + the market anchor.
- **Every call ends in a structured outcome:** itemized quote, callback, or documented decline — never a vague "around two grand."

---

## Design docs (Korean)

The design/spec set the build followed (read in order):

| File | Contents |
|---|---|
| [`01-spec.md`](docs/01-spec.md) | Challenge requirements · 3 modules · success criteria |
| [`02-concept.md`](docs/02-concept.md) | "Market price = ground truth" thesis · dealer targeting |
| [`03-architecture.md`](docs/03-architecture.md) | System architecture · components · stack |
| [`04-data-model.md`](docs/04-data-model.md) | `job_spec` / `quote` / `pricing_anchor` / `seller_config` schemas |
| [`05-pricing-redflags.md`](docs/05-pricing-redflags.md) | Pricing Anchor engine · red-flag rules |
| [`06-negotiation-agents.md`](docs/06-negotiation-agents.md) | Rule-based strategy engine + agent persona prompts |
| [`07-demo-eval-build.md`](docs/07-demo-eval-build.md) | Demo script · golden-call eval · build plan |

> This challenge is won on **call design** — a real price that moves, honestly, on market truth — not on model size.
