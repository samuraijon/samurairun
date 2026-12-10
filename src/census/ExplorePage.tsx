import { useEffect, useMemo, useRef, useState } from "react";

export type ExploreWeek = {
  event: string;
  name: string;
  country: string;
  lat: number;
  date: string;
  year: number;
  iso_week: number;
  month: number;
  finishers: number;
  median_min: number | null;
  p10_min: number | null;
  p90_min: number | null;
  apparent_temperature_c: number | null;
  weather_missing: boolean;
};

type Period = "all" | "range" | "week";
type WeatherWeek = ExploreWeek & { median_min: number; apparent_temperature_c: number };
type Point = {
  x: number;
  median: number;
  temp: number | null;
  weeks: number;
  events: number;
  countries: number;
  date: string;
  label: string;
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTH_TICKS = [1, 60, 121, 182, 244, 305].map((x, i) => ({ x, label: MONTHS[i * 2] }));
const DAY = 86_400_000;

const int = (n: number) => n.toLocaleString("en-GB");
const clock = (minutes: number | null | undefined) => {
  if (minutes === null || minutes === undefined) return "—";
  const total = Math.round(minutes * 60);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
};
const signedSeconds = (seconds: number) => `${seconds > 0 ? "+" : ""}${Math.round(seconds)} s`;
const monthDay = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
const fullDate = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
const median = (values: number[]) => {
  if (!values.length) return null;
  const ordered = [...values].sort((a, b) => a - b);
  const middle = Math.floor(ordered.length / 2);
  return ordered.length % 2 ? ordered[middle] : (ordered[middle - 1] + ordered[middle]) / 2;
};
const yearOf = (date: string) => Number(date.slice(0, 4));
const dayOfYear = (date: string) =>
  Math.floor((Date.parse(`${date}T00:00:00Z`) - Date.UTC(yearOf(date), 0, 1)) / DAY) + 1;
const alignedDay = (week: ExploreWeek, align: boolean) => {
  const actual = dayOfYear(week.date);
  return align && week.lat < 0 ? ((actual + 181) % 365) + 1 : actual;
};

function useNarrow() {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const read = () => setNarrow(window.innerWidth < 760);
    read();
    window.addEventListener("resize", read);
    return () => window.removeEventListener("resize", read);
  }, []);
  return narrow;
}

function aggregate(weeks: ExploreWeek[], align: boolean): Point[] {
  const buckets = new Map<number, ExploreWeek[]>();
  for (const week of weeks) {
    if (week.median_min === null) continue;
    const x = alignedDay(week, align);
    const bucket = buckets.get(x) ?? [];
    bucket.push(week);
    buckets.set(x, bucket);
  }
  return Array.from(buckets.entries())
    .map(([x, rows]) => {
      const dates = [...new Set(rows.map((row) => row.date))].sort();
      const temperatures = rows
        .map((row) => row.apparent_temperature_c)
        .filter((value): value is number => value !== null);
      return {
        x,
        median: median(rows.map((row) => row.median_min as number)) as number,
        temp: median(temperatures),
        weeks: rows.length,
        events: new Set(rows.map((row) => row.event)).size,
        countries: new Set(rows.map((row) => row.country)).size,
        date: rows[0].date,
        label: dates.length > 1 ? `${monthDay(dates[0])}–${monthDay(dates[dates.length - 1])}` : monthDay(rows[0].date),
      };
    })
    .sort((a, b) => a.x - b.x);
}

