/** Screenshot harness: sections in readable slices at both QA widths. */
import chromium from "@sparticuz/chromium";
import puppeteer from "puppeteer-core";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { execFileSync } from "node:child_process";

const BASE = "http://127.0.0.1:4173/";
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

const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: chromium.args, headless: true, env: process.env });

for (const vp of [{ w: 390, h: 844 }, { w: 1440, h: 900 }]) {
  const page = await browser.newPage();
  await page.setViewport({ width: vp.w, height: vp.h, deviceScaleFactor: 1 });
  await page.goto(BASE, { waitUntil: "networkidle0", timeout: 60000 });
  await page.evaluate(() => document.fonts.ready);
  // reveal-on-scroll: walk the page once so every .reveal is in
  await page.evaluate(async () => {
    const step = window.innerHeight * 0.8;
    for (let y = 0; y < document.body.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 40));
    }
    window.scrollTo(0, 0);
  });
  await new Promise((r) => setTimeout(r, 400));

  const targets = await page.evaluate(() => {
    const ids = ["top", "sample", "open", "variables", "terrain", "weather", "people", "benchmark", "retention", "model", "programme"];
    const out = ids.map((id) => {
      const el = document.getElementById(id);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { id, top: r.top + window.scrollY, height: r.height };
    }).filter(Boolean);
    const f = document.querySelector("footer");
    if (f) {
      const r = f.getBoundingClientRect();
      out.push({ id: "footer", top: r.top + window.scrollY, height: r.height });
    }
    return out;
  });

  for (const t of targets) {
    const slice = 1700;
    const n = Math.max(1, Math.ceil(t.height / slice));
    for (let i = 0; i < n; i++) {
      const clipH = Math.min(slice, t.height - i * slice);
      if (clipH < 40) continue;
      const file = `shots/${vp.w}-${t.id}-${i + 1}.png`;
      await page.screenshot({
        path: file,
        clip: { x: 0, y: t.top + i * slice, width: vp.w, height: clipH },
        captureBeyondViewport: true,
      });
    }
    console.log(`${vp.w} ${t.id} ${t.height}px`);
  }
  await page.close();
}
await browser.close();
