# 002-chat-api-abuse-hardening — Implementation Tasks

規約は spec 001 の tasks.md と同じ（`_Boundary:_` / `_Depends:_` / `_Traces:_`）。
テストを先に書き、Red を確認してから実装した。

## 1. レート制限（DES-3.1）

- [x] 1.1 `clientKey` と `createRateLimiter` の失敗条件をテストで固定する（偽装 XFF、右から N 番目、IPv6 /64、キー数上限、走査回数）
  _Boundary:_ `tests/rateLimit.spec.ts` · _Depends:_ none · _Traces:_ REQ-101, REQ-102, DES-3.1
- [x] 1.2 `rate-limit.ts` と `TRUSTED_PROXY_HOPS`（`env.ts`）を実装し、ハンドラに配線する
  _Boundary:_ `src/lib/rate-limit.ts`, `src/lib/ai/env.ts`, `src/lib/ai/chat-handler.ts` · _Depends:_ 1.1 · _Traces:_ REQ-101, REQ-102, DES-3.1

## 2. リクエスト検証（DES-3.2）

- [x] 2.1 file / source-url の拒否と、assistant 許可 5 種の受理をテストで固定する
  _Boundary:_ `tests/chatRoute.spec.ts` · _Depends:_ none · _Traces:_ REQ-103, DES-3.2
- [x] 2.2 part 型の allow-list を実装する
  _Boundary:_ `src/lib/ai/chat-request.ts` · _Depends:_ 2.1 · _Traces:_ REQ-103, DES-3.2

## 3. 認証と UI（DES-3.3）

- [x] 3.1 Bearer 認証（401・rate limit 後・定数時間）と Chat のアクセスキー欄をテストで固定する
  _Boundary:_ `tests/chatRoute.spec.ts`, `tests/Chat.spec.tsx`, `tests/env.spec.ts` · _Depends:_ none · _Traces:_ REQ-104, DES-3.3
- [x] 3.2 `chat-auth.ts`、ハンドラ、`page.tsx`、`Chat.tsx` を実装する
  _Boundary:_ `src/lib/ai/chat-auth.ts`, `src/lib/ai/chat-handler.ts`, `src/app/page.tsx`, `src/sections/chat/Chat.tsx` · _Depends:_ 3.1 · _Traces:_ REQ-104, DES-3.3

## 4. コスト上限とヘッダ（DES-3.4）

- [x] 4.1 エージェントの上限値（2048 / 60,000 をリテラルで）、セキュリティヘッダ、`timeZone` 上限のテストと実装
  _Boundary:_ `src/lib/ai/agent.ts`, `src/lib/ai/limits.ts`, `src/lib/ai/tools.ts`, `next.config.ts`, `tests/agent.spec.ts`, `tests/tools.spec.ts`, `tests/securityHeaders.spec.ts` · _Depends:_ none · _Traces:_ REQ-105, REQ-106, DES-3.4

## 5. 文書とゲート

- [x] 5.1 constitution 1.1.0、AGENTS.md、steering、README、`.env.example`、本 spec 一式を更新する
  _Boundary:_ `.sdd/`, `specs/002-chat-api-abuse-hardening/`, `README.md`, `AGENTS.md`, `.env.example` · _Depends:_ 1.2, 2.2, 3.2, 4.1 · _Traces:_ REQ-101〜REQ-106, DES-8
- [x] 5.2 `lint` → `typecheck` → `test:run` → `build`、`size`、chromium E2E を実行する
  _Boundary:_ none · _Depends:_ 5.1 · _Traces:_ DES-8
