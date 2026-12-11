/**
 * Route and content QA for the production build.
 *
 * The paper is one app with hash paths, so a route is the part after "#": "/",
 * "/appendix", "/credits".  This opens each route directly, confirms the app
 * renders real text, and checks that the page still carries the audited stance:
 * pages come from the Internet Archive, no Parkrun host is requested, and
 * published cells are aggregates at k >= 10.
 *
 * Footnote anchors ("#ref-12") belong to a route and are not routes; they are
 * skipped here.
 *
 * Usage: node tools/qa-routes.mjs [url]
 */
import chromium from "@sparticuz/chromium";
import puppeteer from "puppeteer-core";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { execFileSync } from "node:child_process";

const BASE = process.argv[2] ?? "http://127.0.0.1:4173/";

/* environment the vendored Chromium needs (same as tools/qa-render.mjs) */
const libDir = path.join(os.tmpdir(), "al2023", "lib");
if (!fs.existsSync(libDir)) {
  const tar = path.join(os.tmpdir(), "al2023.tar");
  fs.writeFileSync(
    tar,
    zlib.brotliDecompressSync(fs.readFileSync("node_modules/@sparticuz/chromium/bin/al2023.tar.br")),
  );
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
await page.setViewport({ width: 1280, height: 900 });
const consoleErrors = [];
const failedRequests = [];
page.on("console", (m) => {
  if (m.type() !== "error") return;
  const at = m.location();
  consoleErrors.push(at?.url ? `${m.text()} @ ${at.url}:${at.lineNumber ?? ""}` : m.text());
});
page.on("pageerror", (e) => consoleErrors.push(String(e)));
page.on("requestfailed", (r) => failedRequests.push(r.url()));

const response = await page.goto(BASE, { waitUntil: "networkidle2", timeout: 45_000 });
const status = response.status();

const routes = await page.evaluate(() =>
  Array.from(
    new Set(
      Array.from(document.querySelectorAll('a[href^="#"]'))
        .map((a) => a.getAttribute("href").slice(1))
        .filter((r) => r.startsWith("/")),
    ),
  ),
);

/* each route renders on a direct visit */
const routeResults = [];
for (const r of routes) {
  await page.goto(`${BASE}#${r}`, { waitUntil: "domcontentloaded" });
  await new Promise((resolve) => setTimeout(resolve, 300));
  const check = await page.evaluate(() => ({
    textLength: (document.body.innerText || "").trim().length,
    hasMain: Boolean(document.querySelector("main, article, .paper, #root > *")),
  }));
  routeResults.push({ route: `#${r}`, ...check });
}

/* the stance, read on the root route */
await page.goto(BASE, { waitUntil: "networkidle2", timeout: 45_000 });
const { text: rawText, nan } = await page.evaluate(() => {
  const bad = [];
  document.querySelectorAll("svg *").forEach((el) => {
    const hits = [...el.attributes].filter((a) => /NaN/.test(a.value));
    if (!hits.length) return;
    const svg = el.closest("svg");
    bad.push({
      tag: el.tagName,
      attrs: hits.map((a) => `${a.name}=${a.value.slice(0, 24)}`),
      label: svg?.getAttribute("aria-label") ?? null,
    });
  });
  return { text: document.body.innerText, nan: bad.slice(0, 8) };
});
const text = rawText.replace(/\s+/g, " ");

const content = {
  "archive source named": /Internet Archive/.test(text),
  "no live Parkrun host": /no request to a Parkrun host/i.test(text),
  "k >= 10 release gate": /k ≥ 10/.test(text),
  "revision date": /Last revised 10 December 2026/.test(text),
  "aggregates, not runners": /not a runner|no individual|per-runner prediction/i.test(text),
};

const failures = [];
if (status !== 200) failures.push(`document status ${status}`);
if (!routes.length) failures.push("no hash routes found");
for (const r of routeResults) {
  if (!r.hasMain || r.textLength < 1500) failures.push(`route ${r.route} did not render (${r.textLength} chars)`);
}
for (const [k, v] of Object.entries(content)) if (!v) failures.push(`content check failed: ${k}`);
if (consoleErrors.length) failures.push(`console errors: ${consoleErrors.slice(0, 3).join(" | ")}`);
if (failedRequests.length) failures.push(`failed requests: ${failedRequests.slice(0, 3).join(" | ")}`);

const report = { url: BASE, status, routes, routeResults, content, nan, consoleErrors, failedRequests, failures };
fs.mkdirSync("qa", { recursive: true });
fs.writeFileSync(path.join("qa", "routes.json"), JSON.stringify(report, null, 1));

await browser.close();

console.log(JSON.stringify({ status, routes, routeResults, content, nan, failures }, null, 1));
process.exit(failures.length ? 1 : 0);
