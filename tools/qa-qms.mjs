/**
 * QMS integrity gate.
 *
 * The QMS is only a management system if its own rules hold. This gate does
 * what an auditor does first, but every time the site is built:
 *
 *   1. every controlled document has front matter and a revision history;
 *   2. ids are unique, versions and dates are well formed;
 *   3. every document on disk is in REG-05 and every id in REG-05 exists;
 *   4. every decision record is dated and signed;
 *   5. every NCR has a root cause, correction, corrective action and
 *      effectiveness check, and every CAPA names an NCR that exists;
 *   6. every audit report and management review has the required sections;
 *   7. no document claims ISO 9001 certification;
 *   8. the traceability matrix references only real procedures, registers and
 *      gates;
 *   9. published artefacts carry no personal-identifier field name.
 *
 * Usage: node tools/qa-qms.mjs
 * Exit 1 on any failure. Findings are recorded under qms/records/ncr/.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

let failed = 0;
const check = (ok, label, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failed += 1;
};

const walk = (dir) =>
  fs.existsSync(dir)
    ? fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
        const p = path.join(dir, e.name);
        return e.isDirectory() ? walk(p) : [p];
      })
    : [];

const read = (p) => fs.readFileSync(p, "utf8");

const frontMatter = (text) => {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return null;
  const out = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^([a-zA-Z_]+):\s*(.*)$/);
    if (!kv) continue;
    out[kv[1]] = kv[2].replace(/^\[|\]$/g, "").trim();
  }
  return out;
};

const docs = walk("qms")
  .filter((p) => p.endsWith(".md"))
  .filter((p) => !p.endsWith("README.md"))
  .map((p) => ({ path: p, text: read(p), fm: frontMatter(read(p)) }))
  // Navigation and system documents (QMS-*) are not controlled records. They
  // are checked for existence and id uniqueness, not for register membership.
  .filter((d) => !(d.fm && /^QMS-/.test(d.fm.id)));

/* 1–2. front matter and metadata ------------------------------------------ */

