import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Spec reference rule (constitution 1.2.0, R-B): code, config and docs never cite spec paths,
 * spec numbers, requirement IDs, design item IDs or task numbers. A spec is a work record; what a
 * reader needs is written in the docs themselves.
 *
 * Exempt: `specs/` and `.sdd/` (the records), and this guard.
 */

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

const SKIP_DIRECTORIES = new Set([
	".git",
	"node_modules",
	".next",
	"coverage",
	"playwright-report",
	"test-results",
	"specs",
	".sdd",
]);

const EXEMPT = [/^tests\/repo\/no-spec-references\.spec\.ts$/, /(?:^|\/)pnpm-lock\.yaml$/];

const REFERENCE =
	/specs\/(?:0\d\d|archive)|\bspec[ `]*0\d\d\b|\bReq(?:uirement)?s? \d+|\bR\d{1,2}\.\d{1,2}\b|\bDES-\d|\bREQ-\d|\b[Tt]asks? \d+\.\d+/;

function sourceFiles(directory = ROOT, prefix = ""): string[] {
	const files: string[] = [];
	for (const entry of readdirSync(directory, { withFileTypes: true })) {
		if (SKIP_DIRECTORIES.has(entry.name)) continue;
		const relative = `${prefix}${entry.name}`;
		if (entry.isDirectory())
			files.push(...sourceFiles(join(directory, entry.name), `${relative}/`));
		else if (entry.isFile()) files.push(relative);
	}
	return files;
}

describe("no spec references in shipped files", () => {
	const scanned = sourceFiles().filter((file) => !EXEMPT.some((re) => re.test(file)));

	test("scans a non-empty set of files", () => {
		expect(scanned.length).toBeGreaterThan(50);
	});

	test("no file cites a spec path, number, requirement ID, design item or task number", () => {
		const offenders: string[] = [];
		for (const file of scanned) {
			let text: string;
			try {
				text = readFileSync(resolve(ROOT, file), "utf8");
			} catch {
				continue;
			}
			if (text.includes("\0")) continue;
			text.split("\n").forEach((line, index) => {
				if (REFERENCE.test(line))
					offenders.push(`${file}:${index + 1}: ${line.trim().slice(0, 100)}`);
			});
		}
		expect(offenders).toEqual([]);
	});
});