function TrendChart({
  points,
  baseline,
  band,
  align,
  label,
  narrow,
}: {
  points: Point[];
  baseline: Point[];
  band: [number, number] | null;
  align: boolean;
  label: string;
  narrow: boolean;
}) {
  const width = narrow ? 390 : 900;
  const height = narrow ? 300 : 350;
  const left = narrow ? 44 : 54;
  const right = narrow ? 12 : 22;
  const top = 20;
  const bottom = narrow ? 38 : 44;
  const values = [...points, ...baseline].map((point) => point.median);
  const low = values.length ? Math.floor(Math.min(...values) - 1) : 24;
  const high = values.length ? Math.ceil(Math.max(...values) + 1) : 40;
  const x = (day: number) => left + ((day - 1) / 364) * (width - left - right);
  const y = (minutes: number) => top + ((high - minutes) / Math.max(1, high - low)) * (height - top - bottom);
  const line = (rows: Point[]) => rows.map((point, i) => `${i ? "L" : "M"}${x(point.x).toFixed(1)} ${y(point.median).toFixed(1)}`).join(" ");
  const grid = [0, 1, 2, 3, 4].map((i) => low + ((high - low) * i) / 4);
  const bandLeft = band ? x(Math.min(band[0], band[1])) : 0;
  const bandWidth = band ? Math.max(8, Math.abs(x(band[1]) - x(band[0]))) : 0;
  return (
    <svg className="census-explore__svg" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label}>
      {band && <rect x={bandLeft} y={top} width={bandWidth} height={height - top - bottom} className="census-explore__band" />}
      {grid.map((tick) => (
        <g key={tick}>
          <line x1={left} x2={width - right} y1={y(tick)} y2={y(tick)} className="census-explore__grid" />
          <text x={left - 9} y={y(tick) + 3} textAnchor="end" className="census-explore__tick">
            {clock(tick)}
          </text>
        </g>
      ))}
      {MONTH_TICKS.map((tick) => (
        <text key={tick.label} x={x(tick.x)} y={height - 16} textAnchor="middle" className="census-explore__tick">
          {tick.label}
        </text>
      ))}
      {baseline.length > 1 && <path d={line(baseline)} className="census-explore__baseline" />}
      {baseline.map((point) => (
        <circle key={`base-${point.x}`} cx={x(point.x)} cy={y(point.median)} r={2.4} className="census-explore__base-dot" />
      ))}
      {points.length > 1 && <path d={line(points)} className="census-explore__line" />}
      {points.map((point) => (
        <g key={`point-${point.x}`}>
          <circle cx={x(point.x)} cy={y(point.median)} r={4.4} className="census-explore__dot">
            <title>
              {`${point.label} · ${clock(point.median)} · ${point.weeks} event-week${point.weeks === 1 ? "" : "s"}`}
              {point.temp === null ? "" : ` · ${point.temp.toFixed(1)}°C apparent`}
            </title>
          </circle>
        </g>
      ))}
      {!narrow && (
        <>
          <text x={left} y={height - 2} className="census-explore__axis">
            {align ? "season-aligned month (display only)" : "captured week"}
          </text>
          <text x={width - right} y={height - 2} textAnchor="end" className="census-explore__axis">
            median finish time
          </text>
        </>
      )}
    </svg>
  );
}

