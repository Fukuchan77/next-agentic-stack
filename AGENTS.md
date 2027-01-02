# AGENTS.md

This file provides guidance to AI coding agents when working with code in this repository.

## Project Governance

- `.sdd/memory/constitution.md` is the authoritative source for non-negotiable
  project principles and governance.
- Read and apply every relevant `MUST` rule before producing a design, tasks, or
  implementation. Record constitution compliance in SDD plans and reviews.
- If this file or another project artifact conflicts with the constitution, the
  constitution takes precedence. Amend the constitution and its Sync Impact
  Report before adopting a conflicting workflow.
- Spec reference rule (constitution 1.2.0): completed specs move to `archive/` under `specs/` with an
  `ARCHIVED.md`, and code, config and docs never cite spec paths, numbers or requirement IDs
  (`tests/repo/no-spec-references.spec.ts` enforces it). Put what is needed in the docs.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

`next dev` restores this block if you remove it. Commit it with your changes to keep the working tree clean.

<!-- END:nextjs-agent-rules -->

## Commands

Tasks are managed via **mise**. Always check [mise.toml](mise.toml) for available tasks.

| Action             | Command              |
| ------------------ | -------------------- |
| Dev server (127.0.0.1 only; `mise run dev:lan` for other machines) | `mise run dev` |
| Build              | `mise run build`     |
| Unit tests (watch) | `mise run test`      |
| Unit tests (once)  | `mise run test:run`  |
| E2E tests          | `mise run test:e2e`  |
| Lint check         | `mise run lint`      |
| Lint + format fix  | `mise run lint:fix`  |
| Type check         | `mise run typecheck` |
| Bundle size        | `mise run size`      |
| Dependency updates | `mise run outdated`  |
| Secret scan        | `mise run secret-scan` / `secret-scan:staged` |
| Pre-completion gate | `mise run gate` (lint → typecheck → test:run → build, in sequence) |

Direct pnpm equivalents (when mise is unavailable):

- `pnpm exec vitest run` — run unit tests once
- `pnpm exec vitest run tests/Chat.spec.tsx` — run a single test file
- `pnpm exec biome check .` — lint check
- `pnpm typecheck` — `next typegen` + `tsc --noEmit` for `src` and `tests`

## Before claiming done

A proxy signal is not the fact you want to confirm.

- For each behaviour a test claims to protect, break the code and see that test fail.
- A manual PASS states what was measured, and fails when the step it measures did not run.
- A new or changed workflow counts as working only after a run on GitHub.
- A backend (model, provider) counts as supported only after one successful run against the real thing.

## Architecture

### Tech stack

- **Node.js 26.15** + **pnpm 12.31** (pinned in `mise.toml` and `package.json`)
- **Next.js 16.6 canary** (App Router, Turbopack is the default bundler) + **React 19.3**
- **TypeScript 7.2 nightly** — the Go-native compiler; `tsc` is fast, and there is no JS compiler API
- **Vercel AI SDK 7** — `ToolLoopAgent`, `createAgentUIStreamResponse`, `useChat` (`@ai-sdk/react`)
- **Providers** — Anthropic (`@ai-sdk/anthropic`), OpenAI (`@ai-sdk/openai`), Ollama (`@ai-sdk/openai-compatible`)
- **Zod 4.6** — validation for env vars, request bodies and tool inputs
- **Biome 2.6** — linting and formatting (with the `next`, `react` and `test` domains)
- **Vitest 5** — unit testing ([vitest.config.ts](vitest.config.ts), jsdom)
- **Playwright 1.67 alpha** — E2E testing ([playwright.config.ts](playwright.config.ts))
- **shadcn/ui (new-york) + Tailwind CSS 4** — Tailwind runs through `@tailwindcss/postcss` ([postcss.config.mjs](postcss.config.mjs)); theme tokens in `src/app/globals.css`; components in `src/components/ui`

### Directory structure

```text
src/
  app/                          # App Router (layout, page, api/chat/route.ts)
  components/agent-ui/          # Presentational agent UI components from hub
  components/ui/                # shadcn/ui components (source we own)
  lib/                          # clock / rate-limit / utils (cn)
  lib/ai/                       # providers / model-allowlist / env / registry / agent / tools / chat-auth / chat-handler / chat-request / limits
  sections/{domain}/
    ComponentName.tsx           # Component (Server by default; "use client" only when needed)
    getFeatureName.ts           # Data access called from Server Components
tests/
  *.spec.ts(x)                  # Vitest unit tests
  agent-ui/*.spec.tsx           # Agent UI fixture unit tests
  repo/*.spec.ts                # Repository contract tests
  helpers/mockModel.ts          # MockLanguageModelV4 factories (ai/test)
  e2e/*.spec.ts                 # Playwright E2E tests
```

## Non-Obvious Patterns

