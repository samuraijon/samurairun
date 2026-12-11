/**
 * Design QA gate for the paper design system (design brief v1, section 8).
 *
 * Static: token lint on the paper system, and parity between
 *   styles/tokens.css and figures/theme.json.
 * Runtime: spacing, type, alignment, contrast and figure lint on the two
 *   paper routes, plus screenshots at 375/768/1280/1600.
 *
 * Usage: node tools/qa-design.mjs
 * Needs the dev server at http://127.0.0.1:3000.
 *
 * Exit 1 on a major finding: token violation, contrast failure or a
 * legibility (type scale) failure. Spacing and alignment are reported as
 * minor findings, as the design brief grades them.
 */
import chromium from "@sparticuz/chromium";
import puppeteer from "puppeteer-core";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { execFileSync } from "node:child_process";

const BASE = "http://127.0.0.1:3000/";
const OUT = "qa/design";
const TOKENS = "styles/tokens.css";

const SPACE = new Set([0, 4, 8, 16, 24, 32, 48, 64, 96]);
const TYPE = new Set([12, 14, 16, 18, 22, 28, 36, 48]);
const TYPE_FILES = [
  "styles/paper3.css",
  "figures/style.tsx",
  "src/paper/PaperV3.tsx",
  "src/paper/StyleSheet.tsx",
];
/** Out of scope until the old pages are rebuilt on the new system. */
const EXCEPTIONS = [
  "src/styles/*.css",
  "src/census/**",
  "src/components/**",
  "src/sections/**",
  "index.html",
];

const report = {
  generated: new Date().toISOString(),
  scope: { scanned: TYPE_FILES, exceptions: EXCEPTIONS },
  static: { tokenLint: [], themeParity: [] },
  runtime: { routes: {} },
  screenshots: [],
  majors: [],
  minors: [],
};

/* ---------------------------------------------------------------- *
 * Static checks
 * ---------------------------------------------------------------- */

const tokensCss = fs.readFileSync(TOKENS, "utf8");

