/**
 * Provenance gate for the external 5K benchmark.
 *
 * Two independent checks, so a wrong number cannot pass by agreeing with itself:
 *
 *  1. Data: the JSON artifact is compared against a verbatim transcript of the
 *     source page's printed cells, typed in this file from the retrieved page
 *     (not imported from the artifact), and every stored `seconds` is recomputed
 *     from its `printed` string. Provenance fields must be present and exact.
 *  2. Render: the built site is opened at both QA widths and every printed value
 *     must appear inside #benchmark, with the source URL, retrieval date, printed
 *     table titles and the not-parkrun caveat visible, and no console errors.
 *
 * Usage: node tools/qa-benchmark.mjs [url]
 */
import chromium from "@sparticuz/chromium";
import puppeteer from "puppeteer-core";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { execFileSync } from "node:child_process";

const BASE = process.argv[2] ?? "http://127.0.0.1:4173/";
const ARTIFACT = "data/benchmarks/runrepeat-us-5k-age-sex-2018.json";
const PARKRUN_ARTIFACT = "data/benchmarks/pedlar-2021-uk-parkrun-medians.json";

/* ---- verbatim transcript, typed from the retrieved page (2026-12-07) ---- */
const TRANSCRIPT = {
  female: { "<20": "38:38", "20-29": "38:44", "30-39": "40:13", "40-49": "41:40", "50-59": "43:57", ">60": "48:41" },
  male: { "<20": "31:28", "20-29": "33:19", "30-39": "34:36", "40-49": "35:24", "50-59": "36:34", ">60": "40:42" },
};
const EXPECTED_SOURCE = {
  url: "https://runrepeat.com/the-us-5k-stats-page",
  retrieved: "2026-12-07",
  pageTitle: "133 stats on 5K running races in the US",
  printedTables: ["female finish times by age group 5k us", "male finish times 5K US"],
  figureColumn: "2018",
};

let failed = 0;
const check = (ok, label, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failed += 1;
};

/* ---- second transcript, typed from Pedlar et al. 2021, Table 1 (read 2026-12-07) ---- */
const PARKRUN_TRANSCRIPT = {
  overall: { printed: "27:47", iqr: ["24:08", "32:05"] },
  male: { printed: "25:20", iqr: ["22:34", "28:46"] },
  female: { printed: "31:00", iqr: ["27:45", "35:00"] },
};
const PARKRUN_EXPECTED = {
  doi: "10.1136/bjsports-2021-104256",
  tableTitle:
    "Table 1: Descriptive information on UK 5km parkrun data (702 locations) and as stratified by participant sex during the 6-year time period (2014 - 2019).",
  rowLabel: "Finish time in mm:ss median (interquartile range)",
  participations: 29476294,
  participants: 2090129,
  locations: 702,
  retrieved: "2026-12-07",
};

/* ---------------------------- 1. the artifact ---------------------------- */

const raw = JSON.parse(fs.readFileSync(ARTIFACT, "utf8"));
console.log("=== data/benchmarks/runrepeat-us-5k-age-sex-2018.json ===");

for (const k of ["url", "retrieved", "pageTitle", "figureColumn"]) {
  check(raw.source?.[k] === EXPECTED_SOURCE[k], `provenance.${k} matches the retrieved page`, String(raw.source?.[k]));
}
check(
  JSON.stringify(raw.source?.printedTables) === JSON.stringify(EXPECTED_SOURCE.printedTables),
  "printed table titles recorded verbatim",
  JSON.stringify(raw.source?.printedTables),
);
check(
  typeof raw.source?.licence === "string" && raw.source.licence.includes("link to the original source"),
  "source licence statement recorded",
);
check(raw.source?.retrieved === "2026-12-07", "retrieval date is the day the page was fetched");

for (const sex of ["female", "male"]) {
  const cells = raw.series?.[sex] ?? [];
  check(cells.length === 6, `${sex}: six bands present`, String(cells.length));
  for (const cell of cells) {
    const expected = TRANSCRIPT[sex][cell.band];
    check(cell.printed === expected, `${sex} ${cell.band}: printed value matches the transcript`, cell.printed);
    const [m, s] = String(cell.printed).split(":").map(Number);
    check(cell.seconds === m * 60 + s, `${sex} ${cell.band}: seconds recomputed from the printed cell`, String(cell.seconds));
  }
}

