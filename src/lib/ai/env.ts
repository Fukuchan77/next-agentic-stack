import { z } from "zod";
import { DEFAULT_MODEL_ID } from "./model-allowlist";
import { PROVIDERS } from "./providers";

// サーバー専用。API キー(ANTHROPIC_API_KEY / OPENAI_API_KEY)は各プロバイダ SDK が
// process.env から直接読むため、ここではモデル選択に関わる値のみ検証する。
export const providerSchema = z.enum(PROVIDERS);

const aiEnvSchema = z.object({
	AI_PROVIDER: providerSchema.default("anthropic"),
	ANTHROPIC_MODEL: z.string().min(1).default(DEFAULT_MODEL_ID.anthropic),
	OPENAI_MODEL: z.string().min(1).default(DEFAULT_MODEL_ID.openai),
	OLLAMA_MODEL: z.string().min(1).default(DEFAULT_MODEL_ID.ollama),
	// Ollama の OpenAI 互換エンドポイント
	OLLAMA_BASE_URL: z.url().default("http://localhost:11434/v1"),
	// /api/chat のレート制限(クライアントごと・固定ウィンドウ)
	CHAT_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(20),
	CHAT_RATE_LIMIT_WINDOW_SECONDS: z.coerce.number().int().positive().default(60),
	// 信頼するリバースプロキシの段数。0 のときは X-Forwarded-For を信用せず、全クライアントが
	// 1 つのレート制限バケットを共有する。Vercel など 1 段のプロキシの背後なら 1。
	TRUSTED_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(0),
	// 設定すると /api/chat が `Authorization: Bearer <secret>` を要求する(未設定なら認証なし)
	CHAT_API_SECRET: z
		.string()
		.min(16, "CHAT_API_SECRET must be at least 16 characters")
		.max(256)
		.optional()
		.or(z.literal("").transform(() => undefined)),
});

export type AiEnv = z.infer<typeof aiEnvSchema>;

export function parseAiEnv(env: Record<string, string | undefined> = process.env): AiEnv {
	const result = aiEnvSchema.safeParse(env);
	if (!result.success) {
		throw new Error(`Invalid AI environment variables:\n${z.prettifyError(result.error)}`);
	}
	return result.data;
}
