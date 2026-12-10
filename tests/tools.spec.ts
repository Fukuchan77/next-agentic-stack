import type { z } from "zod";
import { createGetCurrentTimeTool, getCurrentTime } from "@/lib/ai/tools";

const NOW = new Date("2026-01-02T03:04:05Z");

test("getCurrentTime formats the time in the requested time zone", () => {
	const result = getCurrentTime("Asia/Tokyo", NOW);

	expect(result.timeZone).toBe("Asia/Tokyo");
	expect(result.iso).toBe("2026-01-02T03:04:05.000Z");
	expect(result.formatted).toContain("12:04:05");
});

test("getCurrentTime throws on an unknown time zone", () => {
	expect(() => getCurrentTime("Mars/Olympus_Mons", NOW)).toThrow(RangeError);
});

test("getCurrentTime tool reads the time from the injected clock", async () => {
	const tool = createGetCurrentTimeTool(() => NOW);

	const result = await tool.execute?.(
		{ timeZone: "UTC" },
		{ toolCallId: "call-1", messages: [], context: {} },
	);

	expect(result).toMatchObject({ timeZone: "UTC", iso: "2026-01-02T03:04:05.000Z" });
});

test("getCurrentTime tool rejects an overlong time zone", () => {
	const inputSchema = createGetCurrentTimeTool(() => NOW).inputSchema as z.ZodType;

	expect(inputSchema.safeParse({ timeZone: "a".repeat(65) }).success).toBe(false);
	expect(inputSchema.safeParse({ timeZone: "Asia/Tokyo" }).success).toBe(true);
});
