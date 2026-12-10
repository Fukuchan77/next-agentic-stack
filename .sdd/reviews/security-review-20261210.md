# セキュリティトリアージ — next-agentic-stack（HEAD b06f4ba、src 全体）

- 対象: HEAD `b06f4ba` のサーバー面全体（main との差分なし）
- 脅威モデル: `.sdd/security/threat-model.md`（`Intent: PRODUCTION`）
- ルール: `~/.claude/skills/security-audit/triage-rules.md`（R01–R12、Stage 3–5）
- 過去のセキュリティレビュー: `.sdd/reviews/security-review-*.md` は存在しない（prior タグなし）
- 確認した依存の版: `ai` 7.1.1、`@ai-sdk/provider-utils` 5.0.88、`@ai-sdk/anthropic` 4.0.115、`@ai-sdk/openai-compatible` 3.0.100、Node v26.15.0
- 手法: 静的解析のみ（エクスプロイトや PoC は実行していない）

## サマリ

| 優先度 | 件数 | 項目 |
|--------|------|------|
| HIGH | 3 | #1 XFF 偽装によるレート制限回避、#3 リミッタ Map の無制限増加と全件 prune、#N1（追加候補）file パートの URL をサーバー側で取得 |
| MEDIUM | 1 | #4 `/api/chat` に認証がない（設計判断。ユーザー判断が必要） |
| LOW | 0 | — |
| Hardening（R02） | 3 | #7、#8、#10 |
| Dismissed（FALSE_POSITIVE） | 5 | #2、#5、#6、#9、#11 |
| NEEDS_RESEARCH | 0 | — |

---

## スコア付き findings

### [HIGH] レート制限キーがクライアント送信の X-Forwarded-For 先頭値で、偽装により制限を回避できる

- **Location**: `src/lib/rate-limit.ts:66-68`
- **CWE**: CWE-348（信頼できないソースの使用）/ CWE-290
- **Ingress**: `src/app/api/chat/route.ts:3` → `src/lib/ai/chat-handler.ts:31`（`limiter.check(clientKey(request))`）→ `src/lib/rate-limit.ts:67`（`request.headers.get("x-forwarded-for")?.split(",")[0]`）
- **Review**: `VALID`
  - R01 PASS: 問題は `clientKey` 自身のロジックにあり、本番ハンドラ `chat-handler.ts:31` から実際に呼ばれる
  - R02 PASS: `/api/chat` の唯一のコスト制御を回避できる（衛生上の問題ではない）
  - R03 PASS: リクエストごとに `X-Forwarded-For: <ランダム値>` を付けるだけ。自動化は容易
  - R04 PASS / R05 PASS
  - R06 N/A
  - R07 N/A
  - R08 N/A
  - R09 PASS: 実効的な緩和策がない。`next start` では `node_modules/next/dist/server/base-server.js:620` が `req.headers['x-forwarded-for'] ??= socket.remoteAddress` なので、クライアントが送った値はそのまま残る。nginx の `$proxy_add_x_forwarded_for` は**末尾に追記する**ため、先頭は引き続きクライアントの値になる。`rate-limit.ts:64` のコメントは偽装リスクを認めているが、コメントは安全性の根拠にならない
  - R10 PASS / R11 PASS（`tests/rateLimit.spec.ts:37` も先頭値の採用を固定している）
  - R12 PASS: HTTP ヘッダは攻撃者が制御できる
- **Viability**: `VIABLE`。`next start`（standalone/Docker）を直接公開する構成でも、追記型のリバースプロキシの背後でも成立する。Vercel はエッジで XFF を上書きするため Vercel 上では緩和されるが、それはプラットフォーム側の対策でありコードの対策ではない
- **Score**: `(I 3 + L 3) × 1.0 = 6.0` → HIGH
  - I=3: provider 課金（STANDARD 資産）の消費と quota 枯渇で全ユーザーが使えなくなる。秘密情報の漏えいはない
  - L=3: 既知のエクスプロイトはないが、自動化は容易
  - 外部公開のため ×1.0。適用した cap はない
- **Fix**: 信頼するプロキシの段数（例 `TRUSTED_PROXY_HOPS`）または採用するヘッダ名を env で明示する。キーは XFF の**右から N 番目**（最寄りの信頼プロキシが追記した値）から取る。信頼プロキシを設定していないときはヘッダを信用せず、単一のバケットにして起動時に警告する。キーは `net.isIP` で検証し、長さも制限する。テスト `tests/rateLimit.spec.ts:37` の期待値も、要件（偽装不可）から導いた値に置き換える

