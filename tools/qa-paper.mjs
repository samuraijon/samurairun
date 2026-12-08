/**
 * Release gate for the paper (D-007).
 *
 * Two jobs:
 *  1. The published artefacts must agree with each other and with the panel:
 *     event-weeks and rows must add up, the model verdict must follow its own
 *     pre-registered criterion, and the k >= 10 rule must be declared.
 *  2. The rendered page must show the numbers those artefacts contain, every
 *     figure must state n and a source, and Results must contain no simulated
 *     figure and no causal weather/course claim.
 *
 * Usage: node tools/qa-paper.mjs [url]
 */
import chromium from "@sparticuz/chromium";
import puppeteer from "puppeteer-core";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { execFileSync } from "node:child_process";

const BASE = process.argv[2] ?? "http://127.0.0.1:4173/";
const read = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
const analysis = read("data/real/analysis-2025.json");
const bench = read("data/real/model-benchmark.json");
const panel = read("data/real/panel-2025.json");

let failed = 0;
const check = (ok, label, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failed += 1;
};

/* --- 1. artefacts --------------------------------------------------------- */

const weeksSum = analysis.coverage.events.reduce((a, e) => a + e.weeks, 0);
const rowsSum = analysis.coverage.events.reduce((a, e) => a + e.rows, 0);
check(weeksSum === analysis.coverage.event_weeks, "event-weeks sum to the headline", `${weeksSum}`);
check(rowsSum === analysis.coverage.rows, "rows sum to the headline", `${rowsSum}`);
check(
  panel.coverage.eventWeeks === analysis.coverage.event_weeks &&
    panel.coverage.rows === analysis.coverage.rows,
  "analysis and published panel agree on weeks and rows",
);
check(analysis.release_rules.minCell === 10, "k >= 10 declared in the artefact");
check(analysis.coverage.events.every((e) => e.weeks >= 1), "no event is published with zero weeks");
check(
  analysis.coverage.events.every((e) => e.dates.every((d) => d.startsWith("2025-"))),
  "all captured dates fall inside the 2025 window",
);
check(
  bench.rows === analysis.coverage.rows,
  "benchmark and analysis use the same row count",
  `${bench.rows} vs ${analysis.coverage.rows}`,
);
const improvement = bench.task_a.mlp_vs_linear_pct;
const claimed = bench.task_a.mlp_improvement_claimed;
check(
  Boolean(improvement >= bench.task_a.criterion_pct) === Boolean(claimed),
  "model verdict follows its own pre-registered criterion",
  `${improvement}% vs ${bench.task_a.criterion_pct}%`,
);
check(analysis.repeat.primary !== null, "primary estimand is present");
check(
  analysis.repeat.primary === null || analysis.repeat.primary.p_permutation <= 0.05,
  "primary permutation p is at or below 0.05",
);
check(analysis.weather.estimable === false, "weather is reported as not estimable");
check(analysis.weather.overlap_weeks < 10, "weather overlap is below the k floor and stated");

/* --- 2. rendered page ---------------------------------------------------- */

const libDir = path.join(os.tmpdir(), "al2023", "lib");
if (!fs.existsSync(libDir)) {
  const tar = path.join(os.tmpdir(), "al2023.tar");
  fs.writeFileSync(tar, zlib.brotliDecompressSync(fs.readFileSync("node_modules/@sparticuz/chromium/bin/al2023.tar.br")));
  fs.mkdirSync(path.join(os.tmpdir(), "al2023"), { recursive: true });
  execFileSync("tar", ["-xf", tar, "-C", path.join(os.tmpdir(), "al2023")]);
}
process.env.LD_LIBRARY_PATH = [libDir, process.env.LD_LIBRARY_PATH].filter(Boolean).join(":");
process.env.FONTCONFIG_PATH ??= path.join(os.tmpdir(), "fonts");
process.env.HOME ??= os.tmpdir();

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
const num = (n) => n.toLocaleString("en-GB");
const median = clock(analysis.distributions.pooled.median);
const rows = num(analysis.coverage.rows);
const share = `${(analysis.coverage.share_of_possible * 100).toFixed(1)}%`;
const mde = analysis.weather.mde_per_10c_secs?.toFixed(1);
const mlp = bench.task_a.aggregate.mlp.pinball.toFixed(1);
const gap = Math.abs(bench.task_a.mlp_vs_linear_pct).toFixed(1);

