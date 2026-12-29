Base: db35966 (updated 2026-12-29)

# Threat Model — next-agentic-stack

## 1. System Overview

A Next.js 16 App Router starter that streams chat replies from an LLM agent
(Vercel AI SDK 7 `ToolLoopAgent`) to a browser UI.

| Component | Path |
|-----------|------|
| Chat API route (POST) | `src/app/api/chat/route.ts` |
| Request guard: rate limit → optional bearer auth → body size → schema | `src/lib/ai/chat-handler.ts`, `src/lib/ai/chat-auth.ts`, `src/lib/ai/chat-request.ts`, `src/lib/ai/limits.ts` |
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
| HTTP POST `/api/chat` | `src/app/api/chat/route.ts:3` → `src/lib/ai/chat-handler.ts:24` | Whole request: headers, body |
| Client identity for rate limiting | `src/lib/rate-limit.ts:98-104` | `X-Forwarded-For` header (ignored when `TRUSTED_PROXY_HOPS=0`; Nth from right otherwise) |
| Optional shared-secret auth | `src/lib/ai/chat-auth.ts:8-14` | `Authorization: Bearer` header (checked after rate limit when `CHAT_API_SECRET` is set) |
| Request body parse | `src/lib/ai/chat-request.ts:75-100` | JSON body (messages, provider, ids; size-capped + strict schema + part-type allow-list) |
| Conversation history → model | `src/lib/ai/chat-handler.ts:67-75` | Client-supplied `user` **and** `assistant` messages, incl. tool parts |
| Client-selected provider | `src/lib/ai/chat-handler.ts:66` | `provider` field (enum-validated) |
| LLM output → tool input | `src/lib/ai/tools.ts:23-35` | `timeZone` string chosen by the model (max 64 chars) |
| LLM output → browser | `src/sections/chat/Chat.tsx:58-82` | Text and tool output rendered as React text nodes |
| Env/config | `src/lib/ai/env.ts:9-29` | Operator-controlled (trusted) |
| CI | `.github/workflows/*.yml` | PR content (read-only token; no `pull_request_target`) |

## 4. Threat Actors & Vectors

- **Unauthenticated network attacker** — reaches `/api/chat` directly unless
  `CHAT_API_SECRET` is configured (optional shared-secret Bearer gate after rate
  limiting). Vectors: provider cost abuse ("denial of wallet", capped by
  `MAX_OUTPUT_TOKENS` × 5 steps and `AGENT_TIMEOUT_MS`), rate-limit evasion via
  spoofed forwarding headers (mitigated by `TRUSTED_PROXY_HOPS`), shared-bucket
  lockout, memory/CPU pressure on the limiter (capped at `DEFAULT_MAX_ENTRIES`),
  prompt injection through forged history.
- **Malicious end user of the chat** — can only affect their own conversation
  (no persistence, no multi-tenant state).
- **Compromised dependency (supply chain)** — `ai`, `@ai-sdk/*`, `next`
  prereleases; mitigated by exact pins, `minimumReleaseAge`, `pnpm audit`,
  Dependabot cooldown (out of scope here; see `/dependency-security-refresh`).
- **Malicious PR content** — CI runs with `contents: read`; CodeQL
  (`codeql.yml`, `analyze` and `analyze-actions` jobs) runs on `push` and weekly
  `schedule` only (no `pull_request` trigger), with `security-events: write`
  scoped per job.

## 5. High-Risk Assets

| Asset | Tag |
|-------|-----|
| `ANTHROPIC_API_KEY`, `OPENAI_API_KEY` (server env only) | CRITICAL |
| Provider billing / quota (spend per request) | STANDARD |
| Availability of `/api/chat` and the Node process memory | STANDARD |
| Ollama endpoint (`OLLAMA_BASE_URL`, operator-set) | STANDARD |
| System instructions of the agent | LOW_CRITICALITY |
| Demo user list (`getUsers.ts`, static constants) | LOW_CRITICALITY |
