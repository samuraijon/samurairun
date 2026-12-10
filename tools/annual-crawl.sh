#!/usr/bin/env bash
# One yearly pass of the census. Run from the repository root.
# Usage: YEAR=2027 ./tools/annual-crawl.sh
set -euo pipefail

YEAR="${YEAR:-$(date -u +%Y)}"
echo "Census year: ${YEAR}"

PYTHONPATH=pipeline python3 -m src.census --stage cdx --year "${YEAR}" --workers 2 --interval 3
PYTHONPATH=pipeline python3 -m src.census --stage replay --year "${YEAR}"
PYTHONPATH=pipeline python3 -m src.weather
PYTHONPATH=pipeline python3 -m src.census_panel
PYTHONPATH=pipeline python3 -m src.census_analysis
PYTHONPATH=pipeline python3 -m src.audit_fields
PYTHONPATH=pipeline python3 -m src.predictive_model
node tools/sync-census.mjs

npx tsc --noEmit
npm run build
npm run qa:paper
npm run qa:census
npm run qa:fields
npm run qa:images

echo "Done. Commit the new data/census and public/census files with the year in the message."