const browser = await puppeteer.launch({
  executablePath: await chromium.executablePath(),
  args: chromium.args,
  headless: true,
  env: process.env,
});

for (const vp of [
  { name: "390x844", width: 390, height: 844 },
  { name: "1440x900", width: 1440, height: 900 },
]) {
  const page = await browser.newPage();
  await page.setViewport({ width: vp.width, height: vp.height, deviceScaleFactor: 1 });
  const errors = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(BASE, { waitUntil: "networkidle0", timeout: 60_000 });
  await page.evaluate(() => document.fonts.ready);

  const text = await page.evaluate(() => document.body.innerText.replace(/\s+/g, " "));
  const byId = await page.evaluate(() => {
    const out = {};
    for (const id of ["abstract", "methods", "results", "papermodel", "limitations", "reproduce"]) {
      out[id] = document.getElementById(id)?.innerText.replace(/\s+/g, " ") ?? "";
    }
    return out;
  });

  console.log(`\n=== ${vp.name} ===`);
  check(text.includes(rows), "headline row count rendered", rows);
  check(
    new RegExp(`${analysis.coverage.event_weeks}\\s+(usable\\s+)?event-weeks`).test(byId.abstract),
    "abstract states event-weeks",
  );
  check(byId.abstract.includes(share), "abstract states the coverage share", share);
  check(byId.results.includes(median), "results state the pooled median", median);
  check(byId.methods.includes("k ≥ 10") || byId.methods.includes("at least 10"), "methods state the cell floor");
  check(byId.papermodel.includes(mlp), "model section states the MLP pinball loss", mlp);
  check(byId.papermodel.includes(`${gap}% worse`), "model section reports the negative result", `${gap}%`);
  check(byId.limitations.includes(mde ?? "\u0000"), "limitations state the minimum detectable effect", mde);

  const figures = await page.evaluate(() =>
    Array.from(document.querySelectorAll(".paper-figure")).map((fig) => ({
      number: fig.querySelector(".paper-figure__number")?.textContent?.trim() ?? "",
      source: fig.querySelector(".paper-figure__source")?.textContent?.trim() ?? "",
      inResults: !!fig.closest("#results"),
    })),
  );
  check(figures.length >= 8, "at least eight figures are rendered", `${figures.length}`);
  check(
    figures.every((f) => /^Figure \d+\.$/.test(f.number)),
    "every figure has a numbered caption",
  );
  check(
    figures.every((f) => /n\s*=/.test(f.source)),
    "every figure caption states n",
  );
  check(
    figures.filter((f) => f.inResults).length >= 5,
    "Results carries its five figures (Figure 1 sits in Methods)",
  );

  const simulatedInResults = await page.evaluate(
    () =>
      document.querySelectorAll("#results .chip--simulated, #papermodel .chip--simulated").length,
  );
  check(simulatedInResults === 0, "no simulated figure appears in Results or the model section");

  const causal = [
    /weather (reduces|increases|slows|improves)/i,
    /course (reduces|increases|slows|improves)/i,
    /temperature (reduces|increases|slows|improves)/i,
    /\bcaused by\b/i,
    /\bproves\b/i,
  ];
  for (const re of causal) {
    const hit = re.test(byId.results) || re.test(byId.papermodel);
    check(!hit, `no causal claim matching ${re}`);
  }

  check(errors.length === 0, "rendered without console errors", errors.slice(0, 2).join(" | "));
  await page.close();
}

await browser.close();
console.log(failed ? `\n${failed} PAPER CHECK(S) FAILED` : "\nALL PAPER CHECKS PASSED");
process.exit(failed ? 1 : 0);