- **Check for updates before starting work** — this repo exists to try the newest releases, so run `mise run outdated` at the start of a task. `pnpm outdated` does not report newer builds of the exact-pinned prereleases; `scripts/check-updates.mjs` does (respecting `minimumReleaseAge`). Apply updates in their own commit and re-run typecheck / tests / build.
- **`/api/chat` is guarded before the model is called** — `src/lib/ai/chat-handler.ts` runs rate limit (`429`) → optional `CHAT_API_SECRET` bearer check (`401`) → body size (`413`) → `z.strictObject` request schema with a part-type allow-list (`400`; `file`/`source-url` parts are rejected because the AI SDK would fetch their URLs server-side). The route file only does `export const POST = createChatHandler()` because App Router route files may export nothing but HTTP methods; tests call `createChatHandler({ now, rateLimiter })` for a fresh limiter per test. Input limits live in `src/lib/ai/limits.ts` (zod-free, shared with the client's `maxLength`). The rate limiter is in-process memory — per instance, not global, with a bounded key count. Never key it on a client-sent header: `clientKey(request, TRUSTED_PROXY_HOPS)` ignores `X-Forwarded-For` at 0 hops and takes the Nth address from the right otherwise.
- **Inject time, never call `new Date()` in tools** — tools and the rate limiter take a `Clock` (`src/lib/clock.ts`); `createChatAgent(model, { now })` threads it into `createGetCurrentTimeTool(now)`. Tests pass a fixed clock.
- **Secret scanning is `gitleaks git`, never `gitleaks dir`** — `dir` would walk `node_modules/` and `.next/`. The CI job needs `fetch-depth: 0` or it scans a single commit.

- **AI SDK v7 naming** — `system` → `instructions`, `stepCountIs` → `isStepCount`, `onFinish` → `onEnd`, `fullStream` → `stream`. Check `node_modules/ai/docs` (shipped with the package) before relying on memory of older versions.
- **Model IDs live only in `src/lib/ai/model-allowlist.ts`** — `MODEL_ALLOWLIST` mirrors the hub's `packages/config/src/model-allowlist.ts` (same values, first entry = default) and `env.ts` takes its defaults from `DEFAULT_MODEL_ID`. Do not hardcode a model string anywhere else (tests excepted); update both repos together. The list is not enforced at runtime — env vars can still name another model.
- **Keep zod out of client code** — `src/lib/ai/providers.ts` and `src/lib/ai/limits.ts` are imported by the client `Chat` component, so they must stay zod-free. Put Zod schemas in server modules (`env.ts`, `chat-request.ts`, `tools.ts`).
- **Server-only modules** — `env.ts`, `registry.ts`, `agent.ts` must never be imported (as values) from `"use client"` files. `import type { ChatAgentUIMessage }` is fine.
- **Tool part names** — a tool registered as `getCurrentTime` arrives in the UI as `part.type === "tool-getCurrentTime"`.
- **shadcn/ui components are copied source** — `src/components/ui/*` is ours to edit; [components.json](components.json) points the `shadcn` CLI at `src/app/globals.css` and `@/components/ui`. Use the native `<select>` (`NativeSelect`), not Radix `Select`, where a plain dropdown will do: it keeps label association and Playwright's `selectOption` working.
- **Tailwind scans `src/` only** — `globals.css` imports `tailwindcss` with `source("../")`. Without it Tailwind's auto-detection also reads `README.md`/`docs/` and ships utilities for words found there. Dark mode is Tailwind's default `prefers-color-scheme` variant; tokens switch in a media query, not a `.dark` class.
- **CSS budget is mostly fixed cost** — preflight + theme variables are ~2.2 kB brotli before any utility class; the `size-limit` CSS cap is 6 kB.
- **Path alias** — `@/*` → `src/*` (tsconfig `paths`; mirrored in `vitest.config.ts`).
- **Vitest globals enabled** — tests use `test`, `expect`, `vi` without imports (typed via `tests/tsconfig.json`). Route handler tests use `// @vitest-environment node`.
- **`next-env.d.ts` is generated** — it is gitignored; `pnpm typecheck` runs `next typegen` first so `tsc` works on a fresh clone.
- **Playwright webServer runs `next` directly** — under pnpm 12, `pnpm start`/`pnpm exec` do not forward the shutdown signal to `next-server`, which hangs Playwright after the run. Always launch E2E via `pnpm test:e2e` / `pnpm exec playwright test` so `node_modules/.bin` is on `PATH`.
- **E2E never calls a real LLM** — `/api/chat` is mocked with `page.route` returning a UI Message Stream (SSE).
- **Prerelease pins** — `typescript`, `next`, `@playwright/test` are pinned to exact prerelease builds that are at least 24 h old (to satisfy `minimumReleaseAge`). Do not switch them to ranges.
- **Dependabot** — weekly npm + GitHub Actions PRs with `cooldown: 1 day` (mirrors `minimumReleaseAge`). `ai`/`@ai-sdk/*` are grouped because they share `@ai-sdk/provider-utils`; `next`/`typescript` prerelease pins are grouped into one PR; shadcn/ui runtime deps (`radix-ui`, `class-variance-authority`, `clsx`, `tailwind-merge`, `lucide-react`) are the `ui` group. `@playwright/test` is ignored — Dependabot ranks timestamp-style alphas (`1.64.0-alpha-1789764292000`) above date-style ones and opens downgrade PRs, so check it with `mise run outdated` (compares publish time). Remove the ignore once it moves to a stable caret range.
- **Build scripts** — pnpm 12 uses `allowBuilds` (not `onlyBuiltDependencies`/`ignoredBuiltDependencies`) in `pnpm-workspace.yaml`.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
