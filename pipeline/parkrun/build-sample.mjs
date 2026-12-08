/**
 * Builds the real parkrun sample from the extracted result rows.
 *
 * Why archived pages: parkrun's live results pages sit behind a bot challenge
 * (HTTP 202 with an empty body, then a human-verification CAPTCHA in a real
 * browser). No challenge was solved or bypassed. Each page below is an Internet
 * Archive capture of the event's own results page, and each artifact records
 * both the original URL and the capture timestamp.
 *
 * Why no names: a finish-time distribution does not need identities. The
 * extraction step kept position, sex, sex position, age group, age grade and
 * time, and discarded runner names, clubs and PBs at ingestion. The CSVs in
 * data/parkrun/raw therefore contain no personal identifiers.
 *
 * Usage: node pipeline/parkrun/build-sample.mjs
 */
import fs from "node:fs";
import path from "node:path";

const RAW = "data/parkrun/raw";
const OUT = "data/parkrun";
const RETRIEVED = "2026-12-07";

const EVENTS = [
  {
    slug: "southbank",
    name: "South Bank parkrun",
    city: "Brisbane, QLD",
    country: "Australia",
    date: "2021-10-16",
    number: 421,
    originalUrl: "https://www.parkrun.com.au/southbank/results/latestresults/",
    snapshotUrl:
      "https://web.archive.org/web/20211022202859/https://www.parkrun.com.au/southbank/results/latestresults/",
    captured: "2021-10-22T20:28:59Z",
    positions: 444,
    csv: "southbank-20211016.csv",
  },
  {
    slug: "newfarm",
    name: "New Farm parkrun",
    city: "Brisbane, QLD",
    country: "Australia",
    date: "2021-09-18",
    number: 469,
    originalUrl: "https://www.parkrun.com.au/newfarm/results/latestresults/",
    snapshotUrl:
      "https://web.archive.org/web/20210924024629/https://www.parkrun.com.au/newfarm/results/latestresults/",
    captured: "2021-09-24T02:46:29Z",
    positions: 454,
    csv: "newfarm-20210918.csv",
  },
  {
    slug: "chermside",
    name: "Chermside parkrun",
    city: "Brisbane, QLD",
    country: "Australia",
    date: "2021-09-18",
    number: 269,
    originalUrl: "https://www.parkrun.com.au/chermside/results/latestresults/",
    snapshotUrl:
      "https://web.archive.org/web/20210924032347/https://www.parkrun.com.au/chermside/results/latestresults/",
    captured: "2021-09-24T03:23:47Z",
    positions: 179,
    csv: "chermside-20210918.csv",
  },
  {
    slug: "delftsehout",
    name: "Delftse Hout parkrun",
    city: "Delft",
    country: "Netherlands",
    date: "2025-08-23",
    number: 172,
    originalUrl: "https://www.parkrun.co.nl/delftsehout/results/latestresults/",
    snapshotUrl:
      "https://web.archive.org/web/20250826221220/https://www.parkrun.co.nl/delftsehout/results/latestresults/",
    captured: "2025-08-26T22:12:20Z",
    positions: 85,
    csv: "delftsehout-20250823.csv",
  },
];

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
};

const ecdf = (times) => {
  const sorted = [...times].sort((a, b) => a - b);
  const points = [];
  for (let x = 900; x <= 4200; x += 60) {
    let lo = 0;
    let hi = sorted.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (sorted[mid] <= x) lo = mid + 1;
      else hi = mid;
    }
    points.push([x, Math.round((lo / sorted.length) * 1000) / 10]);
  }
  return points;
};

