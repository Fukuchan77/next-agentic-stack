// @vitest-environment node

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = fileURLToPath(new URL("../..", import.meta.url));
const workflow = readFileSync(join(projectRoot, ".github/workflows/tests.yml"), "utf8");

// The ruleset requires one check named `CI status`. If it needs fewer jobs than the workflow
// defines, a failing job no longer blocks the merge; if it lacks `if: always()`, a failed
// dependency makes it "skipped" and the required check waits forever.
function jobIds(): string[] {
	const jobs = workflow.slice(workflow.indexOf("\njobs:\n"));
	return [...jobs.matchAll(/^ {2}([a-z0-9-]+):\s*$/gm)].map((m) => m[1] as string);
}

describe("tests.yml aggregate job", () => {
	const ids = jobIds();
	const start = workflow.indexOf("  ci-status:");
	const block = start === -1 ? "" : workflow.slice(start);

	test("scanned jobs and defines ci-status", () => {
		expect(ids.length).toBeGreaterThan(1);
		expect(block).not.toBe("");
	});

	test("is named `CI status` and runs even when a dependency fails", () => {
		expect(block).toContain("name: CI status");
		expect(block).toMatch(/if: always\(\)/);
	});

	test("needs every other job in the workflow", () => {
		const needs = /needs: \[([^\]]*)\]/.exec(block)?.[1] ?? "";
		const listed = needs.split(",").map((s) => s.trim());
		const others = ids.filter((id) => id !== "ci-status");
		expect(listed.sort()).toEqual(others.sort());
	});
});
