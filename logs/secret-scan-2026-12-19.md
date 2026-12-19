# Secret scan log, 2026-12-19

Run of `qms/checks/secret_scan.py` (PRV-09, SEC-05) from the repository root.

## Run

- Command: `python3 qms/checks/secret_scan.py`
- Scope: every blob in the git index (tracked files and the staged version of
  added or changed files); unstaged edits and untracked files are not scanned.
  Binary files (NUL byte in the first 8 KiB, unless UTF-16 text with a byte
  order mark) are skipped; UTF-16 text is decoded and scanned.
- Result: **PASS** — 2,876 text files checked of 3,733 index paths (857 binary
  skipped); 1 environment value checked (`github_token`; matched nowhere; the
  value is not printed).
- No index path looked like key material.

## Patterns

GitHub tokens (`ghp_`, `gho_`, `ghu_`, `ghs_`, `ghr_`, `github_pat_`), AWS
access keys (`AKIA`, `ASIA`), Google API keys (`AIza`), Slack tokens (`xox*`),
private-key blocks, Anthropic keys (`sk-ant-`), OpenAI-style keys (`sk-`,
`sk-proj-`, `sk-svcacct-`, `sk-admin-`), and the exact value of
`github_token`, `GITHUB_TOKEN`, `GH_TOKEN` or `OPEN_METEO_API_KEY` when present
in the environment.

Key-material names: `.env` (except `.env.example`, `.env.sample`,
`.env.template`), `.salt`, `.netrc`, `.git-credentials`, `.pgpass`, `.npmrc`,
`.pypirc`, `id_rsa`, `id_dsa`, `id_ecdsa`, `id_ed25519`, `secrets.*`, `*.pem`,
`*.key`.

## Checked with test repositories

- Clean repository and a tracked `.env.example`: pass.
- Token written to a tracked file but not staged: pass (not in the commit).
- Same file staged: fail on the staged content.
- Fake `sk-proj-` key, a tracked `id_rsa` file name, and a UTF-16 file with a
  fake GitHub token: fail; matched values are not printed.

## Limits

- The scan covers git index content only. Unstaged edits, untracked files, git
  history, ignored local caches and chat logs are not scanned.
- The pre-commit hook `qms/hooks/pre-commit` runs the same scan when enabled
  with `git config core.hooksPath qms/hooks`; that setting is per clone and is
  not enabled in the cloud clone.
- Pattern matching cannot prove the absence of an unknown secret format.