### [HIGH] リミッタ Map が攻撃者の選んだキーで無制限に増え、prune がリクエストごとに全件を走査する

- **Location**: `src/lib/rate-limit.ts:37-41`（毎回の全件 prune）、`src/lib/rate-limit.ts:56`（無条件の `windows.set`）
- **CWE**: CWE-770 / CWE-407
- **Ingress**: `src/lib/rate-limit.ts:67-68`（キー = 任意のヘッダ値）。`src/lib/ai/chat-handler.ts:31` はボディ検証（`:44`）の**前**にエントリを作るため、本文が不正で 400 になるリクエストでも Map は増える
- **Review**: `PROVISIONALLY_VALID`
  - R01 PASS
  - R02 PASS: プロセスの可用性に影響する
  - R03 PASS: #1 の偽装と組み合わせれば、1 クライアントからでも新しいキーを無限に作れる
  - R07 PASS: キーの数（＝リクエストごとの新しい XFF 値）とキーの長さ（ヘッダ上限まで。Node の既定は合計 16 KB）を攻撃者が決められる。Map のサイズ上限はなく、エントリは `windowMs`（既定 60 秒）経つまで消えない
  - R09 PASS: prune は期限切れしか消さないため、ウィンドウ内の増加は止められない
  - R10 PASS / R11 PASS / R12 PASS
  - 実際の影響（イベントループの飽和に必要なリクエスト数、メモリ量）は動的検証が必要なので PROVISIONALLY とした。計算上は、r req/s の流入で n ≈ 60·r 件になり、1 リクエストあたり O(n) の走査、全体で O(n²) になる
- **Viability**: `VIABLE`（#1 と同じ標準構成）。Vercel ではキーが実 IP に限られるため、攻撃者は多数の IP を必要とする
- **Score**: `(I 3 + L 3) × 1.0 = 6.0` → HIGH
  - I=3: 単一インスタンスの CPU とメモリが枯渇し、全ユーザーに影響する。データの損失はない
  - L=3
  - 外部公開のため ×1.0
- **Fix**:
  - `Map` の挿入順は `startedAt` 順になる（新規作成時にだけ挿入され、既存キーの `set` では順序が変わらない）。これを利用して、prune を先頭から走査し、期限内のエントリに当たったら `break` する（O(期限切れ件数)）
  - 最大エントリ数の上限（例 10k）を設け、超えたら最古のエントリを追い出すか、新しいキーを単一の overflow バケットに入れる
  - キーの長さを制限する（または IP 形式を検証する）

### [HIGH]（追加候補）クライアント送信の `file` パートの URL をサーバーが取得する（DNS 経由の SSRF と大量ダウンロード）

> 候補リストにはない。#5（任意のパート）を調べる途中で見つけたため、R05 に従って #5 とは別件として扱う。Stage 2 の再スイープで正式な候補として登録すること。

- **Location**: `src/lib/ai/chat-request.ts:12`（`partSchema = z.looseObject({ type: z.string().min(1) })` があらゆるパート型を通す）、`src/lib/ai/chat-request.ts:26-29`（`superRefine` は user の `text` パートしか検査しない）
- **CWE**: CWE-918（SSRF）/ CWE-770
- **Ingress**: `src/lib/ai/chat-handler.ts:44`（JSON ボディ）→ `:54`（`uiMessages: parsed.data.messages`）。SDK 側の経路は次のとおり:
  1. `node_modules/ai/dist/index.js:8163-8169`: `file` パート `{type:"file", mediaType, url}` を受け付ける
  2. `index.js:7707`、`:7884-7900`: user の file パートを `data: {type:"url", url: new URL(part.url)}` に変換する
  3. `default-stop-condition-DMqqhFyz.js:1394-1435`（`downloadAssets`）と `:992`（`Promise.all` で全件を並列取得）: モデルが URL をネイティブに扱わない場合、サーバー側で取得する
