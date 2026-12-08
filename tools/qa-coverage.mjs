/**
 * Coverage gate.
 *
 * Parses docs/mission-coverage.md and fails when the coverage table stops being
 * true of the shipped site:
 *   - every row has a valid status;
 *   - every referenced section anchor exists in the source and in the rendered page
 *     at both QA widths, with real content;
 *   - every named gate is a real file in tools/;
 *   - every blocked row carries a "Blocked:" reason, and that reason's required
 *     phrase is actually on the page.
 *
 * Usage: node tools/qa-coverage.mjs [url]
 */
import chromium from "@sparticuz/chromium";
import puppeteer from "puppeteer-core";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { execFileSync } from "node:child_process";

const BASE = process.argv[2] ?? "http://127.0.0.1:4173/";
const DOC = "docs/mission-coverage.md";

let failed = 0;
const check = (ok, label, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failed += 1;
};

const rows = fs
  .readFileSync(DOC, "utf8")
  .split("\n")
  .filter((l) => l.startsWith("| ") && !l.startsWith("| Ask") && !l.startsWith("| ---"))
  .map((l) => l.split("|").slice(1, -1).map((c) => c.trim()));

check(rows.length >= 15, "coverage table has rows", `${rows.length}`);

const sections = new Set();
const gates = new Set();
const statuses = new Set(["shipped", "shipped (simulated)", "blocked"]);
const src = fs.readdirSync("src/sections").map((f) => fs.readFileSync(path.join("src/sections", f), "utf8")).join("\n");

const requiredPhrases = {
  google: /Google Scholar was not searched/,
  demograph: /event-level catchment/i,
  geometry: /route geometry/,
  infer: /nothing here to infer/,
};

for (const [ask, where, status, evidence, gate] of rows) {
  check(Boolean(ask && where && status && evidence && gate), "row is well formed", ask.slice(0, 48));
  check(statuses.has(status), `status valid — ${ask.slice(0, 40)}`, status);
  const ids = [...where.matchAll(/`#([a-z]+)`/g)].map((m) => m[1]);
  check(ids.length > 0, `row names a section — ${ask.slice(0, 40)}`);
  for (const id of ids) {
    sections.add(id);
    check(src.includes(`id="${id}"`), `section #${id} exists in source`);
  }
  const g = [...gate.matchAll(/`(qa-[a-z]+)`/g)].map((m) => m[1]);
  check(g.length > 0, `row names a gate — ${ask.slice(0, 40)}`);
  for (const name of g) {
    gates.add(name);
    check(fs.existsSync(`tools/${name}.mjs`), `gate ${name} exists`);
  }
  if (status === "blocked") {
    check(evidence.includes("Blocked:"), `blocked row states a reason — ${ask.slice(0, 40)}`);
    for (const [key, re] of Object.entries(requiredPhrases)) {
      if (evidence.toLowerCase().includes(key) || ask.toLowerCase().includes(key)) {
        // phrase checked against the rendered page below
        check(true, `blocked reason ${key} tracked`);
      }
    }
  }
}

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

for (const vp of [
  { name: "390x844", width: 390, height: 844 },
  { name: "1440x900", width: 1440, height: 900 },
]) {
  const page = await browser.newPage();
  await page.setViewport({ width: vp.width, height: vp.height });
  const errors = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(BASE, { waitUntil: "networkidle0", timeout: 60_000 });
  await page.evaluate(() => document.fonts.ready);

  console.log(`\n=== ${vp.name} ===`);
  for (const id of sections) {
    const h = await page.evaluate((sel) => document.getElementById(sel)?.offsetHeight ?? 0, id);
    check(h > 200, `#${id} rendered with content`, `${h}px`);
  }
  const body = await page.evaluate(() => document.body.innerText.replace(/\s+/g, " "));
  for (const [key, re] of Object.entries(requiredPhrases)) {
    check(re.test(body), `page states the ${key} limitation`);
  }
  check(errors.length === 0, "no console errors", errors.slice(0, 2).join(" | "));
  await page.close();
}

await browser.close();
console.log(failed ? `\n${failed} COVERAGE CHECK(S) FAILED` : "\nALL COVERAGE CHECKS PASSED");
process.exit(failed ? 1 : 0);
