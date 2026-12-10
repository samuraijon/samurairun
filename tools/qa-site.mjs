/**
 * Visitor-level audit of the production build.
 *
 * qa-routes checks that every anchor route renders and that the audited stance
 * is present. This goes further, the way a visitor with a devtools window would:
 *
 *   - fetches the document and every asset it references (script, stylesheet,
 *     font, image) and requires 200 with a sensible content type
 *   - loads the page in Chromium and fails on console errors, page exceptions,
 *     failed or error-status requests
 *   - checks every image actually decoded, and that webfonts finished loading
 *   - scrolls each section into view and requires a heading, real body text and
 *     the section's expected subject matter, not just a box with height
 *   - rejects placeholder language anywhere on the page
 *   - follows every internal link (hash targets and same-origin URLs)
 *
 * Evidence: qa/site.json. Exit 0 only when every check passes.
 *
 * Usage: node tools/qa-site.mjs [url]
 */
import chromium from "@sparticuz/chromium";
import puppeteer from "puppeteer-core";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { execFileSync } from "node:child_process";

const BASE = process.argv[2] ?? "http://127.0.0.1:4173/";
const origin = new URL(BASE).origin;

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

const failures = [];
const note = (ok, message) => {
  if (!ok) failures.push(message);
};

/* --- 1. document and the assets its HTML names ---------------------------- */

const doc = await fetch(BASE);
note(doc.status === 200, `document status ${doc.status}`);
note(
  (doc.headers.get("content-type") ?? "").includes("text/html"),
  `document content-type ${doc.headers.get("content-type")}`,
);
const html = await doc.text();

const referenced = new Set();
for (const m of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
  const ref = m[1];
  if (ref.startsWith("#") || ref.startsWith("data:")) continue;
  try {
    referenced.add(new URL(ref, BASE).href);
  } catch {
    failures.push(`unparseable reference ${ref}`);
  }
}

const assetResults = [];
for (const url of referenced) {
  const res = await fetch(url);
  const type = res.headers.get("content-type") ?? "";
  assetResults.push({ url, status: res.status, type });
  note(res.status === 200, `asset ${url} status ${res.status}`);
  if (/\.js$/.test(url)) note(/javascript/.test(type), `asset ${url} content-type ${type}`);
  if (/\.css$/.test(url)) note(/text\/css/.test(type), `asset ${url} content-type ${type}`);
  if (/\.woff2?$/.test(url)) note(/font|octet-stream/.test(type), `asset ${url} content-type ${type}`);
}

/* --- 2. the page as a browser sees it ------------------------------------- */

const browser = await puppeteer.launch({
  executablePath: await chromium.executablePath(),
  args: chromium.args,
  headless: true,
  env: process.env,
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });

const consoleErrors = [];
const failedRequests = [];
page.on("console", (m) => {
  if (m.type() === "error") consoleErrors.push(m.text());
});
page.on("pageerror", (e) => consoleErrors.push(String(e)));
page.on("requestfailed", (r) => failedRequests.push(`${r.url()} ${r.failure()?.errorText ?? ""}`));
page.on("response", (r) => {
  if (r.status() >= 400) failedRequests.push(`${r.url()} ${r.status()}`);
});

const response = await page.goto(BASE, { waitUntil: "networkidle2", timeout: 45_000 });
note(response?.status() === 200, `page status ${response?.status()}`);

/* reveal-on-scroll sections must be visible once scrolled through */
const ids = await page.evaluate(() => Array.from(document.querySelectorAll("[id]")).map((e) => e.id));
const SECTION_ORDER = [
  "archive",
  "saturdays",
  "variance",
  "weather",
  "together",
  "runners",
  "calendar",
  "selection",
  "activity",
  "power",
  "open",
  "reproduce",
];
const sectionIds = SECTION_ORDER.filter((id) => ids.includes(id));
note(
  sectionIds.length === SECTION_ORDER.length,
  `expected ${SECTION_ORDER.length} paper sections, found ${sectionIds.length}: ${sectionIds.join(", ")}`,
);