- **Review**: `PROVISIONALLY_VALID`
  - R01 PASS: アプリの UI（`src/sections/chat/Chat.tsx:28`）は text しか送らないのに、サーバーは file パートを受け付けて SDK に渡している
  - R03 PASS: 細工した JSON を 1 回 POST するだけ
  - R07 PASS: 1 リクエストで最大 50 メッセージ × 32 パート = 1600 URL を並列取得できる（1 パート約 90 B なので 512 KB に収まる）。1 件あたりの上限は既定の `DEFAULT_MAX_DOWNLOAD_SIZE = 2147483648`（provider-utils `dist/index.js:1588`）で、アプリは `maxBytes` を指定していない
  - R09 PASS（部分的な緩和はある）: provider-utils の `validateDownloadUrl`（`dist/index.js:1275-1311`）は、リテラルのプライベート IP、`localhost`、`.local`、`.internal` を拒否し、リダイレクトも再検証する（`:1488`）。ただし**ホスト名の DNS 解決結果は検査しない**ため、プライベート IP に解決されるドメイン（例: 攻撃者が管理する A レコード、`*.localtest.me` 系）で回避できる。SDK 自身も `index.js:9956` で「untrusted URL には DNS を検証する fetch を使え」と警告している
  - R10 PASS / R11 PASS / R12 PASS
  - provider ごとの到達性:
    - Anthropic の `supportedUrls`（`@ai-sdk/anthropic` `dist/index.js:8346-8348`）は `image/*` と `application/pdf` だけなので、`text/plain` などを指定するとサーバー側で取得される
    - Ollama（openai-compatible）は `supportedUrls` が `{}` なので、常にサーバー側で取得される
  - 取得した内容がモデルの入力になり、応答を通じて読み出せる（non-blind）かどうか、またエンドツーエンドで本当に取得が発火するかは動的検証が必要なので PROVISIONALLY とした
- **Viability**: `VIABLE`（既定の provider 構成。追加の設定は要らない）
- **Score**: `(I 3 + L 3) × 1.0 = 6.0` → HIGH
  - I=3: 内部 HTTP サービスに到達できる。クラウドのメタデータは、IMDSv2、GCP、Azure がいずれも専用ヘッダか PUT を要求するため大半は防がれる。並列の大容量ダウンロードによる OOM で可用性も失われうる
  - L=3
- **Fix**: `chat-request.ts` で受け付けるパート型を allow-list にする（user は `text` のみ。assistant は `text`、`reasoning`、`step-start`、`tool-getCurrentTime`、`dynamic-tool` など UI が実際に往復させる型のみ）。`file`、`reasoning-file`、`source-url` は拒否する。将来ファイル添付を許すなら、`createDownload({ fetch, maxBytes })` に DNS 解決時の IP を検証する transport を渡し、件数の上限も設ける

### [MEDIUM] `/api/chat` に認証がなく、任意のクライアントが operator の provider 課金を消費できる

- **Location**: `src/app/api/chat/route.ts:3`（`export const POST = createChatHandler()`）、`src/lib/ai/chat-handler.ts:22-57`
- **CWE**: CWE-306
- **Ingress**: `src/app/api/chat/route.ts:3`（HTTP POST 全体）
- **Review**: `VALID`
  - R01 PASS
  - R02 PASS: 本番で到達できるエンドポイントであり、R02 が想定する「ローカル専用のテストヘルパー」には当たらない
  - R03 PASS: curl で叩ける
  - R05 PASS
  - R09 PASS: 唯一の制御はレート制限で、#1 で回避でき、しかもインスタンスごとにしか効かない
  - R12 PASS
  - 注記: `README.md:31` は「認証・RBAC はハブにある」と書いており、認証の省略はテンプレートとして**文書化された設計判断**である。コード（spec）を変えるか、デモ専用として制約を明記するかは**ユーザー判断**
- **Viability**: `VIABLE`
- **Score**: `(I 3 + L 2) × 1.0 = 5.0` → MEDIUM
  - I=3: provider 課金と可用性
  - L=2: #1 を直したあとに残るリスクは、多数の IP を使う分散的な濫用になる
- **Fix**（ユーザーの決定が必要）:
  - 選択肢 1: 共有シークレットまたはセッションを要求する
  - 選択肢 2: bot 対策（Turnstile、Vercel BotID など）を入れる
  - いずれの場合も、README に「公開デプロイ時は provider 側の支出上限を設定する」と明記する
  - あわせて、エージェントに `maxOutputTokens` と `timeout` を設定し、1 リクエストあたりの最大コストを固定する（現状 `src/lib/ai/agent.ts` は `stopWhen: isStepCount(5)` のみ）

---

## Hardening notes（R02。LOW 以下で、タスク化は任意）

