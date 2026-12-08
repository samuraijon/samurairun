/**
 * Provenance gate for the real parkrun sample.
 *
 * 1. Rebuilds every summary from the raw extracted rows — counts, medians,
 *    women share, fastest, pooled totals — and fails if the published artifacts
 *    disagree with them. Nothing is compared against a value typed in this file.
 * 2. Checks provenance is present and that no personal identifier was kept.
 * 3. Renders the built site at both QA widths and requires each event's numbers
 *    to appear inside #sample, with no console errors and no horizontal overflow.
 *
 * Usage: node tools/qa-parkrun.mjs [url]
 */
import chromium from "@sparticuz/chromium";
import puppeteer from "puppeteer-core";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { execFileSync } from "node:child_process";

const BASE = process.argv[2] ?? "http://127.0.0.1:4173/";
const INDEX = "data/parkrun/sample-index.json";

let failed = 0;
const check = (ok, label, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failed += 1;
};

const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
};

const index = JSON.parse(fs.readFileSync(INDEX, "utf8"));
const weather = JSON.parse(fs.readFileSync("data/parkrun/weather.json", "utf8"));

console.log("=== weather join ===");
check(weather.events.length === index.events.length, "one weather row per sampled event", `${weather.events.length}`);
check(/ERA5/.test(weather.source), "weather source is ERA5");
check(/CC-BY/.test(weather.attribution), "weather licence stated (CC-BY)");
check(/start hour/.test(weather.joinRule), "join rule names the start hour");
check(/192\.0\.2|archive-api\.open-meteo\.com/.test(weather.api), "archive API recorded");
for (const ev of index.events) {
  const w = weather.events.find((x) => x.slug === ev.slug);
  check(Boolean(w), `weather row for ${ev.slug}`);
  if (!w) continue;
  check(w.date === ev.date, `${ev.slug} weather date matches`, `${w.date}`);
  check(w.localTime.startsWith(ev.date), `${ev.slug} hour on the event date`, w.localTime);
  const v = w.values;
  check(v.temperature > -10 && v.temperature < 40, `${ev.slug} temperature plausible`, `${v.temperature}`);
  check(v.precipitation >= 0 && v.precipitation <= 60, `${ev.slug} rain plausible`, `${v.precipitation}`);
  check(v.wind >= 0 && v.wind <= 120, `${ev.slug} wind plausible`, `${v.wind}`);
  check(v.humidity >= 0 && v.humidity <= 100, `${ev.slug} humidity plausible`, `${v.humidity}`);
  check(Number.isFinite(w.place.lat) && Number.isFinite(w.place.lon), `${ev.slug} coordinates present`);
}

console.log("=== rebuild from raw rows ===");

const perEvent = new Map();
const all = [];
for (const ev of index.events) {
  const csv = fs.readFileSync(`data/parkrun/raw/${ev.slug}-${ev.date.replace(/-/g, "")}.csv`, "utf8").trim().split("\n");
  const rows = csv.map((l) => l.split("|"));
  const times = rows.map((r) => Number(r[5]));
  const men = rows.filter((r) => r[1] === "M").length;
  const women = rows.filter((r) => r[1] === "F").length;
  perEvent.set(ev.slug, {
    finishers: rows.length,
    median: median(times),
    fastest: Math.min(...times),
    womenShare: Math.round((women / rows.length) * 1000) / 1000,
  });
  all.push(...times);
}

check(index.events.length === 4, "four event artifacts published", String(index.events.length));
check(index.retrieved === "2026-12-07", "retrieval date recorded");

