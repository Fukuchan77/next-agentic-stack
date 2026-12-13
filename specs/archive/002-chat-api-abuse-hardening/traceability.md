# 002-chat-api-abuse-hardening — Traceability

| Requirement | Design | Task | 実装 | Test | Commit |
|-------------|--------|------|------|------|--------|
| REQ-101 | DES-3.1, DES-8 | 1.1, 1.2 | `src/lib/rate-limit.ts`（`clientKey`）、`src/lib/ai/env.ts`、`src/lib/ai/chat-handler.ts` | `tests/rateLimit.spec.ts`、`tests/chatRoute.spec.ts`、`tests/env.spec.ts` | 本 PR |
| REQ-102 | DES-3.1, DES-8 | 1.1, 1.2 | `src/lib/rate-limit.ts`（`createRateLimiter`） | `tests/rateLimit.spec.ts` | 本 PR |
| REQ-103 | DES-3.2, DES-8 | 2.1, 2.2 | `src/lib/ai/chat-request.ts` | `tests/chatRoute.spec.ts` | 本 PR |
| REQ-104 | DES-3.3, DES-8 | 3.1, 3.2 | `src/lib/ai/chat-auth.ts`、`src/lib/ai/chat-handler.ts`、`src/app/page.tsx`、`src/sections/chat/Chat.tsx` | `tests/chatRoute.spec.ts`、`tests/Chat.spec.tsx`、`tests/env.spec.ts` | 本 PR |
| REQ-105 | DES-3.4, DES-8 | 4.1 | `src/lib/ai/agent.ts`、`src/lib/ai/limits.ts` | `tests/agent.spec.ts` | 本 PR |
| REQ-106 | DES-3.4, DES-8 | 4.1 | `next.config.ts`、`src/lib/ai/tools.ts` | `tests/securityHeaders.spec.ts`、`tests/tools.spec.ts` | 本 PR |

Constitution: 1.1.0 で `/api/chat` の防御順序と上限の MUST を拡張した（Sync Impact Report 参照）。
Spec 001 の「Immediate phase は `/api/chat` を変更しない」は 001 の範囲であり、本 spec には適用されない。
