/**
 * Numeric smoke check for the data layer. Not part of the site bundle.
 *
 * Run it by compiling to CommonJS and executing:
 *   npx tsc tools/check_data.ts --ignoreConfig --outDir .check \
 *     --module commonjs --target es2022 --skipLibCheck --esModuleInterop
 *   echo '{"type":"commonjs"}' > .check/package.json
 *   node .check/tools/check_data.js
 *
 * It prints the corpus counts, fitted coefficients, survival estimates and the
 * holdout backtest, so a calibration change can be seen rather than guessed at.
 */
import { CORPUS_STATS, EVENTS, PANEL, RUNNERS, weeklyAggregate } from "../src/lib/corpus";
import {
  backtestWeekly,
  courseModel,
  marginalEffects,
  retentionAt,
  returnModel,
  survivalBy,
  weatherAttendanceModel,
  weatherPaceModel,
} from "../src/lib/models";

const wm = weatherAttendanceModel();
const pm = weatherPaceModel();
const cm = courseModel();
const rm = returnModel();
const bt = backtestWeekly();
const eff = marginalEffects();
const sv = survivalBy("age");
const weekly = weeklyAggregate();

const fields = EVENTS.map((e) => e.attendance).sort((a, b) => a - b);
const nan = EVENTS.flatMap((e) => e.weeks).filter((w) => !Number.isFinite(w.fin) || !Number.isFinite(w.temp));

console.log("CORPUS", CORPUS_STATS);
console.log("fields min/med/max", fields[0], fields[Math.floor(fields.length / 2)], fields[fields.length - 1]);
console.log("events with no weeks:", EVENTS.filter((e) => e.weeks.length === 0).length, "NaN weeks:", nan.length);
console.log("panel rows", PANEL.length, "runners", RUNNERS.length, "weekly pts", weekly.length);
console.log("attendance model n", wm.n, "events", wm.events, "R2", wm.fit.r2.toFixed(3));
console.log("temp 24 vs 12", wm.response.filter((r) => Math.abs(r.temp - 24) < 0.6).map((r) => r.pct.toFixed(1)));
console.log("temp 6 vs 12", wm.response.filter((r) => Math.abs(r.temp - 6) < 0.6).map((r) => r.pct.toFixed(1)));
console.log("rain beta", wm.fit.beta[wm.fit.names.indexOf("rain (per mm)")].toFixed(4));
console.log("pace model R2", pm.fit.r2.toFixed(3), "cold/warm s", pm.response[0].sec.toFixed(1), pm.response[pm.response.length - 1].sec.toFixed(1));
console.log("course n", cm.n, "R2", cm.fit.r2.toFixed(3), cm.paceByComponent.map((c) => `${c.sec.toFixed(1)}s`).join(" "));
console.log("return ORs", rm.odds.map((o) => `${o.label}:${o.or.toFixed(2)}`).join(" "));
console.log("52w retention", sv.groups.map((g) => `${g.label}:${(retentionAt(g.curve, 52) * 100).toFixed(0)}%`).join(" "), "logrank p", sv.logRankP.toExponential(2));
console.log("backtest", { mae: bt.mae.toFixed(0), mape: bt.mape.toFixed(1), naive: bt.naiveMape.toFixed(1), r2: bt.r2.toFixed(2), n: bt.n });
const tail = weekly.slice(-bt.n);
let ne = 0;
for (let i = 1; i < tail.length; i++) ne += Math.abs(tail[i - 1].fin - tail[i].fin) / tail[i].fin;
console.log("manual naive mape", ((ne / (tail.length - 1)) * 100).toFixed(1), "first pair", tail[0].fin, tail[1].fin);
console.log("test head", bt.points.slice(0, 4).map((p) => `${p.iso} a=${p.actual} p=${p.predicted.toFixed(0)}`).join(" | "));
console.log("test tail", bt.points.slice(-3).map((p) => `${p.iso} a=${p.actual} p=${p.predicted.toFixed(0)}`).join(" | "));
console.log("effects", eff.map((e) => `${e.label} ${e.estimate.toFixed(1)} [${e.lo.toFixed(1)},${e.hi.toFixed(1)}] ${e.unit} q=${e.q.toFixed(3)}`).join(" | "));
console.log("mean finish", (EVENTS.reduce((a, e) => a + e.meanS, 0) / EVENTS.length / 60).toFixed(2), "min");
