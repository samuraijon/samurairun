// Copy the published census artefacts into the site's public directory.
// The site never reads data/census directly; this is the release boundary.
import { copyFile, mkdir, readFile, writeFile, stat } from "node:fs/promises";

const files = [
  "figures.json",
  "fields.json",
  "events.json",
  "event-weeks.json",
  "coverage.json",
  "model.json",
  "other-archives-summary.json",
  "other-archive-weeks.json",
  "volunteers-summary.json",
  "not-held.json",
  "linkage.json",
  "movement.json",
];
// The v2 front page reads its own file, built from the history cache.
try {
  await copyFile("data/history/front.json", "public/census/front.json");
  console.log("copied front.json");
} catch {
  console.warn("skip missing data/history/front.json");
}
await mkdir("public/geo", { recursive: true });
try {
  await copyFile("data/geo/world-110m.json", "public/geo/world-110m.json");
  console.log("copied geo/world-110m.json");
} catch {
  console.warn("skip missing data/geo/world-110m.json");
}
await mkdir("public/census", { recursive: true });
for (const file of files) {
  try {
    await stat(`data/census/${file}`);
  } catch {
    console.warn(`skip missing data/census/${file}`);
    continue;
  }
  await copyFile(`data/census/${file}`, `public/census/${file}`);
  console.log(`copied ${file}`);
}

// Course routes are published separately from the tabular census. Only the
// index and the GPX leave the workspace; raw archived HTML and KML stay home.
try {
  const index = JSON.parse(await readFile("data/routes/index.json", "utf8"));
  const rows = Object.values(index.events ?? {});
  const routed = rows.filter((row) => row.status === "route");
  const view = {
    generated: index.generated,
    acceptance: index.acceptance,
    source: index.source,
    events: routed
      .map((row) => ({
        slug: row.slug,
        name: row.name,
        country: row.country,
        lat: row.lat,
        lon: row.lon,
        course_page: row.course_page,
        versions: (row.versions ?? []).map((version) => ({
          id: version.id,
          length_m: version.length_m,
          laps: version.laps,
          points: version.points,
          first_seen: version.first_seen,
          last_seen: version.last_seen,
          gpx: `routes/${row.slug}/${version.id}.gpx`,
          observations: (version.observations ?? []).length,
        })),
      }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    unrouted: rows
      .filter((row) => row.status !== "route")
      .map((row) => ({ slug: row.slug, status: row.status, reason: row.reason }))
      .sort((a, b) => a.slug.localeCompare(b.slug)),
    summary: {
      events: rows.length,
      routed: routed.length,
      versions: routed.reduce((sum, row) => sum + (row.versions?.length ?? 0), 0),
      unrouted: rows.length - routed.length,
    },
  };
  await writeFile("public/census/routes.json", JSON.stringify(view) + "\n");
  await mkdir("public/routes", { recursive: true });
  let copied = 0;
  for (const row of routed) {
    for (const version of row.versions ?? []) {
      if (!version.gpx) continue;
      const target = `public/routes/${row.slug}/${version.id}.gpx`;
      await mkdir(`public/routes/${row.slug}`, { recursive: true });
      await copyFile(`data/routes/${version.gpx}`, target);
      copied += 1;
    }
  }
  console.log(`copied routes.json (${routed.length} events, ${copied} GPX)`);
} catch (error) {
  console.warn(`skip routes: ${error.message}`);
}
