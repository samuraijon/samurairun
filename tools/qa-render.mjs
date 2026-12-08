/**
 * Headless render QA for the production build.
 *
 * Chromium comes from @sparticuz/chromium, which vendors the shared libraries
 * this sandbox lacks (no root, no apt). Fonts come from the same package; the
 * only family available is Open Sans, which the CSS stack falls back to.
 *
 * Checks, at 390 and 1440 CSS px:
 *   - layout viewport width is exactly the requested width (catches mobile
 *     auto-fit widening caused by overflowing content)
 *   - no console errors, page exceptions, failed or 4xx/5xx requests
 *   - every section keeps a real height, every SVG and chart has geometry
 *   - no clipped text, no element painting past the viewport, no low-contrast copy
 *   - anchor navigation does not park a section heading under the fixed nav
 *
 * Evidence: one screenshot per section (split if taller than 7000px) at each
 * width, with the fixed nav hidden so it cannot paint across the middle of a
 * tall element capture. The hero keeps the nav.
 *
 * Usage: node tools/qa-render.mjs [url]
 */
import chromium from "@sparticuz/chromium";
import puppeteer from "puppeteer-core";
import pngjs from "pngjs";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { execFileSync } from "node:child_process";

const { PNG } = pngjs;
const BASE = process.argv[2] ?? "http://127.0.0.1:4173/";
const OUT = path.resolve("qa");
const SECTIONS = [
  "top",
  "sample",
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
const VIEWPORTS = [
  { name: "390", width: 390, height: 844 },
  { name: "1440", width: 1440, height: 900 },
];

/* --- environment the vendored Chromium needs ------------------------------ */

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

// Remove only this tool's screenshots: qa-routes and qa-site write their JSON
// evidence into the same folder, and that evidence must survive a render run.
fs.mkdirSync(OUT, { recursive: true });
for (const entry of fs.readdirSync(OUT)) {
  if (entry.endsWith(".png")) fs.rmSync(path.join(OUT, entry));
}

const browser = await puppeteer.launch({
  executablePath: await chromium.executablePath(),
  args: chromium.args,
  headless: true,
  env: process.env,
});
const results = { url: BASE, engine: `chromium ${await browser.version()}`, viewports: {} };
let failing = 0;

for (const vp of VIEWPORTS) {
  const page = await browser.newPage();
  await page.setViewport({
    width: vp.width,
    height: vp.height,
    deviceScaleFactor: 1,
    isMobile: vp.width < 600,
    hasTouch: vp.width < 600,
  });

  const consoleErrors = [];
  const consoleWarnings = [];
  const pageErrors = [];
  const badRequests = [];

  page.on("console", (m) => {
    const type = m.type();
    if (type === "error") consoleErrors.push(m.text());
    else if (type === "warning") consoleWarnings.push(m.text());
  });
  page.on("pageerror", (e) => pageErrors.push(String(e)));
  page.on("requestfailed", (r) =>
    badRequests.push(`FAILED ${r.url()} :: ${r.failure()?.errorText ?? "unknown"}`),
  );
  page.on("response", (r) => {
    if (r.status() >= 400) badRequests.push(`HTTP ${r.status()} ${r.url()}`);
  });

  await page.goto(BASE, { waitUntil: "networkidle0", timeout: 60_000 });
  await page.evaluate(() => document.fonts.ready);

  // Anchor navigation: does the fixed nav cover the section top?
  let anchorGap = null;
  if (vp.width > 860) {
    await page.evaluate(() => {
      const link = [...document.querySelectorAll(".nav__links a")].find((a) =>
        (a.getAttribute("href") ?? "").includes("terrain"),
      );
      link?.click();
    });
    await new Promise((r) => setTimeout(r, 1200));
    anchorGap = await page.evaluate(() => {
      const rect = document.querySelector("#terrain")?.getBoundingClientRect();
      const nav = document.querySelector(".nav")?.getBoundingClientRect();
      return rect && nav ? Math.round(rect.top - nav.bottom) : null;
    });
    await page.evaluate(() => window.scrollTo(0, 0));
    await new Promise((r) => setTimeout(r, 400));
  }

  // Walk the document so observer-driven reveals and charts initialise.
  const total = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < total; y += Math.round(vp.height * 0.55)) {
    await page.evaluate((_y) => window.scrollTo(0, _y), y);
    await new Promise((r) => setTimeout(r, 70));
  }
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await new Promise((r) => setTimeout(r, 800));
  await page.evaluate(() => window.scrollTo(0, 0));
  await new Promise((r) => setTimeout(r, 500));

  const metrics = await page.evaluate(() => {
    const doc = document.documentElement;
    const svgs = [...document.querySelectorAll("svg")];
    const svgInfo = svgs.map((s) => {
      const r = s.getBoundingClientRect();
      const drawn = s.querySelectorAll("path, polyline, polygon, line, rect, circle, text, use").length;
      return { w: Math.round(r.width), h: Math.round(r.height), drawn };
    });

    const sections = [...document.querySelectorAll("section")].map((s) => ({
      id: s.id || "(none)",
      h: Math.round(s.getBoundingClientRect().height),
    }));

    const wide = [...document.querySelectorAll("body *")]
      .filter((el) => {
        if (el.closest("svg, .toggle")) return false;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) return false;
        if (getComputedStyle(el).position === "fixed") return false;
        return r.right > window.innerWidth + 2;
      })
      .slice(0, 20)
      .map((el) => ({
        tag: el.tagName,
        cls: String(el.className).slice(0, 50),
        right: Math.round(el.getBoundingClientRect().right),
        text: (el.textContent ?? "").trim().slice(0, 40),
      }));

    const clippedEls = [...document.querySelectorAll("h1,h2,h3,h4,p,li,td,th,span,a,button,label,dd")]
      .filter((el) => {
        if (el.closest(".table-wrap, .toggle, .chart, svg, .nav, .footer .ref, .formula")) return false;
        const cs = getComputedStyle(el);
        if (cs.overflowX !== "visible") return false;
        if (el.clientWidth === 0) return false;
        return el.scrollWidth > el.clientWidth + 3;
      })
      .slice(0, 20)
      .map((el) => ({
        tag: el.tagName,
        text: (el.textContent ?? "").trim().slice(0, 50),
        sw: el.scrollWidth,
        cw: el.clientWidth,
      }));

    const parse = (c) => {
      const m = c.match(/rgba?\(([^)]+)\)/);
      if (!m) return null;
      const p = m[1].split(",").map(Number);
      return { r: p[0], g: p[1], b: p[2], a: p[3] ?? 1 };
    };
    const lum = ({ r, g, b }) => {
      const f = (v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const bgOf = (el) => {
      let node = el;
      while (node && node !== document.documentElement) {
        const bg = parse(getComputedStyle(node).backgroundColor);
        if (bg && bg.a > 0.85) return bg;
        node = node.parentElement;
      }
      return parse(getComputedStyle(document.body).backgroundColor) ?? { r: 243, g: 242, b: 239, a: 1 };
    };
    const contrastOf = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const fg = parse(getComputedStyle(el).color);
      if (!fg) return null;
      const l1 = lum(fg);
      const l2 = lum(bgOf(el));
      const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      return Math.round(ratio * 100) / 100;
    };

    return {
      innerWidth: window.innerWidth,
      clientWidth: doc.clientWidth,
      bodyHeight: doc.scrollHeight,
      overflow: doc.scrollWidth - window.innerWidth,
      sections,
      svgCount: svgs.length,
      emptySvg: svgInfo.filter((s) => s.w < 2 || s.h < 2 || s.drawn === 0),
      charts: document.querySelectorAll(".chart").length,
      wide,
      clipped: clippedEls,
      contrast: {
        lede: contrastOf(".section__lede"),
        note: contrastOf(".note"),
        claim: contrastOf(".hero__claim"),
        statNote: contrastOf(".stat__note"),
        source: contrastOf(".source"),
        darkLede: contrastOf(".section--dark .section__lede"),
        varCode: contrastOf(".var__code"),
        darkNote: contrastOf(".panel--dark .note"),
        darkSource: contrastOf(".panel--dark .source"),
        darkToggleIdle: (() => {
          const btn = document.querySelector(".section--dark .toggle button:not(.is-active)");
          if (!btn) return null;
          const parseC = (c) => {
            const m = c.match(/rgba?\(([^)]+)\)/);
            if (!m) return null;
            const p = m[1].split(",").map(Number);
            return { r: p[0], g: p[1], b: p[2], a: p[3] ?? 1 };
          };
          const l = (c) => {
            const f = (v) => {
              const s = v / 255;
              return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
            };
            return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
          };
          const fg = parseC(getComputedStyle(btn).color);
          const bg = bgOf(btn);
          if (!fg) return null;
          const a = l(fg);
          const b = l(bg);
          return Math.round(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 100) / 100;
        })(),
      },
      revealPending: document.querySelectorAll(".reveal:not(.is-in)").length,
      toggleOverflow: (() => {
        const t = document.querySelector("#variables .toggle");
        return t ? t.scrollWidth - t.clientWidth : null;
      })(),
      fontFamily: getComputedStyle(document.body).fontFamily,
    };
  });

  // Does the seal actually paint, or does it fall back to an empty box?
  const sealFontLoaded = await page.evaluate(() =>
    document.fonts.check('12px "Samurai Seal"', "走"),
  );
  let sealWhitePixels = 0;
  const sealEl = await page.$(".seal");
  if (sealEl) {
    const raw = await sealEl.screenshot({ type: "png" });
    const png = PNG.sync.read(Buffer.from(raw));
    for (let i = 0; i < png.data.length; i += 4) {
      if (png.data[i + 1] > 170 && png.data[i + 2] > 170) sealWhitePixels += 1;
    }
  }
  const seal = { fontLoaded: sealFontLoaded, whitePixels: sealWhitePixels };

  // Capture the hero and one image per section, with the fixed nav visible at
  // the top of each so the brand seal is in the evidence, not only in the hero.
  // Each clip starts 58px above its section: exactly where the nav sits once
  // that section is scrolled to the top of the viewport.
  const NAV_H = 58;
  const shotNames = {};
  const boxes = await page.evaluate((ids) => {
    const out = {};
    for (const id of ids) {
      const el = document.getElementById(id);
      if (!el) continue;
      const r = el.getBoundingClientRect();
      out[id] = { top: r.top + window.scrollY, height: r.height };
    }
    return out;
  }, SECTIONS);

  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: path.join(OUT, `${vp.name}-top.png`),
    clip: { x: 0, y: 0, width: vp.width, height: vp.height },
    captureBeyondViewport: true,
  });
  shotNames.top = [`${vp.name}-top.png`];

  const maxSlice = 7000;
  for (const id of SECTIONS) {
    if (id === "top") continue;
    const box = boxes[id];
    if (!box) {
      results.missing = [...(results.missing ?? []), `${vp.name}:${id}`];
      failing += 1;
      continue;
    }
    const start = box.top - NAV_H;
    const totalH = box.height + NAV_H;
    const parts = Math.max(1, Math.ceil(totalH / maxSlice));
    const sliceH = Math.ceil(totalH / parts);
    const suffixes = "abcdefgh".slice(0, parts).split("");
    shotNames[id] = [];
    for (let i = 0; i < parts; i += 1) {
      // The first slice carries the nav (and its seal). Continuation slices drop
      // it, otherwise the fixed bar paints over mid-section content.
      if (i === 1) await page.addStyleTag({ content: ".nav{visibility:hidden !important}" });
      const y = start + i * sliceH;
      const height = Math.min(sliceH, start + totalH - y);
      await page.evaluate((scrollTo) => window.scrollTo(0, Math.max(0, scrollTo)), y);
      await new Promise((r) => setTimeout(r, 140));
      const name = `${vp.name}-${id}${parts > 1 ? `-${suffixes[i]}` : ""}.png`;
      await page.screenshot({
        path: path.join(OUT, name),
        clip: { x: 0, y: Math.max(0, y), width: vp.width, height },
        captureBeyondViewport: true,
      });
      shotNames[id].push(name);
    }
  }

  const m = metrics;
  const lowContrast = Object.entries(m.contrast).filter(([, v]) => v !== null && v < 4.5);
  const widthMismatch = m.innerWidth !== vp.width;
  const problems =
    consoleErrors.length +
    pageErrors.length +
    badRequests.length +
    (widthMismatch ? 1 : 0) +
    (m.overflow > 1 ? 1 : 0) +
    m.emptySvg.length +
    m.revealPending +
    m.sections.filter((s) => s.h < 200).length +
    m.wide.length +
    m.clipped.length +
    lowContrast.length +
    (anchorGap !== null && anchorGap < 0 ? 1 : 0) +
    (seal.whitePixels < 10 ? 1 : 0);

  results.viewports[vp.name] = {
    viewport: { width: vp.width, height: vp.height },
    anchorGap,
    seal,
    screenshots: shotNames,
    consoleErrors,
    consoleWarnings,
    pageErrors,
    badRequests,
    metrics: m,
  };

  console.log(`\n=== ${vp.name}px (layout viewport reported: ${m.innerWidth}) ===`);
  console.log("body height:", m.bodyHeight, "| overflow:", m.overflow, "px | anchor gap:", anchorGap);
  console.log("sections:", m.sections.map((s) => `${s.id}:${s.h}`).join(" "));
  console.log("svgs:", m.svgCount, "| empty:", JSON.stringify(m.emptySvg), "| charts:", m.charts);
  console.log("console errors:", JSON.stringify(consoleErrors));
  console.log("page errors:", JSON.stringify(pageErrors));
  console.log("bad requests:", JSON.stringify(badRequests));
  console.log("warnings:", JSON.stringify(consoleWarnings.slice(0, 5)));
  console.log("wide:", JSON.stringify(m.wide));
  console.log("clipped:", JSON.stringify(m.clipped));
  console.log("contrast:", JSON.stringify(m.contrast), "| low:", JSON.stringify(lowContrast));
  console.log("revealPending:", m.revealPending, "| seal:", JSON.stringify(seal), "| problems:", problems);

  if (problems > 0) failing++;
  await page.close();
}

await browser.close();
fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify(results, null, 2));
console.log(`\nFAILING VIEWPORTS: ${failing}`);
process.exit(failing ? 1 : 0);