function TemperatureChart({ weeks, align, narrow }: { weeks: ExploreWeek[]; align: boolean; narrow: boolean }) {
  const rows: WeatherWeek[] = weeks.filter(
    (week): week is WeatherWeek => week.median_min !== null && week.apparent_temperature_c !== null,
  );
  if (rows.length < 3) {
    return <p className="census-explore__empty">Not enough weather-joined weeks in this selection for a temperature view.</p>;
  }
  const width = narrow ? 390 : 760;
  const height = narrow ? 300 : 320;
  const left = narrow ? 44 : 50;
  const right = narrow ? 12 : 18;
  const top = 18;
  const bottom = narrow ? 34 : 42;
  const temps = rows.map((row) => row.apparent_temperature_c);
  const medians = rows.map((row) => row.median_min);
  const lowT = Math.floor(Math.min(...temps) - 1);
  const highT = Math.ceil(Math.max(...temps) + 1);
  const lowM = Math.floor(Math.min(...medians) - 1);
  const highM = Math.ceil(Math.max(...medians) + 1);
  const x = (temp: number) => left + ((temp - lowT) / Math.max(1, highT - lowT)) * (width - left - right);
  const y = (minutes: number) => top + ((highM - minutes) / Math.max(1, highM - lowM)) * (height - top - bottom);
  const bins = new Map<number, WeatherWeek[]>();
  for (const row of rows) {
    const key = Math.floor(row.apparent_temperature_c / 5) * 5;
    bins.set(key, [...(bins.get(key) ?? []), row]);
  }
  const binned = Array.from(bins.entries())
    .filter(([, group]) => group.length >= 3)
    .map(([key, group]) => ({
      x: group.reduce((sum, row) => sum + row.apparent_temperature_c, 0) / group.length,
      y: median(group.map((row) => row.median_min as number)) as number,
      key,
    }))
    .sort((a, b) => a.x - b.x);
  return (
    <svg className="census-explore__svg" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Weekly median finish time against apparent temperature">
      {[0, 1, 2, 3].map((i) => {
        const tick = lowM + ((highM - lowM) * i) / 3;
        return (
          <g key={tick}>
            <line x1={left} x2={width - right} y1={y(tick)} y2={y(tick)} className="census-explore__grid" />
            <text x={left - 8} y={y(tick) + 3} textAnchor="end" className="census-explore__tick">
              {clock(tick)}
            </text>
          </g>
        );
      })}
      {[lowT, Math.round((lowT + highT) / 2), highT].map((tick, index, ticks) => (
        <text
          key={tick}
          x={x(tick)}
          y={height - 14}
          textAnchor={index === 0 ? "start" : index === ticks.length - 1 ? "end" : "middle"}
          className="census-explore__tick"
        >
          {tick}°C
        </text>
      ))}
      {rows.map((row) => (
        <circle
          key={`${row.event}-${row.date}`}
          cx={x(row.apparent_temperature_c)}
          cy={y(row.median_min)}
          r={4}
          className={align && row.lat < 0 ? "census-explore__dot census-explore__dot--south" : "census-explore__dot"}
        >
          <title>
            {`${row.name} · ${fullDate(row.date)} · ${clock(row.median_min)} · ${row.apparent_temperature_c.toFixed(1)}°C apparent`}
          </title>
        </circle>
      ))}
      {binned.length > 1 && (
        <path
          d={binned.map((point, i) => `${i ? "L" : "M"}${x(point.x).toFixed(1)} ${y(point.y).toFixed(1)}`).join(" ")}
          className="census-explore__fit"
        />
      )}
      {!narrow && (
        <>
          <text x={left} y={height - 2} className="census-explore__axis">
            apparent temperature at the start
          </text>
          <text x={width - right} y={height - 2} textAnchor="end" className="census-explore__axis">
            weekly median
          </text>
          {align && (
            <text x={left + 170} y={height - 2} className="census-explore__axis">
              · southern points ringed
            </text>
          )}
        </>
      )}
    </svg>
  );
}