| # | Location | 内容 | 推奨 |
|---|----------|------|------|
| 7 | `src/lib/ai/chat-request.ts:77` | `z.prettifyError` の文字列を 400 応答でそのまま返している。含まれるのは公開ソースと同じスキーマ構造と、攻撃者自身が送ったキー名だけで、応答は `Response.json` なので XSS にもならない | 本番では固定の文言＋issue のパスだけを返すことも検討する |
| 8 | `src/lib/ai/chat-request.ts:83-100` | ボディの読み取りにアプリ側のタイムアウトがない。ただし上流に制限がある: Node の `server.requestTimeout` 既定 300000 ms と `headersTimeout` 60000 ms（Next の `start-server.js` は上書きしない）、およびサイズ上限 512 KB（R07 → R02） | `AbortSignal.timeout` で読み取りを打ち切る。リバースプロキシ側の `client_body_timeout` も設定する |
| 10 | `next.config.ts:3-5` | CSP、`frame-ancestors`、`X-Content-Type-Options`、`Referrer-Policy` を設定していない。middleware/proxy もない。LLM の出力は React のテキストノードとして描画される | `headers()` で基本のセキュリティヘッダを付与する |
| — | `src/lib/ai/tools.ts:27-30` | （#9 由来）`timeZone` に長さの上限がない。実害はない（下記の Dismissed を参照） | `z.string().max(64)` を付ける |
| — | `src/lib/ai/agent.ts:14-23` | `maxOutputTokens` と `timeout` が未設定で、1 リクエストあたりのコスト上限が provider の既定値に依存している | #4 の Fix を参照 |

---

## Dismissed

| # | Location | CWE | Status | ルール | 理由 |
|---|----------|-----|--------|--------|------|
| 2 | `src/lib/rate-limit.ts:68` | CWE-770 | FALSE_POSITIVE | R03 | 標準構成では「ヘッダなしのクライアント」がハンドラに届かない。`next start` は `base-server.js:620` で XFF が無ければソケットのアドレスを補い、Vercel もエッジで XFF を付ける。攻撃者は XFF を空にすれば `"anonymous"` に入れるが、そのバケットを共有する正規クライアントが存在しない。（別件の注意: XFF を付けないプロキシの背後では、全員がプロキシの IP 1 つを共有する。これは設定の問題で、#1 の Fix で扱う） |
| 5 | `src/lib/ai/chat-request.ts:23` | CWE-345 | FALSE_POSITIVE | R03, R05 | SDK は tool パートを tool 定義と照合している（`ai/dist/index.js:8472-8547`）。`getCurrentTime` の input はスキーマで検証され、output は `outputSchema` がないため検証されない。偽造した履歴が影響するのは攻撃者自身の会話だけで、永続化もマルチテナントの状態もない（脅威モデル §4）。特権を持つツールもない。user テキストですでに可能なプロンプト注入以上のことはできず、越える信頼境界がない。（同じ箇所で見つけた file パートの SSRF は、#N1 として別件で記録した） |
| 6 | `src/lib/ai/chat-request.ts:47` | CWE-639 | FALSE_POSITIVE | R09 | `providerSchema = z.enum(PROVIDERS)`（`env.ts:7`）による allow-list がある。モデル ID と `OLLAMA_BASE_URL` は operator の env から取り（`registry.ts:18-30`）、クライアントは変えられない。provider の選択は UI の正規機能である（`Chat.tsx:28`）。operator が provider を制限したい場合は env の allow-list が改善策になる |
| 7 | `src/lib/ai/chat-request.ts:77` | CWE-209 | FALSE_POSITIVE | R02 | Hardening notes に移した |
| 8 | `src/lib/ai/chat-request.ts:83` | CWE-400 | FALSE_POSITIVE | R07→R02 | 上流に制限がある（Node `requestTimeout` 300 s、512 KB 上限）。Hardening notes に移した |
| 9 | `src/lib/ai/tools.ts:27` | CWE-20 | FALSE_POSITIVE | R07 | 値の出どころはモデルの出力で、長さは出力トークンで頭打ちになる。`Intl.DateTimeFormat` は不正な値を O(長さ) で RangeError にする（`tools.ts:12-17`）。クライアントが送った tool パートは履歴として扱われるだけで、実行されない（承認フローの対象ツールもない） |
| 10 | `next.config.ts:3` | CWE-693 | FALSE_POSITIVE | R02 | Hardening notes に移した |
| 11 | `src/lib/ai/chat-handler.ts:52` | CWE-209 | FALSE_POSITIVE | R09 | AI SDK の既定でエラーはマスクされる: `toUIMessageStream` の `onError: onError ?? (() => "An error occurred.")`（`ai/dist/index.js:4189`）と `toUIMessageChunk` の既定（`:3832-3833`）。ツールのエラーとして UI に届くのは `getCurrentTime` 自身の RangeError の文言だけで、秘密情報を含まない。ストリーム開始前の例外（`validateUIMessagesForAgent`、`parseAiEnv`）はハンドラの外に投げられ、Next の本番では汎用の 500 になる |