/* ---- parkrun medians ---- */
console.log(`\n=== ${PARKRUN_ARTIFACT} ===`);
const pr = JSON.parse(fs.readFileSync(PARKRUN_ARTIFACT, "utf8"));
check(pr.source?.doi === PARKRUN_EXPECTED.doi, "parkrun: DOI matches the published article", pr.source?.doi);
check(pr.source?.tableTitle === PARKRUN_EXPECTED.tableTitle, "parkrun: Table 1 title recorded verbatim");
check(pr.source?.rowLabel === PARKRUN_EXPECTED.rowLabel, "parkrun: source row label recorded verbatim");
check(pr.source?.retrieved === PARKRUN_EXPECTED.retrieved, "parkrun: retrieval date recorded");
for (const k of ["participations", "participants", "locations"]) {
  check(pr.population?.[k] === PARKRUN_EXPECTED[k], `parkrun: ${k} matches the printed table`, String(pr.population?.[k]));
}
for (const [key, want] of Object.entries(PARKRUN_TRANSCRIPT)) {
  const cell = pr.series?.[key];
  check(cell?.printed === want.printed, `parkrun ${key}: median matches the transcript`, cell?.printed);
  check(
    JSON.stringify(cell?.iqrPrinted) === JSON.stringify(want.iqr),
    `parkrun ${key}: interquartile range matches the transcript`,
    JSON.stringify(cell?.iqrPrinted),
  );
  const toS = (t) => {
    const [m, sec] = String(t).split(":").map(Number);
    return m * 60 + sec;
  };
  check(cell?.seconds === toS(want.printed), `parkrun ${key}: median seconds recomputed`, String(cell?.seconds));
  check(
    JSON.stringify(cell?.iqrSeconds) === JSON.stringify(want.iqr.map(toS)),
    `parkrun ${key}: IQR seconds recomputed`,
  );
}
check(/median/i.test(pr.measure ?? ""), "parkrun: measure recorded as a median");

/* ------------------------------ 2. the site ------------------------------ */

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

const browser = await puppeteer.launch({
  executablePath: await chromium.executablePath(),
  args: chromium.args,
  headless: true,
  env: process.env,
});

const allPrinted = [
  ...Object.values(TRANSCRIPT.female),
  ...Object.values(TRANSCRIPT.male),
];

for (const vp of [
  { name: "390x844", width: 390, height: 844 },
  { name: "1440x900", width: 1440, height: 900 },
]) {
  const page = await browser.newPage();
  await page.setViewport({ width: vp.width, height: vp.height, deviceScaleFactor: 1 });
  const consoleErrors = [];
  page.on("console", (m) => m.type() === "error" && consoleErrors.push(m.text()));
  page.on("pageerror", (e) => consoleErrors.push(String(e)));
  await page.goto(BASE, { waitUntil: "networkidle0", timeout: 60_000 });
  await page.evaluate(() => document.fonts.ready);

  console.log(`\n=== ${vp.name} ===`);
  const el = await page.$("#benchmark");
  check(Boolean(el), "benchmark section exists");

  const text = await page.evaluate(() => {
    const s = document.getElementById("benchmark");
    return s ? s.innerText.replace(/\s+/g, " ") : "";
  });
  const svgs = await page.evaluate(() => document.querySelectorAll("#benchmark svg").length);

  check(svgs >= 1, "benchmark renders an SVG chart", `${svgs} svg`);
  for (const t of allPrinted) check(text.includes(t), `renders printed value ${t}`);

  check(/not parkrun/i.test(text), "states that the US benchmark is not parkrun");

  for (const [key, want] of Object.entries(PARKRUN_TRANSCRIPT)) {
    check(text.includes(want.printed), `renders parkrun ${key} median ${want.printed}`);
    for (const b of want.iqr) check(text.includes(b), `renders parkrun ${key} IQR bound ${b}`);
  }
  check(text.includes("29,476,294"), "renders parkrun participation count 29,476,294");
  check(text.includes("702"), "renders parkrun event count 702");
  check(text.includes(PARKRUN_EXPECTED.doi), "renders the paper DOI");
  check(/median/i.test(text), "labels the parkrun figures as medians");
  check(text.includes(EXPECTED_SOURCE.url.replace("https://", "")), "source URL printed on the page");
  check(text.includes("7 December 2026"), "retrieval date printed on the page");
  check(text.includes(EXPECTED_SOURCE.printedTables[0]), "printed table title 1 on the page");
  check(text.includes(EXPECTED_SOURCE.printedTables[1]), "printed table title 2 on the page");
  check(/link to the original source/i.test(text), "licence statement on the page");
  check(/Parkrun 5K data was not included/.test(text), "source's parkrun-exclusion sentence on the page");

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check(overflow <= 1, "no horizontal overflow", `${overflow}px`);
  check(consoleErrors.length === 0, "no console errors", consoleErrors.slice(0, 2).join(" | "));

  await page.close();
}

await browser.close();
console.log(failed ? `\n${failed} BENCHMARK CHECK(S) FAILED` : "\nALL BENCHMARK CHECKS PASSED");
process.exit(failed ? 1 : 0);
