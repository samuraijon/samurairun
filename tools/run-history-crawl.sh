#!/bin/bash
# Run the multi-year archive pass to the end, in four-minute chunks, and then
# replay every listed capture.  Each chunk writes one line to the log so the
# progress can be read without the terminal.
set -u
cd "$(dirname "$0")/.." || exit 1
export PYTHONPATH=pipeline
LOG=data/census/history-run.log

echo "$(date -Is) start" >> "$LOG"

for i in $(seq 1 90); do
  out=$(python3 -m src.census --stage cdx --history --year-from 2004 --year-to 2026 --minutes 4 2>&1 | tail -1)
  echo "$(date -Is) cdx $i: $out" >> "$LOG"
  case "$out" in
    *"0 events remaining"*) break ;;
  esac
done

for i in $(seq 1 240); do
  out=$(python3 -m src.census --stage replay --minutes 4 --max-per-event 4 2>&1 | tail -1)
  echo "$(date -Is) replay $i: $out" >> "$LOG"
  case "$out" in
    *"0 events / 0 pages remaining"*) break ;;
  esac
done

echo "$(date -Is) done" >> "$LOG"
