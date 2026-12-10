import { parseAiEnv } from "@/lib/ai/env";

test("parseAiEnv applies defaults when variables are unset", () => {
	const env = parseAiEnv({});

	expect(env.AI_PROVIDER).toBe("anthropic");
	expect(env.OLLAMA_BASE_URL).toBe("http://localhost:11434/v1");
	expect(env.ANTHROPIC_MODEL).not.toBe("");
	expect(env.OPENAI_MODEL).not.toBe("");
	expect(env.OLLAMA_MODEL).not.toBe("");
});

test("parseAiEnv accepts explicit values", () => {
	const env = parseAiEnv({ AI_PROVIDER: "ollama", OLLAMA_MODEL: "llama3.2" });

	expect(env.AI_PROVIDER).toBe("ollama");
	expect(env.OLLAMA_MODEL).toBe("llama3.2");
});

test("parseAiEnv rejects an unknown provider", () => {
	expect(() => parseAiEnv({ AI_PROVIDER: "unknown" })).toThrow(/AI_PROVIDER/);
});

test("parseAiEnv rejects an invalid Ollama URL", () => {
	expect(() => parseAiEnv({ OLLAMA_BASE_URL: "not a url" })).toThrow(/OLLAMA_BASE_URL/);
});

test("parseAiEnv applies and coerces the chat rate limit settings", () => {
	expect(parseAiEnv({})).toMatchObject({
		CHAT_RATE_LIMIT_MAX: 20,
		CHAT_RATE_LIMIT_WINDOW_SECONDS: 60,
	});
	expect(parseAiEnv({ CHAT_RATE_LIMIT_MAX: "5" }).CHAT_RATE_LIMIT_MAX).toBe(5);
	expect(() => parseAiEnv({ CHAT_RATE_LIMIT_MAX: "0" })).toThrow(/CHAT_RATE_LIMIT_MAX/);
});

test("parseAiEnv defaults to trusting no proxy and requiring no secret", () => {
	const env = parseAiEnv({});

	expect(env.TRUSTED_PROXY_HOPS).toBe(0);
	expect(env.CHAT_API_SECRET).toBeUndefined();
});

test("parseAiEnv validates TRUSTED_PROXY_HOPS and CHAT_API_SECRET", () => {
	expect(parseAiEnv({ TRUSTED_PROXY_HOPS: "2" }).TRUSTED_PROXY_HOPS).toBe(2);
	expect(() => parseAiEnv({ TRUSTED_PROXY_HOPS: "-1" })).toThrow(/TRUSTED_PROXY_HOPS/);
	expect(() => parseAiEnv({ TRUSTED_PROXY_HOPS: "99" })).toThrow(/TRUSTED_PROXY_HOPS/);
	expect(() => parseAiEnv({ CHAT_API_SECRET: "short" })).toThrow(/CHAT_API_SECRET/);
	expect(parseAiEnv({ CHAT_API_SECRET: "" }).CHAT_API_SECRET).toBeUndefined();
	expect(parseAiEnv({ CHAT_API_SECRET: "a".repeat(16) }).CHAT_API_SECRET).toBe("a".repeat(16));
});