function Menu({
  value,
  options,
  onChange,
  label,
}: {
  value: string;
  options: { key: string; label: string }[];
  onChange: (key: string) => void;
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", key);
    };
  }, [open]);
  const current = options.find((option) => option.key === value)?.label ?? value;
  return (
    <div className="census-menu" ref={ref}>
      <button
        type="button"
        className="census-menu__button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${label}: ${current}`}
        onClick={() => setOpen((state) => !state)}
      >
        <span>{current}</span>
        <span aria-hidden="true">▾</span>
      </button>
      {open && (
        <ul className="census-menu__list" role="listbox" aria-label={label}>
          {options.map((option) => (
            <li key={option.key}>
              <button
                type="button"
                role="option"
                aria-selected={option.key === value}
                onClick={() => {
                  onChange(option.key);
                  setOpen(false);
                }}
              >
                {option.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function ExplorePage({ weeks, embedded = false }: { weeks: ExploreWeek[]; embedded?: boolean }) {
  const narrow = useNarrow();
  const dates = useMemo(
    () => [...new Set(weeks.filter((week) => week.median_min !== null).map((week) => week.date))].sort(),
    [weeks],
  );
  const countries = useMemo(() => {
    const counts = new Map<string, number>();
    for (const week of weeks) counts.set(week.country, (counts.get(week.country) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [weeks]);
  const years = useMemo(
    () => [...new Set(weeks.map((week) => String(yearOf(week.date))))].sort().reverse(),
    [weeks],
  );
  const [year, setYear] = useState("all");
  const [country, setCountry] = useState("all");
  const [period, setPeriod] = useState<Period>("all");
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(Math.max(0, dates.length - 1));
  const [weekIndex, setWeekIndex] = useState(Math.max(0, dates.length - 1));
  const [align, setAlign] = useState(false);

  useEffect(() => {
    if (year !== "all" && !years.includes(year)) setYear(years[0] ?? "all");
  }, [year, years]);
  const yearWeeks = useMemo(
    () => weeks.filter((week) => year === "all" || String(yearOf(week.date)) === year),
    [weeks, year],
  );
  const yearDates = useMemo(
    () => [...new Set(yearWeeks.filter((week) => week.median_min !== null).map((week) => week.date))].sort(),
    [yearWeeks],
  );
  const countryWeeks = useMemo(
    () => yearWeeks.filter((week) => week.median_min !== null && (country === "all" || week.country === country)),
    [yearWeeks, country],
  );
  const periodStart = yearDates[Math.min(start, end)] ?? yearDates[0];
  const periodEnd = yearDates[Math.max(start, end)] ?? yearDates[yearDates.length - 1];
  const selectedWeeks = useMemo(() => {
    if (period === "all") return countryWeeks;
    if (period === "week") {
      const date = yearDates[weekIndex] ?? yearDates[yearDates.length - 1];
      return countryWeeks.filter((week) => week.date === date);
    }
    return countryWeeks.filter((week) => week.date >= periodStart && week.date <= periodEnd);
  }, [countryWeeks, period, weekIndex, yearDates, periodStart, periodEnd]);

  const baseline = useMemo(() => aggregate(countryWeeks, align), [countryWeeks, align]);
  const points = useMemo(() => aggregate(selectedWeeks, align), [selectedWeeks, align]);
  const allMedian = median(countryWeeks.map((week) => week.median_min as number));
  const selectedMedian = median(selectedWeeks.map((week) => week.median_min as number));
  const selectedTemps = selectedWeeks
    .map((week) => week.apparent_temperature_c)
    .filter((value): value is number => value !== null);
  const selectedTemp = median(selectedTemps);
  const selectedEvents = new Set(selectedWeeks.map((week) => week.event)).size;
  const deltaSeconds = allMedian !== null && selectedMedian !== null ? (selectedMedian - allMedian) * 60 : null;
  const periodLabel =
    period === "all"
      ? year === "all"
        ? "All captured years"
        : `All captured weeks in ${year}`
      : period === "week"
        ? fullDate(yearDates[weekIndex] ?? yearDates[yearDates.length - 1])
        : year === "all"
          ? `${fullDate(periodStart)} – ${fullDate(periodEnd)}`
          : `${monthDay(periodStart)} – ${fullDate(periodEnd)}`;
  const bandDate = period === "week" ? yearDates[weekIndex] : null;
  const shiftBand = align && selectedWeeks.length > 0 && selectedWeeks.every((week) => week.lat < 0) ? 181 : 0;
  const bandBase: [number, number] | null =
    period === "all"
      ? null
      : period === "week" && bandDate
        ? [dayOfYear(bandDate) - 2, dayOfYear(bandDate) + 2]
        : [dayOfYear(periodStart), dayOfYear(periodEnd)];
  const adjustedBand = bandBase
    ? ([((bandBase[0] + shiftBand - 1) % 365) + 1, ((bandBase[1] + shiftBand - 1) % 365) + 1] as [number, number])
    : null;

  const countryBars = countries
    .map(([name, count]) => {
      const rows = selectedWeeks.filter((week) => week.country === name);
      return { name, count, weeks: rows.length, median: median(rows.map((week) => week.median_min as number)) };
    })
    .filter((row) => row.weeks > 0 && row.median !== null)
    .sort((a, b) => (a.median as number) - (b.median as number));
  const barLow = Math.min(...countryBars.map((row) => row.median as number), 24);
  const barHigh = Math.max(...countryBars.map((row) => row.median as number), 34);

  const resetPeriod = () => {
    setPeriod("all");
    setStart(0);
    setEnd(Math.max(0, yearDates.length - 1));
  };

  return (
    <div className={`census-explore${embedded ? " census-explore--embedded" : ""}`}>
      {!embedded && <header>
        <p className="census-kicker">Interactive · captured event-weeks</p>
        <h1>Explore the archive</h1>
        <p className="census-lede">
          Change the year, country and weeks, and see how the captured Saturdays move. Every point is
          an event-week aggregate at k ≥ 10, not a runner. The archive kept {int(yearDates.length)} distinct
          Saturdays {year === "all" ? `across ${years.length} years` : `in ${year}`}, so gaps are missing captures rather than missing parkruns.
        </p>
      </header>}

      <section className="census-explore__controls" aria-label="Dashboard filters">
        <div className="census-explore__field">
          <span>Year</span>
          <Menu
            label="Year"
            value={year}
            onChange={(next) => {
              setYear(next);
              resetPeriod();
              setWeekIndex(0);
            }}
            options={[
              { key: "all", label: `All years · ${weeks.length} weeks` },
              ...years.map((value) => ({
                key: value,
                label: `${value} · ${weeks.filter((week) => String(yearOf(week.date)) === value).length} weeks`,
              })),
            ]}
          />
        </div>

        <div className="census-explore__field">
          <span>Country</span>
          <Menu
            label="Country"
            value={country}
            onChange={setCountry}
            options={[
              { key: "all", label: `All countries · ${weeks.length} weeks` },
              ...countries.map(([name, count]) => ({
                key: name,
                label: `${name} · ${count} week${count === 1 ? "" : "s"}`,
              })),
            ]}
          />
        </div>

        <div className="census-explore__field">
          <span id="period-label">Period</span>
          <div className="census-explore__seg" role="group" aria-labelledby="period-label">
            <button type="button" aria-pressed={period === "all"} onClick={resetPeriod}>
              All captured
            </button>
                          <button
                type="button"
                aria-pressed={period === "range"}
                onClick={() => {
                  setPeriod("range");
                  setStart(0);
                  setEnd(Math.max(0, yearDates.length - 1));
                }}
              >
              Select period
            </button>
            <button
              type="button"
              aria-pressed={period === "week"}
              onClick={() => {
                setPeriod("week");
                setWeekIndex(Math.max(0, yearDates.length - 1));
              }}
            >
              One week
            </button>
          </div>
        </div>

        {period === "range" && (
          <div className="census-explore__dates">
            <label>
              <span>From</span>
              <select
                value={start}
                onChange={(event) => {
                  const next = Number(event.target.value);
                  setStart(next);
                  if (next > end) setEnd(next);
                }}
              >
                {yearDates.map((date, index) => (
                  <option key={date} value={index}>{fullDate(date)}</option>
                ))}
              </select>
            </label>
            <label>
              <span>To</span>
              <select
                value={end}
                onChange={(event) => {
                  const next = Number(event.target.value);
                  setEnd(next);
                  if (next < start) setStart(next);
                }}
              >
                {yearDates.map((date, index) => (
                  <option key={date} value={index}>{fullDate(date)}</option>
                ))}
              </select>
            </label>
          </div>
        )}

        {period === "week" && (
          <label className="census-explore__field">
            <span>Captured week</span>
            <select value={weekIndex} onChange={(event) => setWeekIndex(Number(event.target.value))}>
              {yearDates.map((date, index) => (
                <option key={date} value={index}>{fullDate(date)}</option>
              ))}
            </select>
          </label>
        )}

        <label className="census-explore__toggle">
          <input type="checkbox" checked={align} onChange={(event) => setAlign(event.target.checked)} />
          <span>
            Align southern seasons
            <small>Shifts dates south of the equator by half a year for display only; the filters still use capture dates.</small>
          </span>
        </label>
      </section>

      <section className="census-explore__summary" aria-live="polite">
        <div>
          <span>Weeks in view</span>
          <strong>{int(selectedWeeks.length)}</strong>
          <small>{periodLabel}</small>
        </div>
        <div>
          <span>Events</span>
          <strong>{int(selectedEvents)}</strong>
          <small>{country === "all" ? "all countries" : country}</small>
        </div>
        <div>
          <span>Median finish</span>
          <strong>{clock(selectedMedian)}</strong>
          <small>median of weekly medians</small>
        </div>
        <div>
          <span>Apparent temperature</span>
          <strong>{selectedTemp === null ? "—" : `${selectedTemp.toFixed(1)}°C`}</strong>
          <small>{selectedTemps.length} weather-joined</small>
        </div>
        <div>
          <span>Versus all captured</span>
          <strong className={deltaSeconds !== null && deltaSeconds > 0 ? "is-slower" : "is-faster"}>
            {deltaSeconds === null ? "—" : signedSeconds(deltaSeconds)}
          </strong>
          <small>{allMedian === null ? "no baseline" : `all weeks ${clock(allMedian)}`}</small>
        </div>
      </section>

      {selectedWeeks.length === 0 ? (
        <section className="census-explore__empty">
          <p>No captured weeks for {country === "all" ? "this selection" : country} in this period.</p>
          <button type="button" onClick={() => { setCountry("all"); resetPeriod(); }}>Reset the filters</button>
        </section>
      ) : (
        <>
          <section className="census-explore__panel census-explore__panel--wide">
            <div className="census-explore__panel-head">
              <div>
                <h2>Weekly median finish time</h2>
                <p>{periodLabel} · {country === "all" ? "all countries" : country}{align ? " · seasons aligned" : ""}</p>
              </div>
              <p className="census-explore__key"><i /> selected <i className="is-muted" /> all captured weeks</p>
            </div>
            <TrendChart
              points={points}
              baseline={baseline}
              band={adjustedBand}
              align={align}
              narrow={narrow}
              label={`Weekly median finish time, ${periodLabel}`}
            />
            <p className="census-explore__note">
              The line joins the captured weeks; it does not interpolate missing Saturdays. Shaded band:
              the selected period.
            </p>
          </section>

          <div className="census-explore__grid">
            <section className="census-explore__panel">
              <div className="census-explore__panel-head">
                <div>
                  <h2>By country</h2>
                  <p>Median of event-week medians, {period === "all" ? "all captured weeks" : "selected period"}.</p>
                </div>
              </div>
              <div className="census-explore__dotplot">
                {countryBars.map((row) => {
                  const position = ((row.median as number) - barLow) / Math.max(0.1, barHigh - barLow);
                  return (
                    <button
                      type="button"
                      key={row.name}
                      className={row.name === country ? "is-active" : ""}
                      aria-pressed={row.name === country}
                      onClick={() => setCountry(row.name === country ? "all" : row.name)}
                      title={`Show ${row.name} only`}
                    >
                      <span className="name">
                        {narrow && row.name === "United Kingdom" ? "UK" : row.name}
                      </span>
                      <span className="track">
                        <i style={{ left: `${Math.max(0, Math.min(100, position * 100))}%` }} />
                      </span>
                      <span className="value">{clock(row.median)}</span>
                      <span className="weeks">{row.weeks} wk</span>
                    </button>
                  );
                })}
              </div>
              <p className="census-explore__note">Click a country to filter the dashboard. A single week is a thin basis for a country median.</p>
            </section>

            <section className="census-explore__panel">
              <div className="census-explore__panel-head">
                <div>
                  <h2>Finish time and temperature</h2>
                  <p>One dot per weather-joined event-week in the selection.</p>
                </div>
              </div>
              <TemperatureChart weeks={selectedWeeks} align={align} narrow={narrow} />
              <p className="census-explore__note">
                The line is the median within 5°C bins where at least three weeks fall. It is descriptive;
                event identity is not held fixed. Southern-hemisphere weeks are ringed when seasons are aligned.
              </p>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
