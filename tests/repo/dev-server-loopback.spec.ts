// @vitest-environment node
import { readFile } from "node:fs/promises";

// 開発サーバーは既定で LAN に公開しない。指定が消えても他の検査では気づけないため、ここで固定する
const read = (path: string) => readFile(new URL(`../../${path}`, import.meta.url), "utf8");

test("every default `next dev` entry point listens on loopback only", async () => {
	const commands = (await Promise.all(["mise.toml", "package.json"].map(read)))
		.join("\n")
		.split("\n")
		.filter((line) => /"(pnpm exec )?next dev\b/.test(line))
		// `dev:lan` は明示して使う例外
		.filter((line) => !line.includes("--hostname 0.0.0.0"));
	expect(commands).toHaveLength(2);
	for (const command of commands) {
		expect(command).toContain("--hostname 127.0.0.1");
	}
});
