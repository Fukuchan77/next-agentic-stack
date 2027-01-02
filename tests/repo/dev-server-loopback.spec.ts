// @vitest-environment node
import { readFile } from "node:fs/promises";

vi.mock("node:os", () => ({
	networkInterfaces: () => ({
		lo0: [{ address: "127.0.0.1", family: "IPv4", internal: true }],
		en0: [
			{ address: "fe80::1", family: "IPv6", internal: false },
			{ address: "192.0.2.10", family: "IPv4", internal: false },
		],
	}),
}));

// 開発サーバーは既定で LAN に公開しない。指定が消えても他の検査では気づけないため、ここで固定する
const read = (path: string) => readFile(new URL(`../../${path}`, import.meta.url), "utf8");

test("every default `next dev` entry point listens on loopback only", async () => {
	const commands = (
		await Promise.all(["mise.toml", "package.json", "playwright.config.ts"].map(read))
	)
		.join("\n")
		.split("\n")
		.filter((line) => /"(pnpm exec )?next dev\b/.test(line))
		// `dev:lan` は明示して使う例外
		.filter((line) => !line.includes("--hostname 0.0.0.0"));
	expect(commands).toHaveLength(3);
	for (const command of commands) {
		expect(command).toContain("--hostname 127.0.0.1");
	}
});

describe("allowedDevOrigins", () => {
	const load = async () => (await import("../../next.config")).default.allowedDevOrigins;

	beforeEach(() => {
		vi.resetModules();
	});
	afterEach(() => {
		vi.unstubAllEnvs();
	});

	test("adds no origin by default", async () => {
		vi.stubEnv("DEV_LAN", undefined);
		expect(await load()).toEqual([]);
	});

	test("allows only this machine's external IPv4 addresses for `dev:lan`", async () => {
		vi.stubEnv("DEV_LAN", "1");
		expect(await load()).toEqual(["192.0.2.10"]);
	});

	test("`dev:lan` turns the LAN origins on", async () => {
		const task = (await read("mise.toml")).split('[tasks."dev:lan"]')[1]?.split("\n[")[0];
		expect(task).toContain('env = { DEV_LAN = "1" }');
	});
});
