# Python environment

Decision record for the Python that runs `pipeline/`. Written 12 December 2026,
when `history.parquet` first needed `pyarrow`.

## The need

`pipeline/requirements.txt` asks for `pyarrow>=14`. It was not installed, and the
system Python refused `pip` under PEP 668 ("externally managed environment").
`pandas` 3.1.2 was already installed, and the crawlers use only the standard
library, so they do not care which Python runs the rest.

## The three options

| | A: system install | B: venv, system packages visible | C: fresh venv, full requirements |
|---|---|---|---|
| Command | `pip install --break-system-packages pyarrow` | `python3 -m venv --system-site-packages .venv` then `.venv/bin/pip install pyarrow` | `python3 -m venv .venv` then `.venv/bin/pip install -r pipeline/requirements.txt` |
| Changes the OS Python | yes | no | no |
| Reuses the installed stack | yes | yes (pandas 3.1.2, numpy, scipy) | no, downloads it again |
| Time and disk | about 15 s | about 20 s, 45 MB | several minutes, several hundred MB |
| Risk | pip may touch system packages; breaks the manager's rule | none outside the project folder | none, but a second copy of every library |
| Commands change | no | yes: `.venv/bin/python` | yes: `.venv/bin/python` |
| Reproducible for a reader | no record of how it was installed | yes, three lines | yes, one line |

## Decision

**Option B.** It adds the one missing library without touching the OS Python,
reuses the pinned stack that is already there, and leaves a short record here.
It costs a change of interpreter in three documented places, which is cheaper
than a full reinstall and safer than overriding the package manager.

Option A was rejected because it edits the system Python and the manager's rule
says not to change system settings without a need. Option C was rejected on time
and disk, and because the versions it would fetch are the same ones already on
the machine.

## How to run the steps that need the stack

```bash
python3 -m venv --system-site-packages .venv       # once
.venv/bin/pip install -r pipeline/requirements.txt # once; keeps versions as pinned
PYTHONPATH=pipeline .venv/bin/python -m src.history_table
```

The crawlers keep running on the system `python3`, because they need only the
standard library. `.venv/` is git-ignored and can be rebuilt from the two
commands above.