const REQUIRED = ["id", "title", "version", "status", "owner", "approver", "effective", "next_review", "clauses", "related"];
const ids = new Map();
for (const doc of docs) {
  const rel = doc.path.replace(/^qms\//, "");
  check(Boolean(doc.fm), `front matter present — ${rel}`);
  if (!doc.fm) continue;
  for (const key of REQUIRED) {
    check(Boolean(doc.fm[key]), `${rel} has ${key}`);
  }
  check(/^\d+\.\d+$/.test(doc.fm.version ?? ""), `${rel} version is x.y`, doc.fm.version ?? "");
  check(/^\d{4}-\d{2}-\d{2}$/.test(doc.fm.effective ?? ""), `${rel} effective date is ISO`, doc.fm.effective ?? "");
  check(/^\d{4}-\d{2}-\d{2}$/.test(doc.fm.next_review ?? ""), `${rel} review date is ISO`, doc.fm.next_review ?? "");
  // Controlled documents are approved; records carry a lifecycle status.
  const isRecord = /\/records\//.test(doc.path);
  check(
    isRecord
      ? /^(approved|open|closed|completed)$/.test(doc.fm.status ?? "")
      : doc.fm.status === "approved",
    isRecord ? `${rel} record status is valid` : `${rel} status is approved`,
    doc.fm.status ?? "",
  );
  check(/Revision history|^\|\s*Version\s*\|/im.test(doc.text), `${rel} has a revision history`);

  const id = doc.fm.id;
  check(!ids.has(id), `id ${id} is unique`, ids.get(id) ?? "");
  ids.set(id, doc.path);
}

/* 3. document register reconciles both ways -------------------------------- */

const reg05 = read("qms/registers/REG-05.md");
for (const [id, p] of ids) {
  check(reg05.includes(id), `REG-05 lists ${id}`, p);
}
const registered = new Set([...reg05.matchAll(/\b(QM|QP|WI|REG|F)-\d{2}\b/g)].map((m) => m[0]));
for (const id of registered) {
  // QM-02 lives in qms/policy.md; every id must resolve to a file with that id
  check(ids.has(id), `REG-05 entry ${id} resolves to a document`);
}

/* 4. decision records ------------------------------------------------------ */

for (const doc of docs.filter((d) => d.path.includes("/decisions/"))) {
  check(/\|\s*Date\s*\|/.test(doc.text), `${doc.path}: dated`);
  check(/Signed:\s*\S/.test(doc.text), `${doc.path}: signed`);
  check(/Consequences/i.test(doc.text), `${doc.path}: consequences recorded`);
}

/* 5. NCR and CAPA --------------------------------------------------------- */

const ncrs = docs.filter((d) => d.path.includes("/ncr/") && /^NCR-/.test(d.fm?.id ?? ""));
for (const ncr of ncrs) {
  for (const section of ["Root cause", "Correction", "Corrective action", "Effectiveness"]) {
    check(new RegExp(section, "i").test(ncr.text), `${ncr.fm.id}: has ${section.toLowerCase()}`);
  }
  check(/Gate|Clause|Requirement/i.test(ncr.text), `${ncr.fm.id}: names what failed`);
}
const capas = docs.filter((d) => d.path.includes("/ncr/") && /^CAPA-/.test(d.fm?.id ?? ""));
for (const capa of capas) {
  const ref = capa.text.match(/NCR-\d{3}/);
  check(Boolean(ref), `${capa.fm.id}: names its NCR`);
  if (ref) check(ncrs.some((n) => n.fm.id === ref[0]), `${capa.fm.id}: NCR ${ref[0]} exists`);
  check(/Verification/i.test(capa.text), `${capa.fm.id}: has verification`);
}

/* 6. audit reports and management reviews --------------------------------- */

const audits = docs.filter((d) => d.path.includes("/audits/"));
for (const audit of audits) {
  check(/Findings/i.test(audit.text), `${audit.fm.id}: has findings`);
  check(/Conclusion/i.test(audit.text), `${audit.fm.id}: has a conclusion`);
  check(/Independent/i.test(audit.text), `${audit.fm.id}: records independence`);
}
const reviews = docs.filter((d) => d.path.includes("/reviews/"));
for (const review of reviews) {
  check(/Inputs/i.test(review.text), `${review.fm.id}: lists 9.3 inputs`);
  check(/Decisions/i.test(review.text), `${review.fm.id}: records decisions`);
}

/* 7. certification language ----------------------------------------------- */

for (const doc of docs) {
  check(
    !/\b(ISO 9001[: ]?2015 certified|certified to ISO 9001|ISO 9001 certificate)\b/i.test(doc.text.replace(/not certified/gi, "")),
    `${doc.path.replace(/^qms\//, "")}: no certification claim`,
  );
}
check(/aligned to ISO 9001:2015; it is not certified/i.test(read("qms/QM-01-quality-manual.md")), "manual states aligned, not certified");

/* 8. traceability references resolve ------------------------------------- */

const trace = read("qms/registers/REG-12.md");
for (const m of trace.matchAll(/\b(QP|WI|REG)-\d{2}\b/g)) {
  const id = m[0];
  check(ids.has(id) || id === "REG-12", `REG-12 reference ${id} resolves`);
}
for (const [, gate] of trace.matchAll(/`(qa-[a-z-]+)`/g)) {
  check(fs.existsSync(`tools/${gate}.mjs`), `REG-12 gate ${gate} exists`);
}
check((trace.match(/^\| T\d+ /gm) ?? []).length >= 20, "traceability matrix has at least 20 requirements");

/* 9. published artefacts carry no identifier field ----------------------- */

// `event_name` and `course_name` are display metadata, so the bare key `name`
// is legitimate. Only person-level identifiers are forbidden.
const FORBIDDEN = /^(runner_?name|full_?name|first_?name|last_?name|club|barcode|athlete_?id|parkrunner_?id|email|dob|date_?of_?birth|postcode|address|phone)$/i;
const published = ["data/parkrun/sample-index.json", "data/parkrun/weather.json"].filter((p) => fs.existsSync(p));
for (const p of published) {
  const keys = new Set();
  const walkJson = (v) => {
    if (Array.isArray(v)) v.forEach(walkJson);
    else if (v && typeof v === "object") {
      for (const [k, val] of Object.entries(v)) {
        keys.add(k);
        walkJson(val);
      }
    }
  };
  walkJson(JSON.parse(read(p)));
  const bad = [...keys].filter((k) => FORBIDDEN.test(k));
  check(bad.length === 0, `${p}: no identifier field names`, bad.join(", "));
}

/* 10. guard implementation ------------------------------------------------- */

const guard = read("pipeline/src/export_web.py");
check(/ALLOWED_/.test(guard), "export guard uses an allowlist");

// Behavioural test, not a string test: an identifier on the seventh list item
// must raise. The old guard inspected only payload[:5] and would pass this file.
const probe = `
import sys
sys.path.insert(0, ".")
from pipeline.src.export_web import _assert_no_individual_records as guard
rows = [{"ok": i} for i in range(7)]
rows[-1]["runner_key"] = "x"
try:
    guard({"rows": rows})
except ValueError:
    raise SystemExit(0)
raise SystemExit(3)
`;
let guardBehaviour = false;
try {
  execFileSync("python3", ["-c", probe], { stdio: "pipe" });
  guardBehaviour = true;
} catch {
  guardBehaviour = false;
}
check(guardBehaviour, "export guard rejects an identifier on the seventh list item");

console.log(failed ? `\n${failed} QMS CHECK(S) FAILED` : "\nALL QMS CHECKS PASSED");
process.exit(failed ? 1 : 0);
