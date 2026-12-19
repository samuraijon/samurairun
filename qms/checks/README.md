# qms/checks — automated checks for the v3 build

Seven checks, each mapped to requirement ids in `qms/requirements-v3.csv` or
`qms/requirements-v7.csv`. Run them before every phase audit and before every
release.

```bash
python3 qms/checks/licence_check.py
python3 qms/checks/privacy_scan.py
python3 qms/checks/secret_scan.py
python3 qms/checks/numbers.py
python3 qms/checks/traceability.py
python3 qms/checks/ims_check.py
node tools/qa-design.mjs
```

| Check | Requirements | What it does |
| --- | --- | --- |
| `licence_check.py` | SRC-01, SRC-06 | Every source row has a status, a licence and an attribution string |
| `privacy_scan.py` | PRV-01, PRV-05, PRV-08 | No identifier field name, no barcode-shaped token, no cell below 10 in released files |
| `secret_scan.py` | PRV-09, SEC-05 | No token, key or key-material file in git index content (tracked and staged files); scans token patterns and the value of token environment variables without printing it; run log kept by hand in `logs/secret-scan-YYYY-MM-DD.md` |
| `numbers.py` | TXT-01, TXT-02, TXT-07 | Every number in the text resolves to `results.json`; DOI list resolves |
| `traceability.py` | FIG-03, FIG-06, REP-08 | Every figure, table and download has a traceability row with n and level |
| `ims_check.py` | SEC-01, SEC-02, SEC-03, DQ-01 | IMS files present; 93 Annex A controls with status and reason; every asset owner and class; scorecard covers DS-01 to DS-08 with ratings 1-4 |
| `tools/qa-design.mjs` | WEB-08 to WEB-16 | Token lint, theme parity, spacing, type, alignment, contrast, figure lint and screenshots at 375, 768, 1280 and 1600 px. Scoped to the paper system (`styles/`, `src/paper/`, `figures/`) until the older pages are rebuilt (NCR-004) |

## Lifecycle rule

These checks run from the first day of the build, before their targets exist.
Each one therefore has three outcomes:

- **SKIP (exit 0)** — the artefact it guards is not built yet. It says which
  path it looked for, so a silent absence cannot be mistaken for a pass.
- **PASS (exit 0)** — the artefact exists and meets the rule.
- **FAIL (exit 1)** — the artefact exists and breaks the rule.

A skip is never recorded as evidence of conformity. The phase audit records
skips as "not yet applicable" and re-runs the check at the next gate.

## Pre-commit hook

`qms/hooks/pre-commit` runs `secret_scan.py` on every commit. Enable it once
per clone from the repository root:

```bash
git config core.hooksPath qms/hooks
```

The scan checks git index content (tracked and staged files). It does not scan
unstaged edits, untracked files, git history, ignored local caches or chat logs.
Run it by hand when the hook is not enabled.
