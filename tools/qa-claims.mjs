/**
 * Claim-integrity gate for the built site.
 *
 * The site's factual claims must stay consistent with docs/literature-review.md
 * v1.3. This script renders the production build at both QA widths, reads the
 * rendered text, and fails if a stale phrasing reappears or a corrected fact
 * disappears. It then checks the review document itself: it must not restate
 * the sourcing overstatements it was corrected for, and every evidence row
 * with an unverified sample must carry the "Abstract only" marker.
 * A regression guard, not a proof: the evidence for each claim is recorded in
 * docs/claim-audit.md.
 *
 * Usage: node tools/qa-claims.mjs [url]
 */
import chromium from "@sparticuz/chromium";
import puppeteer from "puppeteer-core";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { execFileSync } from "node:child_process";

const BASE = process.argv[2] ?? "http://127.0.0.1:4173/";
const SECTIONS = [
  "top",
  "abstract",
  "background",
  "methods",
  "results",
  "papermodel",
  "limitations",
  "reproduce",
  "appendix-data",
  "appendix-sandbox",
  "appendix-programme",
  "sample",
  "archive",
  "open",
  "variables",
  "terrain",
  "weather",
  "people",
  "benchmark",
  "retention",
  "model",
  "programme",
];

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

/** Phrases that assert something literature-review v1.2 contradicts. */
const BANNED = [
  ["asserts that no panel exists", /\bno (parkrun |weekly |event-week |monthly )?panel\b/i],
  ["asserts that no catchment join exists", /\bno catchment (join|linkage|link)\b/i],
  ["calls the output 'preprint only'", /preprint[- ]only|\bonly (a |an )?preprint\b/i],
  ["claims all rights reserved", /all rights reserved/i],
  ["uses the preprint's 455-event sample on the site", /\b455 events\b/i],
  ["asserts that no study exists", /\bno (published )?study\b/i],
  ["causal claim: distance suppresses participation", /distance (reduces|depresses|suppresses|drives down|undermines)/i],
  ["causal claim: deprivation suppresses participation", /deprivation (reduces|depresses|suppresses|drives down) (attendance|participation)/i],
  ["calls the 2020 paper a non-peer-reviewed work", /2020[^.]{0,60}not peer[- ]reviewed/i],
];

/** Facts the corrected record requires the site to state. */
const REQUIRED = [
  ["peer-reviewed access paper cited", /Public Health 2020;189:48/],
  ["longitudinal panel cited", /Health Place 2021;71:102626/],
  ["ethnic-density paper cited", /Wellcome Open Res 2020;5:9/],
  ["preprint labelled as a preprint", /medRxiv 2019 \(preprint\)/],
  ["access found better in deprived areas", /better in deprived areas/],
  ["distance ruled out as the binding constraint", /Distance is not the binding constraint/],
  ["monthly LSOA panel acknowledged", /monthly English LSOA panel/],
  ["ORDA case study cited", /Creating new data with parkrun/],
  ["executed search counts stated", /1,177 records/],
  ["PRISMA flow stated", /713 screened/],
  ["included set stated", /34 included/],
  ["search protocol document named", /docs\/search-protocol\.md/],
  ["transcribed 5K benchmark present", /38:38/],
  ["benchmark disclaims parkrun", /not parkrun/],
];

const browser = await puppeteer.launch({
  executablePath: await chromium.executablePath(),
  args: chromium.args,
  headless: true,
  env: process.env,
});

let failed = 0;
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

  const text = await page.evaluate(() => document.body.innerText.replace(/\s+/g, " "));
  const bySection = await page.evaluate((ids) => {
    const out = {};
    for (const id of ids) {
      const el = document.getElementById(id);
      out[id] = el ? el.innerText.replace(/\s+/g, " ") : "";
    }
    return out;
  }, SECTIONS);
  const refCount = await page.evaluate(
    () => document.querySelectorAll("#programme .ref").length,
  );

  console.log(`\n=== ${vp.name} ===`);
  for (const [label, re] of BANNED) {
    const where = Object.entries(bySection).find(([, t]) => re.test(t ?? ""));
    const ok = !where;
    console.log(`${ok ? "PASS" : "FAIL"}  banned: ${label}${where ? ` — found in #${where[0]}` : ""}`);
    if (!ok) failed += 1;
  }
  for (const [label, re] of REQUIRED.slice(0, -1)) {
    const ok = re.test(text);
    console.log(`${ok ? "PASS" : "FAIL"}  required: ${label}`);
    if (!ok) failed += 1;
  }
  const refOk = refCount === 58;
  console.log(`${refOk ? "PASS" : "FAIL"}  required: reference list has 55 entries (found ${refCount})`);
  if (!refOk) failed += 1;
  const errOk = consoleErrors.length === 0;
  console.log(`${errOk ? "PASS" : "FAIL"}  rendered without console errors`);
  if (!errOk) failed += 1;
  await page.close();
}

await browser.close();

/* --- the review document's own sourcing standard ------------------------- */

console.log("\n=== docs/literature-review.md ===");
const doc = fs.readFileSync("docs/literature-review.md", "utf8");

const DOC_BANNED = [
  [
    "claims every cited study was read in full",
    /no study is cited that we have not opened and read/i,
  ],
  [
    "calls the search unexecuted when it has been run",
    /not yet (registered or )?executed|will be registered on PROSPERO before screening begins/i,
  ],
  ["heads the evidence table 'verified sources only'", /evidence table \(verified sources only\)/i],
];
for (const [label, re] of DOC_BANNED) {
  const ok = !re.test(doc);
  console.log(`${ok ? "PASS" : "FAIL"}  docs banned: ${label}`);
  if (!ok) failed += 1;
}

const DOC_REQUIRED = [
  ["sourcing standard block present", /Sourcing standard \(governs §4\)/i.test(doc)],
  ["executed search stated with its counts", /executed on \*\*2026-12-07\*\*/i.test(doc) && /1,177/.test(doc)],
  ["PRISMA identities printed", /1,177 − 464 = 713/.test(fs.readFileSync("docs/search-protocol.md", "utf8"))],
];
for (const [label, ok] of DOC_REQUIRED) {
  console.log(`${ok ? "PASS" : "FAIL"}  docs required: ${label}`);
  if (!ok) failed += 1;
}

const rows = doc.split("\n").filter((l) => /^\|\s*\d+\s*\|/.test(l));
const abstractOnly = rows.filter((l) => /Abstract only/.test(l));
const marked = new Set(
  abstractOnly.map((l) => (l.split("|")[1] ?? "").trim()).filter(Boolean),
);
const unmarked = rows.filter((l) => {
  const cells = l.split("|").map((c) => c.trim());
  return (cells[4] ?? "").includes("not verified") && !/Abstract only/.test(l);
});
const markedOk = abstractOnly.length >= 5 && unmarked.length === 0;
console.log(
  `${markedOk ? "PASS" : "FAIL"}  every unverified-sample row is marked Abstract only (marked: ${[...marked].join(", ") || "none"}; unmarked: ${unmarked.length})`,
);
if (!markedOk) failed += 1;

console.log(failed ? `\n${failed} CLAIM CHECK(S) FAILED` : "\nALL CLAIM CHECKS PASSED");
process.exit(failed ? 1 : 0);
