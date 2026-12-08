/**
 * Joins each sampled parkrun Saturday to historical weather.
 *
 * Source: Open-Meteo's historical archive API, which serves ERA5 / ERA5-Land
 * reanalysis under CC-BY 4.0. No key is needed. The join rule is fixed here and
 * stated on the page: the event's own date and local start hour, at the
 * coordinates of its city (not the park), because the reanalysis grid is far
 * coarser than the difference between a city centre and its park.
 *
 * Usage: node pipeline/parkrun/join-weather.mjs
 */
import fs from "node:fs";

const RETRIEVED = "2026-12-07";
const API = "https://archive-api.open-meteo.com/v1/archive";

const CITIES = {
  Delft: { lat: 52.00667, lon: 4.35556, tz: "Europe/Amsterdam", startHour: 9 },
  Brisbane: { lat: -27.46794, lon: 153.02809, tz: "Australia/Brisbane", startHour: 7 },
};

const index = JSON.parse(fs.readFileSync("data/parkrun/sample-index.json", "utf8"));

const hourly = "temperature_2m,apparent_temperature,precipitation,wind_speed_10m,relative_humidity_2m,weather_code";

const events = [];
const requests = [];

for (const e of index.events) {
  const city = CITIES[e.city.split(",")[0]] ?? CITIES[e.city];
  if (!city) throw new Error(`no coordinates for ${e.city}`);
  const url =
    `${API}?latitude=${city.lat}&longitude=${city.lon}` +
    `&start_date=${e.date}&end_date=${e.date}` +
    `&hourly=${hourly}&timezone=${encodeURIComponent(city.tz)}`;
  requests.push(url);

  const res = await fetch(url);
  if (!res.ok) throw new Error(`${e.slug}: weather request failed ${res.status}`);
  const data = await res.json();
  const want = `${e.date}T${String(city.startHour).padStart(2, "0")}:00`;
  const i = data.hourly.time.indexOf(want);
  if (i < 0) throw new Error(`${e.slug}: hour ${want} not in archive response`);

  events.push({
    slug: e.slug,
    name: e.name,
    city: e.city,
    date: e.date,
    localTime: want,
    place: { lat: data.latitude, lon: data.longitude, elevation: data.elevation },
    values: {
      temperature: data.hourly.temperature_2m[i],
      apparent: data.hourly.apparent_temperature[i],
      precipitation: data.hourly.precipitation[i],
      wind: data.hourly.wind_speed_10m[i],
      humidity: data.hourly.relative_humidity_2m[i],
      code: data.hourly.weather_code[i],
    },
    units: data.hourly_units,
  });
}

const out = {
  id: "parkrun-sample-weather",
  retrieved: RETRIEVED,
  source: "Open-Meteo historical weather API (ERA5 / ERA5-Land reanalysis)",
  attribution: "Open-Meteo.com, CC-BY 4.0",
  api: API,
  joinRule:
    "Event date and local start hour (07:00 Australia/Brisbane, 09:00 Europe/Amsterdam) at the coordinates Open-Meteo geocoding returns for the city; reanalysis grid, not a park-level measurement.",
  cities: CITIES,
  events,
};

fs.writeFileSync("data/parkrun/weather.json", JSON.stringify(out, null, 1) + "\n");
for (const e of events) {
  const v = e.values;
  console.log(`${e.slug} ${e.localTime}: ${v.temperature}°C (feels ${v.apparent}), rain ${v.precipitation} mm, wind ${v.wind} km/h`);
}
