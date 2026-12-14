#!/usr/bin/env bash
# Keep the whole-frame Phase 1b sweep alive.
#
# The sweep stops when the sandbox reaps it or when the archive refuses it.  This
# loop starts it again only after it is gone, so there is never more than one
# crawler on the archive.  It stops when the run has finished: the report in
# data/results/coverage.json is written at the end, and its `generated` time is
# then later than the `started` time in data/results/sweep.json.
#
# Run it in the shared terminal:  bash pipeline/keep_crawl.sh
# Watch it:                        tail -f data/results/keep-crawl.log
set -u

cd "$(dirname "$0")/.." || exit 1
LOG=data/results/keep-crawl.log
SWEEP=data/results/sweep-full.log
mkdir -p data/results

say() {
    echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) $*" >> "$LOG"
    echo "$(date -u +%H:%M:%SZ) $*"
}

finished() {
    python3 - <<'PY'
import json
from pathlib import Path
sweep = json.loads(Path("data/results/sweep.json").read_text())
report = json.loads(Path("data/results/coverage.json").read_text())
started = sweep.get("started", "")
generated = report.get("generated", "")
print("yes" if generated and started and generated >= started else "no")
PY
}

count() { ls data/results/cache 2>/dev/null | wc -l; }

restarts=0
say "supervisor started; cache $(count) events"
while :; do
    waited=0
    while pgrep -f "[s]rc.results_coverage" >/dev/null; do
        sleep 15
        waited=$((waited + 15))
        if [ $((waited % 60)) -eq 0 ]; then
            echo "$(date -u +%H:%M:%SZ) sweep running; cache $(count) events"
        fi
    done
    if [ "$(finished)" = "yes" ]; then
        say "sweep finished; supervisor stops. Cache $(count) events."
        exit 0
    fi
    restarts=$((restarts + 1))
    if [ "$restarts" -gt 40 ]; then
        say "stopped after 40 restarts; check $SWEEP"
        exit 1
    fi
    say "sweep not running; restart $restarts. Cache $(count) events."
    # --resume: a restart reuses the events already walked (seconds, not minutes).
    # --timeout 30: one replay waits 30 s, so a dead capture cannot hold the run
    # for three minutes a page.  A timeout is recorded as a failed page, not as zero.
    env PYTHONPATH=pipeline python3 -m src.results_coverage --per-event 4 --resume --timeout 30 >> "$SWEEP" 2>&1
    say "sweep exited with code $?. Restart after 10 s."
    sleep 10
done
