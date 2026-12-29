# Reviewed Security Decisions

Ledger of triaged advisories, written by `/dependency-security-refresh`.
A row only lets a later run skip re-investigation; it never suppresses an
advisory in a scanner. `FIXED` rows are written once a fix is verified;
`REJECTED`, `ACCEPTED_RISK`, and `DEFERRED` rows only after a user decision.

| ID (aliases) | Package / file | Affected range or location | Decision | Evidence | Decided (who, date) | Recheck when |
|--------------|----------------|----------------------------|----------|----------|---------------------|--------------|
| GHSA-ghv9-86vm-4v8m (CVE-2026-137199) | cross-spawn (via @ai-sdk/react > @ai-sdk/mcp) | >=7.0.0 <7.1.0; resolved 7.0.6 → 7.1.2 | FIXED | `pnpm why cross-spawn` shows a single copy at 7.1.2; `pnpm audit --audit-level=moderate` clean. Verdict NOT_AFFECTED before the fix: @ai-sdk/react imports @ai-sdk/mcp for types only (0 runtime references in its dist), no spawn call in src/scripts, Windows-only flaw | Claude (dependency-security-refresh), 2026-12-01 | cross-spawn below 7.1.0 reappears in pnpm-lock.yaml |
| semgrep:dependabot-missing-cooldown (CWE-829) | .github/dependabot.yml | lines 15, 65 (`cooldown.default-days: 1`) | ACCEPTED_RISK | 24h cooldown is intentionally aligned with `minimumReleaseAge: 1440` because this repository tracks daily canary/alpha prereleases. Verdict DEV_ONLY; calibrated priority LOW (MEDIUM → 0.4 → LOW) | User (dependency-security-refresh), 2026-12-29 | Repository stops tracking daily prerelease builds or raises `minimumReleaseAge` to 7 days |
| semgrep:pnpm-minimum-release-age (CWE-829) | pnpm-workspace.yaml | line 7 (`minimumReleaseAge: 1440`) | ACCEPTED_RISK | 24h minimum release age is intentionally configured so daily canary/alpha builds can be evaluated after 24h while still blocking newly published compromised packages. Verdict DEV_ONLY; calibrated priority LOW (MEDIUM → 0.4 → LOW) | User (dependency-security-refresh), 2026-12-29 | Repository stops tracking daily prerelease builds or adopts a 7-day release-age policy |
