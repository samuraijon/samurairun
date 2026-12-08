/**
 * Builds the one-glyph webfont used by the nav seal.
 *
 * The seal sets a single CJK character (走, U+8D70) in the existing type
 * treatment. Desktop machines supply it from a system CJK font, but a stock
 * headless container has no CJK coverage and the glyph disappears. This
 * subsets Noto Sans JP SemiBold down to that one codepoint (a couple of KB)
 * so the mark renders everywhere, at the weight the nav already uses.
 *
 * Source: @expo-google-fonts/noto-sans-jp (SIL OFL 1.1), a dev dependency.
 * Run: node tools/make-seal-font.mjs
 */
import subsetFont from "subset-font";
import fs from "node:fs";
import path from "node:path";

const SRC =
  "node_modules/@expo-google-fonts/noto-sans-jp/600SemiBold/NotoSansJP_600SemiBold.ttf";
const OUT = path.join("src", "assets", "seal-8d70.woff2");

const source = fs.readFileSync(SRC);
const subset = await subsetFont(source, "走", { targetFormat: "woff2" });
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, subset);
console.log(`wrote ${OUT}: ${subset.length} bytes`);
