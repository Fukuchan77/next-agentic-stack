# 002-chat-api-abuse-hardening — Technical Plan

要件は [spec.md](spec.md)（REQ-101〜106）。`DES-#.#` は tasks と traceability が参照する安定 ID で、
節を足すときは末尾に番号を足し、既存の番号を付け替えない。新規 dependency は追加しない。

## Summary (DES-1)

`/api/chat` の防御を、クライアント入力を信頼しない形に直す。順序は
rate limit → 共有シークレット認証（任意）→ body size → strict schema → モデル呼び出しで、
認証は総当たりも rate limit で数えるため rate limit の後に置く。

## DES-3.1 クライアント識別とレート制限（REQ-101, REQ-102）

- `clientKey(request, trustedProxyHops)`: 0 ならヘッダを見ない。N なら XFF の右から N 番目を `net.isIP`
  で検証し、IPv6 は /64 に丸める。欠落・不正は共有キー `__untrusted__`。`x-real-ip` は使わない。
- `createRateLimiter`: 挿入順 Map を先頭から走査し、生存ウィンドウで打ち切る。通常キーは
  `maxEntries - 1` 件まで、残り 1 枠は overflow バケット専用。64 文字超のキーは overflow へ。
  `store` を注入できる（件数・走査回数をテストで観測するため）。
- `TRUSTED_PROXY_HOPS` は `env.ts` の Zod スキーマで 0〜10。0 のとき最初のリクエストで 1 回だけ警告する。

## DES-3.2 リクエスト検証（REQ-103）

`chat-request.ts` の `superRefine` が role ごとの part 型 allow-list を適用する
（user: `text`、assistant: `text` / `reasoning` / `step-start` / `tool-getCurrentTime` / `dynamic-tool`）。
`file` / `reasoning-file` / `source-url` は allow-list 外で `400`。

## DES-3.3 共有シークレット認証と UI（REQ-104）

- `chat-auth.ts`: `Authorization: Bearer` を SHA-256 + `timingSafeEqual` で比較。未設定なら通す。
- `page.tsx`（Server Component）は `Boolean(CHAT_API_SECRET)` だけを `Chat` に渡す。値は渡さない。
- `Chat.tsx` はアクセスキー入力欄を `requiresAccessKey` のときだけ出し、メモリ上の state から
  `sendMessage` の `headers` に載せる。永続化しない。

## DES-3.4 コスト上限とヘッダ（REQ-105, REQ-106）

`agent.ts` に `maxOutputTokens: 2048` と `timeout: { totalMs: 60_000 }`（定数は `limits.ts`）。
`next.config.ts` の `headers()` で 4 つの基本ヘッダ。`tools.ts` の `timeZone` は `.max(64)`。

## DES-7 エラー処理と境界条件

- 認証失敗は `401` + `WWW-Authenticate: Bearer`（rate limit ヘッダ付き）。理由は区別しない。
- 信頼プロキシ設定より XFF の段数が少ない場合は共有キーに落ちる（安全側の失敗）。
- 非対応: 分散環境の厳密な制限（共有ストアが必要）、Hardening #7 / #8（上流に制限がある）。

## DES-8 Constitution Compliance

| MUST 群 | 適合 |
|---|---|
| 1. 責務分離・言語 | 文書は日本語、識別子とコメントは英語。Next の `headers()` は `node_modules/next/dist/docs/app/api-reference/config/next-config-js/headers.md` で確認した。認証・RBAC は複製せず、入口制限に留める（ハブの責務は維持）。 |
| 1. `/api/chat` の防御順序と上限 | rate limit → 認証 → body size → schema の順を維持（constitution 1.1.0 で改定）。出力トークン・実行時間・キー数に上限を設けた。クライアントヘッダを信頼境界に使わず、URL を含む part を allow-list で拒否する。 |
| 2. 証拠に基づく検証 | 脅威モデルとレビューを `.sdd/` にコミットし、各要件にテストを対応させた（traceability.md）。 |
| 3. 型安全なサーバーファースト | env は Zod で検証し、シークレットはサーバーで読み、クライアントへは真偽値だけを渡す。 |
| 4. 決定論的で隔離された検証 | テストはネットワーク・実 LLM を使わず、`Clock` と `MockLanguageModel` を注入する。ミュータント（`break` 除去、allow-list 削除）で検出力を確認した。 |
| 5. 品質ゲートと予算 | `lint` → `typecheck` → `test:run` → `build` と `size`、chromium E2E を実行した。client バンドルは予算内。 |
| 6. 依存管理 | 依存・lockfile・`allowBuilds`・CI は変更しない。 |
