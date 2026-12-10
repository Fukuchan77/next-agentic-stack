Base: b06f4ba7160747b644fb4f06cd5ce87f80280639

# Threat Model — next-agentic-stack

## 1. System Overview

A Next.js 16 App Router starter that streams chat replies from an LLM agent
(Vercel AI SDK 7 `ToolLoopAgent`) to a browser UI.

| Component | Path |
|-----------|------|
| Chat API route (POST) | `src/app/api/chat/route.ts` |
| Request guard: rate limit → body size → schema | `src/lib/ai/chat-handler.ts`, `src/lib/ai/chat-request.ts`, `src/lib/ai/limits.ts` |
| In-process fixed-window rate limiter | `src/lib/rate-limit.ts` |
| Agent + tools (`getCurrentTime`) | `src/lib/ai/agent.ts`, `src/lib/ai/tools.ts` |
| Provider registry (Anthropic / OpenAI / Ollama) | `src/lib/ai/registry.ts`, `src/lib/ai/env.ts` |
| Home page (Server Component) + Chat client | `src/app/page.tsx`, `src/sections/chat/Chat.tsx` |
| Presentational agent UI | `src/components/agent-ui/*` |
| CI (tests, lint, gitleaks, CodeQL, daily audit) | `.github/workflows/*.yml` |
| Update checker (dev tool, fetches npm registry) | `scripts/check-updates.mjs` |

## 2. Deployment Intent

Intent: PRODUCTION

Fails SAMPLE_OR_TEST_ONLY criteria 1 (provider API keys are STANDARD+ assets),
2 (externally reachable `/api/chat`), 3 (`next start` runtime entry point) and
4 (components under `src/`). The repo is a template, but anything cloned from
it and deployed exposes the same endpoint.

## 3. Trust Boundaries

| Boundary | Location | Untrusted input |
|----------|----------|-----------------|
| HTTP POST `/api/chat` | `src/app/api/chat/route.ts:3` → `src/lib/ai/chat-handler.ts:22` | Whole request: headers, body |
| Client identity for rate limiting | `src/lib/rate-limit.ts:66-68` | `X-Forwarded-For`, `X-Real-IP` headers |
| Request body parse | `src/lib/ai/chat-request.ts:57-80` | JSON body (messages, provider, ids) |
| Conversation history → model | `src/lib/ai/chat-handler.ts:52-57` | Client-supplied `user` **and** `assistant` messages, incl. tool parts |
| Client-selected provider | `src/lib/ai/chat-handler.ts:49` | `provider` field (enum-validated) |
| LLM output → tool input | `src/lib/ai/tools.ts:32` | `timeZone` string chosen by the model |
| LLM output → browser | `src/sections/chat/Chat.tsx:50-63` | Text and tool output rendered as React text nodes |
| Env/config | `src/lib/ai/env.ts:23` | Operator-controlled (trusted) |
| CI | `.github/workflows/*.yml` | PR content (read-only token; no `pull_request_target`) |

## 4. Threat Actors & Vectors

- **Unauthenticated network attacker** — reaches `/api/chat` directly (no
  authn). Vectors: provider cost abuse ("denial of wallet"), rate-limit
  evasion via spoofed forwarding headers, shared-bucket lockout, memory/CPU
  pressure on the limiter, prompt injection through forged history.
- **Malicious end user of the chat** — can only affect their own conversation
  (no persistence, no multi-tenant state).
- **Compromised dependency (supply chain)** — `ai`, `@ai-sdk/*`, `next`
  prereleases; mitigated by exact pins, `minimumReleaseAge`, `pnpm audit`,
  Dependabot cooldown (out of scope here; see `/dependency-security-refresh`).
- **Malicious PR content** — CI runs with `contents: read`; CodeQL job has
  `security-events: write` on `push` only.

## 5. High-Risk Assets

| Asset | Tag |
|-------|-----|
| `ANTHROPIC_API_KEY`, `OPENAI_API_KEY` (server env only) | CRITICAL |
| Provider billing / quota (spend per request) | STANDARD |
| Availability of `/api/chat` and the Node process memory | STANDARD |
| Ollama endpoint (`OLLAMA_BASE_URL`, operator-set) | STANDARD |
| System instructions of the agent | LOW_CRITICALITY |
| Demo user list (`getUsers.ts`, static constants) | LOW_CRITICALITY |
