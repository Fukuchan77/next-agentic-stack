import { createChatAgent } from "@/lib/ai/agent";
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

	// 値は spec REQ-105 から独立に固定する(定数を同時に変えたら、このテストと spec も更新が要る)
	expect(agent.settings).toMatchObject({ maxOutputTokens: 2048, timeout: { totalMs: 60_000 } });
});
