# 002-chat-api-abuse-hardening — Requirements

出典: [security-review-20261210.md](../../../.sdd/reviews/security-review-20261210.md) と
[threat-model.md](../../../.sdd/security/threat-model.md)（`Intent: PRODUCTION`、HEAD `b06f4ba`）。
目的: 公開された `POST /api/chat` で、provider 課金とプロセスの可用性を第三者に消費されないようにする。

## Requirements

| ID | 要件 | 指摘 |
|----|------|------|
| REQ-101 | レート制限のキーは、クライアントが送る `X-Forwarded-For` / `X-Real-IP` の値で選べてはならない。`TRUSTED_PROXY_HOPS`（0〜10、既定 0）が 0 のときはヘッダを信用せず全クライアントが 1 バケットを共有し、起動後の最初のリクエストで警告を 1 回出す。N のときは XFF の右から N 番目を使い、`net.isIP` で検証して、欠落・不正なら共有バケットに落とす。 | HIGH #1 |
| REQ-102 | レート制限器の状態は有界でなければならない。掃除は期限切れ件数に比例し（挿入順で先頭から走査し、生存エントリで打ち切る）、同時に保持するウィンドウ数は overflow バケットを含めて上限（既定 10,000）以下とし、超過分と長すぎるキーは 1 つの overflow バケットで数える。 | HIGH #3 |
| REQ-103 | リクエスト検証は part 型を allow-list で制限する。user は `text` のみ、assistant は `text` / `reasoning` / `step-start` / `tool-getCurrentTime` / `dynamic-tool` のみ。`file` / `reasoning-file` / `source-url` を含む他の型は `400` で拒否する（AI SDK がサーバー側で URL を取得するのを防ぐ）。 | HIGH #N1 |
| REQ-104 | `CHAT_API_SECRET`（16 文字以上）を設定したとき、`/api/chat` は `Authorization: Bearer <secret>` を定数時間で比較し、不一致は `401` にする。認証は rate limit の後（総当たりも制限するため）、body size の前に行う。未設定なら認証しない。UI は、サーバーが要求しているときだけアクセスキー入力欄を出し、メモリ上にのみ保持して Bearer で送る（バンドルにシークレットを含めない）。 | MEDIUM #4 |
| REQ-105 | エージェントは 1 ステップの `maxOutputTokens`（2,048）と全体の `timeout.totalMs`（60 秒）を持つ。 | MEDIUM #4 |
| REQ-106 | `next.config.ts` は基本のセキュリティヘッダ（`X-Content-Type-Options` / `Referrer-Policy` / `X-Frame-Options` / `Permissions-Policy`）を全ルートに付ける。`getCurrentTime` の `timeZone` は最大 64 文字。 | Hardening #10, #9 |

## 設計メモ

- **共有シークレットの位置づけ**: ブラウザのバンドルにシークレットは置けないため、`CHAT_API_SECRET` は
  「アクセスキー」として利用者が入力する方式にした。これは本物のユーザー認証ではなく、
  公開デモ・社内ツール向けの入口制限である。ユーザー単位の認証・RBAC はハブの責務で、本リポジトリは複製しない。
- **`TRUSTED_PROXY_HOPS` 既定 0 の影響**: プロキシの背後で何も設定しないと全員が 1 バケットを共有する
  （安全側の失敗）。Vercel など 1 段のプロキシなら `1`、追記型の nginx 1 段なら `1`。
- **採用しなかった案**: Turnstile / BotID（外部サービス依存が増える）、署名付きセッション cookie
  （ページを開けば誰でも取得できるため認証にならない）。
- **未対応**: レート制限は引き続きプロセス内メモリ（インスタンスごと）。分散環境の厳密な制限は共有ストアが必要。
  Hardening #7（400 応答の詳細）と #8（ボディ読み取りのアプリ側タイムアウト）は上流の制限があるため見送り。

## ハブへ移すべき知見（`vaz-agentic-ai-next`）

1. XFF の先頭値をレート制限キーにしない。追記型プロキシでは先頭はクライアント制御。信頼段数を env で明示し、右から数える。
2. 固定ウィンドウの `Map` は挿入順で掃除を打ち切り、キー数に上限を設ける。キー作成はボディ検証より前に起きるため、400 でも増える。
3. `uiMessages` に `file` パートを通すと AI SDK が URL をサーバー側で取得する。DNS 解決後の IP は検査されない。part 型は allow-list にする。
4. エージェントには `maxOutputTokens` と `timeout` を付け、README に provider 側の支出上限の設定を書く。