for (const ev of index.events) {
  const want = perEvent.get(ev.slug);
  check(ev.finishers === want.finishers, `${ev.slug}: finishers match the rows`, `${ev.finishers} vs ${want.finishers}`);
  check(ev.medianSeconds === want.median, `${ev.slug}: median matches the rows`, clock(ev.medianSeconds));
  check(ev.fastestSeconds === want.fastest, `${ev.slug}: fastest matches the rows`, clock(ev.fastestSeconds));
  check(ev.womenShare === want.womenShare, `${ev.slug}: women share matches the rows`, String(ev.womenShare));

  const source = ev.source ?? {};
  check(/web\.archive\.org\/web\/\d{14}\//.test(source.snapshotUrl ?? ""), `${ev.slug}: archived snapshot URL recorded`);
  check(/parkrun\.(com\.au|co\.nl)\//.test(source.originalUrl ?? ""), `${ev.slug}: original parkrun URL recorded`);
  check(/^\d{4}-\d{2}-\d{2}T/.test(source.captured ?? ""), `${ev.slug}: capture timestamp recorded`);
  check(JSON.stringify(source.fieldsDropped ?? []) === JSON.stringify(["runner name", "club", "personal best"]), `${ev.slug}: dropped fields recorded`);

  const art = JSON.parse(fs.readFileSync(`data/parkrun/${ev.slug}-${ev.date}.json`, "utf8"));
  const keys = Object.keys(art.rows[0]).sort();
  check(JSON.stringify(keys) === JSON.stringify(["ageGrade", "ageGroup", "pos", "seconds", "sex", "sexPos"]), `${ev.slug}: row schema has no identifiers`, keys.join(","));
  check(art.rows.length === want.finishers, `${ev.slug}: artifact row count matches`, String(art.rows.length));
}

const totalMedian = median(all);
check(index.totals.finishers === all.length, "pooled finisher count matches", String(index.totals.finishers));
check(index.totals.medianSeconds === totalMedian, "pooled median matches", clock(index.totals.medianSeconds));
check(index.totals.events === 4, "pooled event count matches");

/* ------------------------------ render ------------------------------ */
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
  const text = await page.evaluate(() => {
    const s = document.getElementById("sample");
    return s ? s.innerText.replace(/\s+/g, " ") : "";
  });
  check(Boolean(text), "real-data section exists");
  check((await page.evaluate(() => document.querySelectorAll("#sample svg").length)) >= 1, "ECDF chart rendered");

  for (const ev of index.events) {
    check(text.includes(ev.name), `renders event name ${ev.name}`);
    check(text.includes(clock(ev.medianSeconds)), `renders ${ev.name} median ${clock(ev.medianSeconds)}`);
    check(text.includes(String(ev.finishers)), `renders ${ev.name} finishers ${ev.finishers}`);
    check(text.includes(clock(ev.fastestSeconds)), `renders ${ev.name} fastest ${clock(ev.fastestSeconds)}`);
  }
  check(text.includes(String(index.totals.finishers)), "renders pooled finisher count");
  check(text.includes(clock(index.totals.medianSeconds)), "renders pooled median");
  check(/archived page/i.test(text), "labels the sources as archived pages");
  check(/names, clubs, personal bests/i.test(text), "states which identifiers were dropped");
  check(/sample, not a corpus/i.test(text), "says it is a sample, not a corpus");

  for (const w of weather.events) {
    check(text.includes(`${w.values.temperature}°C`), `renders ${w.slug} joined temperature ${w.values.temperature}°C`);
  }
  check(/reanalysis cell containing the city/i.test(text), "says the weather is a reanalysis cell, not a park measurement");
  check(/nothing here to infer/i.test(text), "declines to infer a weather effect from four events");
  check(/where they ran/i.test(text), "renders the real-event map panel");
  const maps = await page.evaluate(() => document.querySelectorAll("#sample .chart--map svg").length);
  check(maps >= 1, "real-event map drawn", `${maps}`);

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check(overflow <= 1, "no horizontal overflow", `${overflow}px`);
  check(errors.length === 0, "no console errors", errors.slice(0, 2).join(" | "));
  await page.close();
}

await browser.close();
console.log(failed ? `\n${failed} SAMPLE CHECK(S) FAILED` : "\nALL SAMPLE CHECKS PASSED");
process.exit(failed ? 1 : 0);
