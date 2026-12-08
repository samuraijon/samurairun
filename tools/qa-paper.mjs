/**
 * Release gate for the published paper.
 *
 * The original D-007 pilot gate asserted `data/real/analysis-2025.json`,
 * `data/real/model-benchmark.json` and `data/real/panel-2025.json`. Those
 * artefacts belong to the retired pilot and no longer describe the page: the
 * census paper is built from `data/census/*`. Keeping the old assertions made
 * this command fail permanently, so it now delegates to the gate that owns the
 * current release instead of maintaining a second, drifting definition of the
 * paper.
 *
 * `qa-census` checks the census artefacts against each other, the release
 * rules, the paper's no-table rule, the rendered routes/figures and the public
 * copies the browser actually reads. This wrapper keeps the historical
 * `node tools/qa-paper.mjs` entry point working for release scripts.
 *
 * Usage: node tools/qa-paper.mjs
 */
import { spawnSync } from "node:child_process";

const result = spawnSync(process.execPath, ["tools/qa-census.mjs"], {
  stdio: "inherit",
});

if (result.error) {
  console.error(result.error.message);
  process.exit(1);
}
process.exit(result.status ?? 1);
