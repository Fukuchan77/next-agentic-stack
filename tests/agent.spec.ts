import { createChatAgent } from "@/lib/ai/agent";
import { AGENT_TIMEOUT_MS, MAX_OUTPUT_TOKENS } from "@/lib/ai/limits";
import { createToolCallingModel } from "./helpers/mockModel";

const NOW = new Date("2026-01-02T03:04:05Z");

test("chat agent runs the getCurrentTime tool and then answers", async () => {
	const agent = createChatAgent(
		createToolCallingModel("getCurrentTime", { timeZone: "UTC" }, "It is noon."),
		{ now: () => NOW },
	);

	const result = await agent.generate({ prompt: "What time is it?" });

	expect(result.text).toBe("It is noon.");
	const toolResults = result.steps.flatMap((step) => step.toolResults);
	expect(toolResults).toHaveLength(1);
	expect(toolResults[0]).toMatchObject({
		toolName: "getCurrentTime",
		output: { timeZone: "UTC", iso: "2026-01-02T03:04:05.000Z" },
	});
});

test("chat agent bounds the per-request cost with output tokens and a timeout", () => {
	const agent = createChatAgent(createToolCallingModel("getCurrentTime", {}, "ok"));

	expect(agent.settings).toMatchObject({
		maxOutputTokens: MAX_OUTPUT_TOKENS,
		timeout: { totalMs: AGENT_TIMEOUT_MS },
	});
});
