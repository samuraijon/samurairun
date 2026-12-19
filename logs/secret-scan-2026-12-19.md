# Secret scan log, 2026-12-19

Run of `qms/checks/secret_scan.py` (PRV-09, SEC-05) from the repository root.

## Run

- Command: `python3 qms/checks/secret_scan.py`
- Scope: every tracked file, plus the staged version of any added, copied,
  modified or renamed file; binary files (NUL byte in the first 8 KiB) skipped.
- Result: **PASS** — 2,873 text files checked of 3,730 tracked/staged paths
  (857 binary skipped); 1 environment value checked (`github_token`, matched
  nowhere, value not printed).
- No tracked or staged path looked like key material (`.env`, `.salt`, `*.pem`,
  `*.key`, `secrets.*`).

## Patterns

GitHub tokens (`ghp_`, `gho_`, `ghu_`, `ghs_`, `ghr_`, `github_pat_`), AWS
access keys (`AKIA`, `ASIA`), Google API keys (`AIza`), Slack tokens (`xox*`),
private-key blocks, Anthropic keys (`sk-ant-`), OpenAI-style keys (`sk-`), and
the exact value of `github_token`, `GITHUB_TOKEN`, `GH_TOKEN` or
`OPEN_METEO_API_KEY` when present in the environment.

## Checked with test repositories

- Clean repository: pass.
- A file with a fake GitHub-shaped token: fail; the token value is not printed.
- A tracked `.env` file: fail by name.
- A clean tracked file whose staged version holds a token: fail on the staged
  content.

## Limits

- The scan covers current tracked files and staged content only. It does not
  scan git history, ignored local caches, or chat logs.
- The pre-commit hook `qms/hooks/pre-commit` runs the same scan when enabled
  with `git config core.hooksPath qms/hooks`; that setting is per clone and is
  not enabled in the cloud clone.
- Pattern matching cannot prove the absence of an unknown secret format.
