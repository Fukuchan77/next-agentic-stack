# Reviewed Security Decisions

Ledger of triaged advisories, written by `/dependency-security-refresh`.
A row only lets a later run skip re-investigation; it never suppresses an
advisory in a scanner. `FIXED` rows are written once a fix is verified;
`REJECTED`, `ACCEPTED_RISK`, and `DEFERRED` rows only after a user decision.

| ID (aliases) | Package / file | Affected range or location | Decision | Evidence | Decided (who, date) | Recheck when |
|--------------|----------------|----------------------------|----------|----------|---------------------|--------------|
| GHSA-ghv9-86vm-4v8m (CVE-2026-137199) | cross-spawn (via @ai-sdk/react > @ai-sdk/mcp) | >=7.0.0 <7.1.0; resolved 7.0.6 → 7.1.2 | FIXED | `pnpm why cross-spawn` shows a single copy at 7.1.2; `pnpm audit --audit-level=moderate` clean. Verdict NOT_AFFECTED before the fix: @ai-sdk/react imports @ai-sdk/mcp for types only (0 runtime references in its dist), no spawn call in src/scripts, Windows-only flaw | Claude (dependency-security-refresh), 2026-12-01 | cross-spawn below 7.1.0 reappears in pnpm-lock.yaml |
