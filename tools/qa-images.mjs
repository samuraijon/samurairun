/**
 * Release gate for the photographic layer.
 *
 * Every registry entry must resolve to local WebP/JPEG derivatives, carry alt text, a
 * photographer, a licence and a Commons source, and stay inside the page budget. No
 * hotlinks, no unlicensed files.
 *
 * Usage: node tools/qa-images.mjs
 */
import fs from "node:fs";
import path from "node:path";

const registry = JSON.parse(fs.readFileSync("src/census/image-registry.json", "utf8"));
const app = fs.readFileSync("src/census/CensusApp.tsx", "utf8");
const css = fs.readFileSync("src/styles/census-images.css", "utf8");
let failed = 0;
const checks = [];
const check = (ok, label, detail = "") => {
  checks.push({ ok: Boolean(ok), label, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failed += 1;
};

const allowed = /^(CC0|CC BY 2\.0|CC BY 3\.0|CC BY 4\.0|CC BY-SA 2\.0|CC BY-SA 3\.0|CC BY-SA 4\.0|Public domain)$/;
const all = [registry.hero, ...registry.plates, ...registry.season];
const files = new Set();

check(all.length === 10, "ten credited images are registered", `${all.length}`);
check(registry.hero?.id === "hero-start", "the hero is the Tapijn start");
check(registry.plates.length === 5, "five section plates are registered");
check(registry.season.length === 4, "four seasonal images are registered");

for (const image of all) {
  const label = image.id;
  check(Boolean(image.alt && image.alt.length >= 30), `${label}: alt text is descriptive`, `${image.alt?.length ?? 0} chars`);
  check(Boolean(image.caption), `${label}: caption is present`);
  check(Boolean(image.credit), `${label}: photographer is credited`);
  check(allowed.test(image.license ?? ""), `${label}: licence is allowed`, image.license);
  check(Boolean(image.licenseUrl?.startsWith("https://creativecommons.org/")), `${label}: licence link is recorded`);
  check(
    Boolean(image.sourceUrl?.startsWith("https://commons.wikimedia.org/wiki/File:")),
    `${label}: Commons source is recorded`,
  );
  check(Boolean(image.changes), `${label}: changes are recorded`);
  check(!String(image.fallback).startsWith("http"), `${label}: fallback is local`);

  for (const group of ["webp", "jpeg"]) {
    const value = image[group];
    const entries = String(value).split(",").map((entry) => entry.trim()).filter(Boolean);
    check(entries.length >= 2, `${label}: ${group} has at least two widths`, `${entries.length}`);
    for (const entry of entries) {
      const [file, width] = entry.split(/\s+/);
      const absolute = path.join("public", file);
      check(fs.existsSync(absolute), `${label}: ${group} ${width} exists`, file);
      if (fs.existsSync(absolute)) files.add(absolute);
    }
  }
  const fallback = path.join("public", image.fallback);
  check(fs.existsSync(fallback), `${label}: fallback exists`, image.fallback);
  if (fs.existsSync(fallback)) files.add(fallback);
  check(image.width > 0 && image.height > 0, `${label}: intrinsic dimensions are recorded`);
  check(Boolean(image.sizes), `${label}: responsive sizes are recorded`);
}

const bytes = [...files].reduce((sum, file) => sum + fs.statSync(file).size, 0);
check(bytes <= 8 * 1024 * 1024, "all published derivatives stay under 8 MB", `${(bytes / 1024 / 1024).toFixed(2)} MB`);
const hero = fs.statSync(path.join("public", registry.hero.fallback)).size;
check(hero <= 700 * 1024, "hero fallback stays under 700 kB", `${Math.round(hero / 1024)} kB`);

check(app.includes("<Plate"), "the paper renders a Plate");
check(app.includes("<SeasonStrip"), "the calendar section renders the seasonal strip");
check(app.includes("<CreditsPage"), "the credits route is wired");
check(css.includes(".census-hero"), "the hero layout exists");
check(css.includes(".census-seasons"), "the seasonal strip layout exists");

fs.mkdirSync("qa", { recursive: true });
fs.writeFileSync(
  "qa/images.json",
  JSON.stringify({ generated: new Date().toISOString(), passed: failed === 0, checks, bytes }, null, 1),
);
console.log(`\n${failed === 0 ? "ALL IMAGE CHECKS PASSED" : `${failed} IMAGE CHECK(S) FAILED`}`);
process.exit(failed === 0 ? 0 : 1);