function lintFile(file) {
  const text = fs.readFileSync(file, "utf8");
  const violations = [];
  const add = (line, rule, detail) => violations.push({ file, line, rule, detail });
  const lines = text.split("\n");

  const css = file.endsWith(".css");
  lines.forEach((raw, index) => {
    const line = index + 1;
    const code = raw.replace(/\/\*.*?\*\//g, "").trim();
    if (!code) return;

    if (css) {
      for (const match of code.matchAll(/#[0-9a-fA-F]{3,8}\b/g)) {
        add(line, "colour", `hard-coded colour ${match[0]}`);
      }
      if (/\brgba?\(/.test(code)) add(line, "colour", "hard-coded rgb()/rgba()");
    }

    const fontSize = code.match(/font-size\s*:\s*([^;}]+)/);
    if (fontSize && /\d+px/.test(fontSize[1]) && !/var\(/.test(fontSize[1])) {
      add(line, "type", `font-size ${fontSize[1].trim()}`);
    }

    const family = code.match(/font-family\s*:\s*([^;}]+)/);
    if (family && !/var\(--p3-font\)/.test(family[1])) {
      add(line, "type", `font-family ${family[1].trim()}`);
    }

    const spacing = code.match(
      /(?:^|[;{])\s*(margin|margin-[a-z]+|padding|padding-[a-z]+|gap|row-gap|column-gap)\s*:\s*([^;}]+)/,
    );
    if (spacing && /\d+px/.test(spacing[2]) && !/var\(/.test(spacing[2])) {
      add(line, "spacing", `${spacing[1]} ${spacing[2].trim()}`);
    }
  });

  if (file.endsWith(".tsx")) {
    for (const match of text.matchAll(/["'`](\d+(?:\.\d+)?)px["'`]/g)) {
      const line = text.slice(0, match.index).split("\n").length;
      add(line, "spacing", `pixel string ${match[0]}`);
    }
    for (const match of text.matchAll(/#[0-9a-fA-F]{3,8}\b/g)) {
      const before = text.slice(Math.max(0, match.index - 12), match.index);
      if (before.includes("href=")) continue;
      const line = text.slice(0, match.index).split("\n").length;
      add(line, "colour", `hard-coded colour ${match[0]}`);
    }
  }

  return violations;
}

for (const file of TYPE_FILES) {
  if (!fs.existsSync(file)) {
    report.static.tokenLint.push({ file, line: 0, rule: "missing", detail: "file not found" });
    continue;
  }
  const found = lintFile(file);
  report.static.tokenLint.push(...found);
}

const theme = JSON.parse(fs.readFileSync("figures/theme.json", "utf8"));
function walk(value, visit) {
  if (typeof value === "string") visit(value);
  else if (Array.isArray(value)) value.forEach((item) => walk(item, visit));
  else if (value && typeof value === "object") Object.values(value).forEach((item) => walk(item, visit));
}

const themeColours = new Set();
walk(theme, (value) => {
  const match = value.match(/^#[0-9a-fA-F]{3,8}$/);
  if (match) themeColours.add(value.toLowerCase());
});
for (const hex of themeColours) {
  if (!tokensCss.toLowerCase().includes(hex)) {
    report.static.themeParity.push({ rule: "colour", detail: `${hex} in theme.json, not in tokens.css` });
  }
}

const typeNumbers = [theme.type.body, theme.type.h3, theme.type.h2, theme.type.h1, theme.type.title, theme.type.small];
for (const number of typeNumbers) {
  if (!tokensCss.includes(`--p3-text`) || !new RegExp(`:\\s*${number}px`).test(tokensCss)) {
    report.static.themeParity.push({ rule: "type", detail: `${number}px in theme.json, not in the type scale` });
  }
}
for (const size of [theme.figure.axisFontSize, theme.figure.labelFontSize, theme.figure.panelLetterSize]) {
  if (!new RegExp(`:\\s*${size}px`).test(tokensCss)) {
    report.static.themeParity.push({ rule: "type", detail: `figure size ${size}px is not on the scale` });
  }
}
if (theme.type.family !== "DINish") {
  report.static.themeParity.push({ rule: "type", detail: `figure family ${theme.type.family} is not the house family` });
}

/* ---------------------------------------------------------------- *
 * Browser
 * ---------------------------------------------------------------- */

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

fs.mkdirSync(OUT, { recursive: true });

const ROUTES = [
  { slug: "v2", name: "Draft paper", hash: "#/v2" },
  { slug: "style", name: "Design sheet", hash: "#/style" },
];

const browser = await puppeteer.launch({
  executablePath: await chromium.executablePath(),
  args: chromium.args,
  headless: true,
  env: process.env,
});

/** All audits run in the page; keep this function self-contained. */
function auditPage() {
  const pathOf = (el) => {
    const bits = [];
    let node = el;
    while (node && node.nodeType === 1 && bits.length < 4) {
      let part = node.tagName.toLowerCase();
      if (typeof node.className === "string" && node.className.trim()) {
        part += `.${node.className.trim().split(/\s+/).slice(0, 2).join(".")}`;
      }
      bits.unshift(part);
      node = node.parentElement;
    }
    return bits.join(" > ");
  };

  const visible = (el) => {
    const style = getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden") return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  };

  const p3 = document.querySelector(".p3");
  if (!p3) return null;
  const all = [...document.querySelectorAll(".p3, .p3 *")].filter(visible);

  /* Spacing */
  const spacing = [];
  const allowed = new Set([0, 4, 8, 16, 24, 32, 48, 64, 96]);
  for (const el of all) {
    const style = getComputedStyle(el);
    const centred = el === p3 && style.marginLeft !== "0px";
    for (const prop of [
      "marginTop",
      "marginRight",
      "marginBottom",
      "marginLeft",
      "paddingTop",
      "paddingRight",
      "paddingBottom",
      "paddingLeft",
      "rowGap",
      "columnGap",
    ]) {
      if (centred && (prop === "marginLeft" || prop === "marginRight")) continue;
      const raw = style[prop];
      if (!raw || raw === "auto" || raw.endsWith("%") || raw === "normal") continue;
      const value = parseFloat(raw);
      if (!Number.isFinite(value)) continue;
      if (!allowed.has(value)) {
        spacing.push({ element: pathOf(el), prop, value: raw });
      }
    }
  }

  /* Type */
  const type = [];
  const typeAllowed = new Set([12, 14, 16, 18, 22, 28, 36, 48]);
  const families = new Map();
  for (const el of all) {
    const hasText = [...el.childNodes].some(
      (node) => node.nodeType === 3 && node.textContent.trim().length > 0,
    );
    if (!hasText) continue;
    const style = getComputedStyle(el);
    const size = parseFloat(style.fontSize);
    if (!typeAllowed.has(size)) type.push({ element: pathOf(el), size: style.fontSize });
    const family = style.fontFamily.split(",")[0].replace(/["']/g, "").trim();
    families.set(family, (families.get(family) ?? 0) + 1);
  }

  /* Alignment in the text column */
  const column = document.querySelector(".p3-main");
  const alignment = [];
  if (column) {
    const base = column.getBoundingClientRect().left;
    const targets = [...document.querySelectorAll(".p3-p, .p3-h2, .p3-h3, .p3-figure, .p3-caption, .p3-table")];
    for (const el of targets) {
      if (!visible(el)) continue;
      if (el.closest(".p3-abstract, .p3-card, .p3-callout, .p3-footer, .p3-swatch, .p3-scale")) continue;
      const left = el.getBoundingClientRect().left;
      if (Math.abs(left - base) > 1) {
        alignment.push({ element: pathOf(el), left: Math.round(left), expected: Math.round(base) });
      }
    }
  }

  /* Contrast */
  const parseColour = (value) => {
    const match = value.match(/rgba?\(([^)]+)\)/);
    if (!match) return null;
    const parts = match[1].split(/[ ,/]+/).filter(Boolean).map(Number);
    return { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 ? parts[3] : 1 };
  };
  const over = (fg, bg) => ({
    r: fg.r * fg.a + bg.r * (1 - fg.a),
    g: fg.g * fg.a + bg.g * (1 - fg.a),
    b: fg.b * fg.a + bg.b * (1 - fg.a),
    a: 1,
  });
  const luminance = ({ r, g, b }) => {
    const channel = (value) => {
      const c = value / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
  };
  const ratio = (a, b) => {
    const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (light + 0.05) / (dark + 0.05);
  };
  const backgroundOf = (el) => {
    const stack = [];
    let node = el;
    while (node && node.nodeType === 1) {
      const colour = parseColour(getComputedStyle(node).backgroundColor);
      if (colour && colour.a > 0) stack.push(colour);
      node = node.parentElement;
    }
    let out = { r: 255, g: 255, b: 255, a: 1 };
    for (const colour of stack.reverse()) out = over(colour, out);
    return out;
  };

  const contrast = [];
  const seen = new Set();
  for (const el of all) {
    const text = [...el.childNodes]
      .filter((node) => node.nodeType === 3)
      .map((node) => node.textContent.trim())
      .join(" ")
      .trim();
    if (!text) continue;
    const style = getComputedStyle(el);
    const colour = parseColour(style.color);
    if (!colour) continue;
    const bg = backgroundOf(el);
    const fg = colour.a < 1 ? over(colour, bg) : colour;
    const value = ratio(fg, bg);
    const size = parseFloat(style.fontSize);
    const weight = Number(style.fontWeight) || 400;
    const large = size >= 24 || (size >= 19 && weight >= 700);
    const required = large ? 3 : 4.5;
    if (value + 0.01 < required) {
      const key = `${pathOf(el)}|${style.color}|${Math.round(value * 10)}`;
      if (!seen.has(key)) {
        seen.add(key);
        contrast.push({
          element: pathOf(el),
          text: text.slice(0, 40),
          colour: style.color,
          size: style.fontSize,
          weight,
          ratio: Number(value.toFixed(2)),
          required,
        });
      }
    }
  }

  /* Figure lint */
  const figures = [];
  for (const figure of document.querySelectorAll(".p3-figure")) {
    const marks = [...figure.querySelectorAll("svg, img")];
    const named = marks.some((mark) =>
      mark.tagName.toLowerCase() === "img"
        ? mark.getAttribute("alt")
        : mark.getAttribute("aria-label") || mark.querySelector("title"),
    );
    const caption = figure.querySelector(".p3-caption");
    const foot = figure.querySelector(".p3-caption__foot");
    const footText = foot ? foot.textContent.trim() : "";
    const issues = [];
    if (!named) issues.push("no accessible name");
    if (!caption || caption.textContent.trim().length < 20) issues.push("caption missing or too short");
    if (!/n\s*=/.test(footText)) issues.push("caption footer has no n");
    if (!/level/i.test(footText)) issues.push("caption footer has no level");
    figures.push({ element: pathOf(figure), issues });
  }

  return { spacing, type, families: [...families.keys()], alignment, contrast, figures };
}

for (const route of ROUTES) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900, deviceScaleFactor: 1 });
  await page.goto(`${BASE}${route.hash}`, { waitUntil: "networkidle0", timeout: 90000 });
  await page.evaluate(() => document.fonts.ready);
  await new Promise((resolve) => setTimeout(resolve, 500));
  const result = await page.evaluate(auditPage);
  if (!result) {
    report.runtime.routes[route.slug] = { error: "no .p3 root on the route" };
    report.majors.push(`${route.slug}: no .p3 root rendered`);
  } else {
    report.runtime.routes[route.slug] = {
      spacing: result.spacing,
      type: result.type,
      families: result.families,
      alignment: result.alignment,
      contrast: result.contrast,
      figures: result.figures,
    };
    if (result.type.length) report.majors.push(`${route.slug}: ${result.type.length} off-scale font sizes`);
    if (result.families.length > 3) report.majors.push(`${route.slug}: ${result.families.length} font families`);
    if (result.contrast.length) report.majors.push(`${route.slug}: ${result.contrast.length} contrast failures`);
    for (const figure of result.figures) {
      if (figure.issues.length) report.majors.push(`${route.slug}: figure lint — ${figure.issues.join(", ")}`);
    }
    if (result.spacing.length) report.minors.push(`${route.slug}: ${result.spacing.length} off-scale spacing values`);
    if (result.alignment.length) report.minors.push(`${route.slug}: ${result.alignment.length} misaligned elements`);
  }

  for (const width of [375, 768, 1280, 1600]) {
    await page.setViewport({ width, height: 900, deviceScaleFactor: 1 });
    await page.reload({ waitUntil: "networkidle0", timeout: 90000 });
    await page.evaluate(() => document.fonts.ready);
    await new Promise((resolve) => setTimeout(resolve, 300));
    const file = `${OUT}/${route.slug}-${width}.png`;
    await page.screenshot({ path: file, fullPage: true });
    report.screenshots.push(file);
  }
  await page.close();
}

await browser.close();

if (report.static.tokenLint.length) {
  report.majors.push(`${report.static.tokenLint.length} token lint violations`);
}
if (report.static.themeParity.length) {
  report.majors.push(`${report.static.themeParity.length} theme parity violations`);
}

report.exit = report.majors.length ? 1 : 0;
fs.writeFileSync(path.join(OUT, "report.json"), `${JSON.stringify(report, null, 1)}\n`);

/* ---------------------------------------------------------------- *
 * Summary
 * ---------------------------------------------------------------- */

const count = (value) => (Array.isArray(value) ? value.length : 0);
console.log("Design QA — paper system");
console.log(`scope: ${TYPE_FILES.join(", ")}`);
console.log(`exceptions (not converted yet): ${EXCEPTIONS.join(", ")}`);
console.log(`token lint: ${count(report.static.tokenLint)} violations`);
for (const violation of report.static.tokenLint.slice(0, 12)) {
  console.log(`  ${violation.file}:${violation.line} ${violation.rule} — ${violation.detail}`);
}
console.log(`theme parity: ${count(report.static.themeParity)} violations`);
for (const violation of report.static.themeParity) console.log(`  ${violation.rule} — ${violation.detail}`);

for (const route of ROUTES) {
  const data = report.runtime.routes[route.slug];
  console.log(`\n${route.name} (${route.hash})`);
  if (!data || data.error) {
    console.log(`  ${data ? data.error : "not audited"}`);
    continue;
  }
  console.log(`  spacing: ${data.spacing.length} off-scale`);
  for (const item of data.spacing.slice(0, 8)) console.log(`    ${item.element} ${item.prop}=${item.value}`);
  console.log(`  type: ${data.type.length} off-scale; families: ${data.families.join(", ")}`);
  for (const item of data.type.slice(0, 8)) console.log(`    ${item.element} ${item.size}`);
  console.log(`  alignment: ${data.alignment.length} off the text column`);
  for (const item of data.alignment.slice(0, 8)) {
    console.log(`    ${item.element} left=${item.left} expected=${item.expected}`);
  }
  console.log(`  contrast: ${data.contrast.length} failures`);
  for (const item of data.contrast.slice(0, 10)) {
    console.log(`    ${item.element} ${item.colour} on background, ${item.ratio}:1 (needs ${item.required}) "${item.text}"`);
  }
  console.log(`  figures: ${data.figures.length}, with issues: ${data.figures.filter((f) => f.issues.length).length}`);
  for (const figure of data.figures.filter((f) => f.issues.length)) {
    console.log(`    ${figure.element} — ${figure.issues.join(", ")}`);
  }
}

console.log(`\nscreenshots: ${report.screenshots.join(", ")}`);
console.log(`majors: ${report.majors.length}; minors: ${report.minors.length}`);
for (const major of report.majors) console.log(`  MAJOR ${major}`);
for (const minor of report.minors) console.log(`  minor ${minor}`);
console.log(`report: ${OUT}/report.json`);
process.exit(report.exit);