const EXPECTED = {
  archive: [/2,430|captured events/i, /event-week|Saturdays/i],
  saturdays: [/field size|weekly median/i, /finishers/i],
  variance: [/variance|between events/i, /event-weeks/i],
  weather: [/temperature|weather/i, /not estimable|joined/i],
  together: [/Spearman|rank correlation/i, /event-weeks/i],
  runners: [/repeat|name key/i, /events/i],
  calendar: [/daylight|month/i, /captured weeks/i],
  selection: [/capture rate|which events/i, /country|countries/i],
  activity: [/finisher-hours|kilometres/i, /public-health|economic/i],
  power: [/not estimable|model/i, /weather/i],
  open: [/tier|licen[cs]e/i, /postcode|re-identification/i],
  reproduce: [/rebuilt|code|artefacts/i, /k ≥ 10|gate/i],
};

const sectionReports = [];
for (const id of sectionIds) {
  await page.evaluate((sid) => {
    const el = document.getElementById(sid);
    if (el) el.scrollIntoView({ block: "start" });
  }, id);
  await new Promise((r) => setTimeout(r, 260));

  const info = await page.evaluate((sid) => {
    const el = document.getElementById(sid);
    if (!el) return null;
    const heading = el.querySelector("h1, h2, h3");
    const rect = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    return {
      height: Math.round(rect.height),
      textLength: (el.innerText || "").trim().length,
      heading: (heading?.innerText || "").trim(),
      headingVisible: heading ? heading.getBoundingClientRect().height > 0 : false,
      opacity: Number(style.opacity),
      display: style.display,
      visibility: style.visibility,
    };
  }, id);

  if (!info) {
    failures.push(`section #${id} missing from the DOM`);
    continue;
  }
  note(info.height >= 240, `section #${id} height ${info.height}`);
  note(info.textLength >= 300, `section #${id} text length ${info.textLength}`);
  note(!!info.heading, `section #${id} has no heading`);
  note(info.headingVisible, `section #${id} heading not visible`);
  note(info.opacity > 0.9, `section #${id} opacity ${info.opacity} after scroll`);
  note(info.display !== "none" && info.visibility !== "hidden", `section #${id} is hidden`);

  const text = await page.evaluate((sid) => document.getElementById(sid)?.innerText ?? "", id);
  for (const re of EXPECTED[id] ?? []) note(re.test(text), `section #${id} lacks ${re}`);
  sectionReports.push({ id, ...info });
}

/* --- 3. images, fonts, placeholder language ------------------------------- */

// Lazy images and the figures below the fold only decode once the page has
// been scrolled through. Walk the document, then ask each image to decode.
await page.evaluate(async () => {
  for (let y = 0; y < document.body.scrollHeight; y += 600) {
    window.scrollTo(0, y);
    await new Promise((resolve) => setTimeout(resolve, 120));
  }
  window.scrollTo(0, 0);
});
await new Promise((resolve) => setTimeout(resolve, 900));
await page.evaluate(async () => {
  const imgs = Array.from(document.images);
  for (const img of imgs) img.loading = "eager";
  await Promise.all(
    imgs.map((img) =>
      img.complete
        ? Promise.resolve()
        : new Promise((resolve) => {
            img.addEventListener("load", resolve, { once: true });
            img.addEventListener("error", resolve, { once: true });
            setTimeout(resolve, 8000);
          }),
    ),
  );
});
await page.evaluate(() =>
  Promise.all(
    Array.from(document.images).map((image) =>
      Promise.race([
        image.decode?.().catch(() => null) ?? Promise.resolve(null),
        new Promise((resolve) => setTimeout(resolve, 5000)),
      ]),
    ),
  ),
);

const media = await page.evaluate(() => {
  const images = Array.from(document.images).map((img) => ({
    src: img.currentSrc || img.src,
    complete: img.complete,
    width: img.naturalWidth,
    height: img.naturalHeight,
  }));
  const svgs = document.querySelectorAll("svg").length;
  const charts = Array.from(document.querySelectorAll("svg")).filter(
    (s) => s.querySelectorAll("path, rect, circle, line, text").length > 0,
  ).length;
  const fontsStatus = document.fonts?.status ?? "unavailable";
  const bodyText = document.body.innerText;
  return { images, svgs, charts, fontsStatus, bodyText };
});

for (const img of media.images) {
  note(img.complete && img.width > 0 && img.height > 0, `image failed to decode: ${img.src}`);
}
note(media.fontsStatus === "loaded", `webfonts status ${media.fontsStatus}`);
note(media.svgs >= 10, `only ${media.svgs} inline SVGs`);
note(media.charts >= 8, `only ${media.charts} SVGs with geometry`);

