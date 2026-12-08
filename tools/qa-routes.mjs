/**
 * Route and content QA for the production build.
 *
 * The site is a single page with anchor routes, so a route is a hash target.
 * This crawls every internal link, confirms each target section exists and has
 * real height, and checks that the page still carries the audited stance: the
 * 2025 harvest is a cross-section, not a panel, and nothing is published.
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
  if (m.type() === "error") consoleErrors.push(m.text());
});
page.on("pageerror", (e) => consoleErrors.push(String(e)));
page.on("requestfailed", (r) => failedRequests.push(r.url()));

const response = await page.goto(BASE, { waitUntil: "networkidle2", timeout: 45_000 });
const status = response.status();

const pageInfo = await page.evaluate(() => {
  const anchors = Array.from(document.querySelectorAll('a[href^="#"]')).map((a) => a.getAttribute("href"));
  const ids = Array.from(document.querySelectorAll("[id]")).map((e) => e.id);
  const heightOf = (id) => {
    const el = document.getElementById(id);
    return el ? el.getBoundingClientRect().height : 0;
  };
  const targets = Array.from(new Set(anchors)).map((h) => h.slice(1)).filter(Boolean);
  return {
    anchors,
    ids,
    text: document.body.innerText,
    heights: Object.fromEntries(targets.map((t) => [t, heightOf(t)])),
  };
});

const routes = Array.from(new Set(pageInfo.anchors)).map((h) => h.slice(1)).filter(Boolean);

/* every internal link resolves to a real, non-empty section */
const missingTargets = routes.filter((r) => !pageInfo.ids.includes(r));
const emptySections = routes.filter((r) => pageInfo.ids.includes(r) && (pageInfo.heights[r] ?? 0) < 40);

/* each route renders when requested directly */
const routeResults = [];
for (const r of routes) {
  await page.goto(`${BASE}#${r}`, { waitUntil: "domcontentloaded" });
  await new Promise((res) => setTimeout(res, 120));
  const check = await page.evaluate((id) => {
    const el = document.getElementById(id);
    if (!el) return { found: false };
    const rect = el.getBoundingClientRect();
    return { found: true, height: Math.round(rect.height), textLength: (el.innerText || "").length };
  }, r);
  routeResults.push({ route: `#${r}`, ...check });
}

const text = pageInfo.text.replace(/\s+/g, " ");
const content = {
  "harvest count 14 events": /14 events/.test(text),
  "harvest weeks 24": /24 weeks/.test(text),
  "harvest rows 12,688": /12,688/.test(text),
  "cross-section not a panel": /cross-section, not a panel/.test(text),
  "nothing published": /nothing from it is published/.test(text),
  "stpeters loss disclosed": /has not been recovered/.test(text),
  "no published-panel claim": !/published panel|panel is published|published as a panel/i.test(text),
};

const failures = [];
if (status !== 200) failures.push(`document status ${status}`);
if (missingTargets.length) failures.push(`links without target: ${missingTargets.join(", ")}`);
if (emptySections.length) failures.push(`sections with no height: ${emptySections.join(", ")}`);
for (const r of routeResults) if (!r.found || r.height < 40 || r.textLength < 20) failures.push(`route ${r.route} did not render`);
for (const [k, v] of Object.entries(content)) if (!v) failures.push(`content check failed: ${k}`);
if (consoleErrors.length) failures.push(`console errors: ${consoleErrors.slice(0, 3).join(" | ")}`);
if (failedRequests.length) failures.push(`failed requests: ${failedRequests.slice(0, 3).join(" | ")}`);

const report = {
  url: BASE,
  status,
  routes,
  routeResults,
  missingTargets,
  emptySections,
  content,
  consoleErrors,
  failedRequests,
  failures,
};
fs.mkdirSync("qa", { recursive: true });
fs.writeFileSync(path.join("qa", "routes.json"), JSON.stringify(report, null, 1));

await browser.close();

console.log(JSON.stringify({ status, routes: routes.length, content, failures }, null, 1));
process.exit(failures.length ? 1 : 0);