const build = () => {
  const events = [];
  const allTimes = [];

  for (const e of EVENTS) {
    const file = path.join(RAW, e.csv);
    const lines = fs.readFileSync(file, "utf8").trim().split("\n");
    const rows = lines.map((line) => {
      const [pos, sex, sexPos, ageGroup, ageGrade, seconds] = line.split("|");
      return {
        pos: Number(pos),
        sex: sex === "M" || sex === "F" ? sex : null,
        sexPos: sexPos ? Number(sexPos) : null,
        ageGroup: ageGroup || null,
        ageGrade: ageGrade ? Number(ageGrade) : null,
        seconds: Number(seconds),
      };
    });

    // Integrity: positions strictly increase, times plausible for a 5K.
    for (let i = 1; i < rows.length; i++) {
      if (rows[i].pos <= rows[i - 1].pos) throw new Error(`${e.slug}: positions not ascending at ${i}`);
    }
    for (const r of rows) {
      if (!(r.seconds >= 600 && r.seconds <= 5400)) throw new Error(`${e.slug}: implausible time ${r.seconds}`);
    }
    if (rows.length !== lines.length) throw new Error(`${e.slug}: lost rows in parse`);

    const times = rows.map((r) => r.seconds);
    const men = rows.filter((r) => r.sex === "M").length;
    const women = rows.filter((r) => r.sex === "F").length;
    const ageKnown = rows.filter((r) => r.ageGroup).length;

    events.push({
      slug: e.slug,
      name: e.name,
      city: e.city,
      country: e.country,
      date: e.date,
      number: e.number,
      finishers: rows.length,
      positions: e.positions,
      untimedPositions: e.positions - rows.length,
      men,
      women,
      unknownSex: rows.length - men - women,
      womenShare: Math.round((women / rows.length) * 1000) / 1000,
      ageKnown,
      fastestSeconds: Math.min(...times),
      medianSeconds: median(times),
      meanSeconds: Math.round(times.reduce((a, b) => a + b, 0) / times.length),
      ecdf: ecdf(times),
      rows,
      source: {
        originalUrl: e.originalUrl,
        snapshotUrl: e.snapshotUrl,
        captured: e.captured,
        retrieved: RETRIEVED,
        pageRowCount: e.positions,
        method: "Internet Archive capture of the event results page, parsed in a headless browser",
        fieldsDropped: ["runner name", "club", "personal best"],
      },
    });
    allTimes.push(...times);
  }

  const totals = {
    events: events.length,
    finishers: allTimes.length,
    medianSeconds: median(allTimes),
    men: events.reduce((a, e) => a + e.men, 0),
    women: events.reduce((a, e) => a + e.women, 0),
  };

  if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });
  for (const ev of events) {
    fs.writeFileSync(path.join(OUT, `${ev.slug}-${ev.date}.json`), JSON.stringify(ev, null, 1) + "\n");
  }

  const index = {
    id: "parkrun-sample-4-events",
    retrieved: RETRIEVED,
    label: "Four parkrun events, real results",
    scope:
      "A convenience sample of one Saturday at four events: three in Brisbane and one in Delft. Not a corpus, not representative of parkrun, and not a time series. Each event is one archived capture of its own results page.",
    method:
      "Results pages were read from Internet Archive captures because live parkrun pages answer automated requests with a bot challenge. Rows were parsed in a headless browser; names, clubs and PBs were discarded at ingestion.",
    terms:
      "parkrun publishes results per event. This sample keeps aggregates and anonymised per-runner rows (position, sex, age band, time) for analysis and does not reproduce full results pages or personal identifiers. Any wider collection should follow parkrun's terms.",
    totals,
    events: events.map(({ rows, ...rest }) => rest),
  };
  fs.writeFileSync(path.join(OUT, "sample-index.json"), JSON.stringify(index, null, 1) + "\n");
  console.log(`wrote ${events.length} event artifacts, ${allTimes.length} timed rows`);
  for (const ev of events) {
    console.log(`${ev.name} ${ev.date}: ${ev.finishers} finishers, median ${ev.medianSeconds}s, ${ev.womenShare * 100}% women`);
  }
  console.log(`pooled median ${totals.medianSeconds}s across ${totals.finishers}`);
};

build();