const placeholder = media.bodyText.match(/\b(lorem ipsum|coming soon|placeholder|TODO|TBD|FIXME)\b/i);
note(!placeholder, `placeholder language on page: "${placeholder?.[0]}"`);

/* --- 4. internal links ---------------------------------------------------- */

const links = await page.evaluate(() =>
  Array.from(document.querySelectorAll("a[href]")).map((a) => ({
    href: a.getAttribute("href"),
    text: (a.innerText || "").trim().slice(0, 60),
    resolved: a.href,
  })),
);

const brokenLinks = [];
for (const link of links) {
  if (!link.href) continue;
  if (link.href.startsWith("#")) {
    const target = link.href.slice(1);
    // Hash-based application routes (#/, #/data, #/methods, #/open, #/credits)
    // are not DOM ids; only same-page anchors are checked against the ids.
    if (target.startsWith("/")) {
      const route = `#${target}`;
      if (!["#/", "#/data", "#/explore", "#/methods", "#/open", "#/credits"].includes(route)) {
        brokenLinks.push(`${link.href} (unknown route)`);
      }
      continue;
    }
    if (target && !ids.includes(target)) brokenLinks.push(`${link.href} (no such id)`);
    continue;
  }
  const url = new URL(link.resolved, BASE);
  if (url.origin !== origin) continue;
  const res = await fetch(url.href);
  if (res.status !== 200) brokenLinks.push(`${link.href} -> ${res.status}`);
}
note(brokenLinks.length === 0, `broken links: ${brokenLinks.slice(0, 5).join(", ")}`);

/* --- 5. every application route renders ---------------------------------- */

const routeReports = [];
for (const route of ["#/data", "#/explore", "#/methods", "#/open", "#/credits"]) {
  await page.goto(`${BASE}${route}`, { waitUntil: "networkidle2", timeout: 45_000 });
  await new Promise((resolve) => setTimeout(resolve, 500));
  const info = await page.evaluate(() => ({
    heading: (document.querySelector("h1")?.innerText ?? "").trim(),
    textLength: (document.body.innerText ?? "").trim().length,
    tables: document.querySelectorAll("table").length,
    downloads: document.querySelectorAll(".census-downloads button").length,
  }));
  note(info.heading.length > 0, `route ${route} has no h1`);
  note(info.textLength >= 400, `route ${route} text length ${info.textLength}`);
  if (route === "#/data") {
    note(info.downloads >= 5, `route #/data has ${info.downloads} CSV downloads`);
    note(info.tables === 0, `route #/data renders no tables (${info.tables})`);
  }
  if (route === "#/explore") {
    const text = await page.evaluate(() => document.body.innerText);
    note(/Weekly median finish time/i.test(text), "route #/explore lacks the weekly chart");
    note(/By country/i.test(text), "route #/explore lacks the country view");
  }
  if (route === "#/open") {
    const text = await page.evaluate(() => document.body.innerText);
    note(/T0|T1|tier/i.test(text), "route #/open lacks the release tiers");
  }
  routeReports.push({ route, ...info });
}

note(consoleErrors.length === 0, `console errors: ${consoleErrors.slice(0, 3).join(" | ")}`);
note(failedRequests.length === 0, `failed requests: ${failedRequests.slice(0, 3).join(" | ")}`);

const report = {
  url: BASE,
  document: { status: doc.status, bytes: html.length },
  assets: assetResults,
  sections: sectionReports,
  media: {
    images: media.images.length,
    svgs: media.svgs,
    chartsWithGeometry: media.charts,
    fontsStatus: media.fontsStatus,
  },
  links: { total: links.length, broken: brokenLinks },
  routes: routeReports,
  consoleErrors,
  failedRequests,
  failures,
};

fs.mkdirSync("qa", { recursive: true });
fs.writeFileSync(path.join("qa", "site.json"), JSON.stringify(report, null, 1));

await browser.close();

console.log(
  JSON.stringify(
    {
      document: report.document,
      assets: assetResults.length,
      sections: sectionReports.length,
      routes: routeReports.map((route) => route.route),
      images: media.images.length,
      svgs: media.svgs,
      links: report.links,
      failures,
    },
    null,
    1,
  ),
);
process.exit(failures.length ? 1 : 0);
