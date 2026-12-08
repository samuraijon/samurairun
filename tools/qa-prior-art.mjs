/**
 * Verifies that the Schneider et al. 2019 prior-art entry renders in the built
 * site: the P5 gap-table row, the reference list entry, and the published
 * coefficients, all under the site's measured/published labelling.
 *
 * Usage: node tools/qa-prior-art.mjs [url]
 */
import chromium from "@sparticuz/chromium";
import puppeteer from "puppeteer-core";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { execFileSync } from "node:child_process";

const BASE = process.argv[2] ?? "http://127.0.0.1:4173/";
const OUT = path.resolve("qa");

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
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });

const consoleErrors = [];
const pageErrors = [];
const badRequests = [];
page.on("console", (m) => m.type() === "error" && consoleErrors.push(m.text()));
page.on("pageerror", (e) => pageErrors.push(String(e)));
page.on("requestfailed", (r) => badRequests.push(`${r.url()} :: ${r.failure()?.errorText}`));
page.on("response", (r) => r.status() >= 400 && badRequests.push(`HTTP ${r.status()} ${r.url()}`));

await page.goto(BASE, { waitUntil: "networkidle0", timeout: 60_000 });
await page.evaluate(() => document.fonts.ready);

const data = await page.evaluate(() => {
  const section = document.getElementById("programme");
  const text = section ? section.innerText.replace(/\s+/g, " ") : "";
  const rows = [...section.querySelectorAll(".table-wrap table tbody tr")].map((tr) =>
    tr.innerText.replace(/\s+/g, " ").trim(),
  );
  const refs = [...section.querySelectorAll(".ref")].map((r) =>
    r.innerText.replace(/\s+/g, " ").trim(),
  );
  return {
    text,
    p5: rows.find((r) => r.startsWith("Catchment demography")) ?? null,
    refCount: refs.length,
    schneiderRef: refs.find((r) => r.includes("Schneider")) ?? null,
    chip: section.querySelector(".panel__head .chip")?.textContent?.trim() ?? null,
  };
});

const checks = [
  ["P5 row present", Boolean(data.p5)],
  ["P5 row cites Schneider et al. 2019", /Schneider et al\. 2019/.test(data.p5 ?? "")],
  ["P5 row carries 0.921 per km", /0\.921 per km/.test(data.p5 ?? "")],
  ["P5 row carries 0.959 per IMD point", /0\.959 per IMD point/.test(data.p5 ?? "")],
  ["P5 row attributes the ratios to the preprint", /Preprint reports rate ratios/.test(data.p5 ?? "")],
  ["P5 row carries the peer-reviewed distance result", /4\.65 → 3\.43 km/.test(data.p5 ?? "")],
  ["P5 row notes access is better in deprived areas", /better in deprived areas/.test(data.p5 ?? "")],
  ["P5 row flags the cross-section", /Cross-sectional/.test(data.p5 ?? "")],
  ["Reference list has 58 entries", data.refCount === 58],
  ["Reference 22 is the medRxiv preprint", /medRxiv 2019 \(preprint\)/.test(data.schneiderRef ?? "")],
  ["Reference carries the preprint DOI", /10\.1101\/19004143/.test(data.schneiderRef ?? "")],
  ["Reference records the licence position", /no data or code from it is redistributed/i.test(data.schneiderRef ?? "")],
  ["Peer-reviewed Public Health paper cited", /Public Health 2020;189:48/.test(data.text)],
  ["Longitudinal Health & Place paper cited", /Health Place 2021;71:102626/.test(data.text)],
  ["ORDA case study cited", /Creating new data with parkrun/.test(data.text)],
  ["Section does not present the estimates as its own", !/our estimate|we estimate 0\.921/i.test(data.text)],
  ["No console errors", consoleErrors.length === 0],
  ["No uncaught exceptions", pageErrors.length === 0],
  ["No failed requests", badRequests.length === 0],
];

console.log("P5 row:", data.p5);
console.log("Ref count:", data.refCount);
console.log("Ref 22:", data.schneiderRef);
console.log("Table chip:", data.chip);
let failed = 0;
for (const [label, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) failed += 1;
}

fs.mkdirSync(OUT, { recursive: true });
const section = await page.$("#programme");
if (section) {
  // The fixed nav would otherwise paint across the middle of a tall element clip.
  await page.addStyleTag({ content: ".nav{visibility:hidden !important}" });
  await section.evaluate((n) => n.scrollIntoView({ block: "start" }));
  await new Promise((r) => setTimeout(r, 300));
  await section.screenshot({ path: path.join(OUT, "1440-programme-prior-art.png") });
  console.log("screenshot: qa/1440-programme-prior-art.png");
}

await browser.close();
console.log(failed ? `\n${failed} CHECK(S) FAILED` : "\nALL CHECKS PASSED");
process.exit(failed ? 1 : 0);
