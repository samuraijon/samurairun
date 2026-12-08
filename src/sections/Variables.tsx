import { useState } from "react";
import { Chip, Note, Panel, PanelHead, Section, Stat, Toggle } from "../components/ui";
import { Heatmap, Legend } from "../components/charts";
import { CORPUS_STATS, EVENTS, MODEL_VARS } from "../lib/corpus";
import { correlationMatrix } from "../lib/models";
import { spearman } from "../lib/stats";
import { fmtInt } from "../lib/format";

type VarGroup = "event" | "course" | "weather" | "calendar" | "catchment" | "person";

const GROUPS: {
  key: VarGroup;
  label: string;
  blurb: string;
  items: { code: string; name: string; type: string; body: string }[];
}[] = [
  {
    key: "event",
    label: "Event",
    blurb: "The unit of analysis is the event-week: one park, one Saturday.",
    items: [
      { code: "field", name: "Finishers", type: "count", body: "The primary attendance outcome. Modelled as a count with a population offset, and as a log rate with event fixed effects." },
      { code: "volunteers", name: "Volunteer occasions", type: "count", body: "A second labour outcome that almost nobody studies. The demo corpus models it at 7–9% of field size with a floor of about a dozen roles — a modelling assumption, not an estimate." },
      { code: "first_timers", name: "First appearances", type: "count", body: "Newcomers at that event, whether new to parkrun or touring. The extensive margin of participation." },
      { code: "founded", name: "Event age", type: "years", body: "Attendance is assumed to ramp over the first three to five years; the corpus encodes that curve. Ignoring event age loads growth onto whatever else is trending." },
      { code: "event_no", name: "Event number", type: "ordinal", body: "Sequential count of held events, not calendar weeks. Handles cancellations and the 2020–21 suspension without imputation." },
    ],
  },
  {
    key: "course",
    label: "Course",
    blurb: "Six measurable properties, one composite score, no hand-waving.",
    items: [
      { code: "climb_pkm", name: "Climb density", type: "m/km", body: "Total ascent above a 2 m hysteresis threshold, divided by distance. Threshold stated because it changes the answer." },
      { code: "straight", name: "Straightness index", type: "0–1", body: "Net displacement ÷ path length. A there-and-back course is near zero; a point-to-point is near one." },
      { code: "sinuosity", name: "Sinuosity", type: "ratio", body: "Path length ÷ straight-line distance. The reciprocal of straightness, kept because the literature uses both." },
      { code: "corners", name: "Bend load", type: "turns", body: "Count of bearing changes greater than 30°, with sub-threshold wiggle smoothed out." },
      { code: "laps", name: "Lap structure", type: "1–4", body: "Single loop, two laps, three laps, or out-and-back. Laps add cornering and overtaking cost on narrow paths." },
      { code: "surface", name: "Surface", type: "categorical", body: "Tarmac, gravel, grass, mixed, trail. Encoded with fixed time penalties estimated from the cross-section, not guessed." },
      { code: "CDS", name: "Course Demand Score", type: "0–100", body: "Weighted z-composite of climb, bend load, corners, surface, maximum grade and laps. Weights are pre-registered and perturbed in sensitivity analysis." },
    ],
  },
  {
    key: "weather",
    label: "Weather",
    blurb: "ERA5 reanalysis, sampled to the starting window rather than the whole day.",
    items: [
      { code: "t2m", name: "Temperature at 09:00", type: "°C", body: "Start-time temperature, not the daily mean. The difference matters: a 09:00 start sits in the coldest hour of a summer morning." },
      { code: "apparent", name: "Apparent temperature", type: "°C", body: "Steadman heat index combining temperature, humidity and wind. The exposure that physiology actually responds to." },
      { code: "precip", name: "Rain in the window", type: "mm", body: "Precipitation during the hour before and after the start. Most parkruns are over before the day's weather has finished arriving." },
      { code: "precip_7d", name: "Antecedent rainfall", type: "mm", body: "Seven-day total. Tests whether ground conditions, not the sky at 09:00, keep people at home." },
      { code: "wind", name: "Wind at 10 m", type: "km/h", body: "Speed, with direction addable as a course-relative headwind term once geometry is joined." },
      { code: "rh", name: "Relative humidity", type: "％", body: "Entered separately because apparent temperature alone can hide the humid-cool and dry-hot cases." },
      { code: "anom_7d", name: "Seven-day anomaly", type: "°C", body: "Departure from the 1991–2020 normal for that week. Separates 'a warm day' from 'a warm spell'." },
    ],
  },
  {
    key: "calendar",
    label: "Calendar",
    blurb: "The cheapest confounders are also the strongest.",
    items: [
      { code: "harmonics", name: "Annual harmonics", type: "sin/cos pair", body: "Two Fourier pairs absorb seasonal attendance. Without them, weather coefficients are just measuring the calendar." },
      { code: "holiday", name: "Public holiday weekend", type: "binary", body: "Travel and family obligations move attendance in both directions depending on country." },
      { code: "school_term", name: "School term", type: "binary", body: "Relevant for junior events and for the childcare constraint reported as a barrier by 10–14% of non-participants." },
      { code: "new_year", name: "New Year window", type: "binary", body: "Treated as the year's largest spike; the corpus encodes one, and it is why January must not be used to estimate weather effects." },
    ],
  },
  {
    key: "catchment",
    label: "Catchment",
    blurb: "Who lives within reach of the start line. Joined at small-area level, never at individual level.",
    items: [
      { code: "pop_3km", name: "Population within 3 km", type: "count", body: "Exposure denominator. Also the offset in the count model, so coefficients are per-capita rates." },
      { code: "imd", name: "Deprivation decile", type: "1–10", body: "Index of Multiple Deprivation for the containing LSOA, population-weighted across the catchment. The participation gradient by deprivation is established by the English small-area panel (Smith et al. 2021) and the 2022 registration survey (Reece et al. 2022)." },
      { code: "urbanity", name: "Urbanity", type: "0–1", body: "Built-up share of the catchment. Park size and path type correlate with it, so it is a confounder for course effects." },
      { code: "park_ha", name: "Park area", type: "hectares", body: "Space for a field of 600. Also picks up the 'green space quality' literature." },
      { code: "woodland", name: "Woodland cover", type: "0–1", body: "Gilburn found return rates correlated with freshwater and woodland near the course. Replication target." },
      { code: "travel", name: "Travel time to start", type: "minutes", body: "Isochrone from the catchment centroid. The inconvenient-start-time barrier is really a scheduling-and-travel barrier." },
    ],
  },
  {
    key: "person",
    label: "Person",
    blurb: "Available only under an approved data-use agreement. Never in the demo corpus.",
    items: [
      { code: "age_band", name: "Age band", type: "categorical", body: "Five-year bands from registration. The strongest single predictor of both pace and persistence." },
      { code: "sex", name: "Sex category", type: "categorical", body: "As recorded at registration, including prefer-not-to-say. Age grading is only defined for the male and female tables." },
      { code: "age_grade", name: "Age grade", type: "％", body: "Time relative to the world-best for age and sex. parkrun states the tables are WMA-derived and unpublished, and that age grading makes no allowance for weather or terrain — which is precisely the gap this programme is about." },
      { code: "runs_to_date", name: "Prior experience", type: "count", body: "Total parkruns before this one. The dominant predictor of returning, per both systematic reviews." },
      { code: "first_seen", name: "First appearance", type: "date", body: "Entry into the risk set. Survival is measured in weeks since first appearance, not calendar time." },
      { code: "home_event", name: "Home event", type: "id", body: "Modal event over the trailing year. Enables the touring/non-touring distinction and event-level exposure." },
    ],
  },
];

export function Variables() {
  const [group, setGroup] = useState<VarGroup>("event");
  const [open, setOpen] = useState<string>("field");
  const active = GROUPS.find((g) => g.key === group)!;
  const matrix = correlationMatrix(MODEL_VARS.map((v) => v.key));
  const labels = MODEL_VARS.map((v) => v.label);
  const rPop = spearman(EVENTS.map((e) => e.attendance), EVENTS.map((e) => e.popM));
  const rClimb = spearman(EVENTS.map((e) => e.attendance), EVENTS.map((e) => e.climb));

  return (
    <Section
      id="variables"
      index="03"
      eyebrow="The parameter space"
      title={
        <>
          Sixty ways to describe
          <br />a Saturday morning.
        </>
      }
      lede="An event-week is a small object with a large shadow. These are the columns we can actually defend — and the ones we refuse to pretend we have."
    >
      <div className="grid grid--sidebar">
        <div className="stack">
        <Panel>
          <PanelHead
            title="Variable dictionary"
            sub={active.blurb}
            right={
              <Toggle
                ariaLabel="Variable group"
                value={group}
                onChange={(v) => setGroup(v as VarGroup)}
                options={GROUPS.map((g) => ({ value: g.key, label: g.label }))}
              />
            }
          />
          <div className="varlist">
            {active.items.map((item) => {
              const isOpen = open === item.code;
              return (
                <div className={`var ${isOpen ? "is-open" : ""}`} key={item.code}>
                  <button
                    className="var__btn"
                    onClick={() => setOpen(isOpen ? "" : item.code)}
                    aria-expanded={isOpen}
                    type="button"
                  >
                    <span className="var__code">{item.code}</span>
                    <span className="var__name">{item.name}</span>
                    <span className="var__type">{item.type}</span>
                  </button>
                  {isOpen && (
                    <div className="var__body">
                      <span />
                      <p>{item.body}</p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Panel>
          <Panel>
            <PanelHead title="Reading the provenance chips" />
            <div className="stack" style={{ gap: 12 }}>
              <div>
                <Chip kind="measured" />
                <p className="note" style={{ marginTop: 6 }}>
                  A published figure, reproduced from the cited source. Not re-estimated here.
                </p>
              </div>
              <div>
                <Chip kind="derived" />
                <p className="note" style={{ marginTop: 6 }}>
                  Computed at runtime by this site from the corpus, with the stated estimator and
                  standard errors.
                </p>
              </div>
              <div>
                <Chip kind="simulated" />
                <p className="note" style={{ marginTop: 6 }}>
                  Generated by the documented simulation. Not an observation of any real event.
                </p>
              </div>
            </div>
          </Panel>

        </div>

        <div className="stack">
          <Panel tone="dark">
            <PanelHead title="Corpus" sub="What the demo actually contains." />
            <div className="grid grid--2" style={{ gap: 16 }}>
              <Stat value={fmtInt(CORPUS_STATS.events)} label="events" provenance="simulated" />
              <Stat value={fmtInt(CORPUS_STATS.weeks)} label="event-weeks" provenance="simulated" />
              <Stat value={fmtInt(CORPUS_STATS.finishers)} label="finishes" provenance="simulated" />
              <Stat value={fmtInt(CORPUS_STATS.medianField)} label="median field" provenance="simulated" />
            </div>
            <p className="source">
              {CORPUS_STATS.from} to {CORPUS_STATS.to} · {CORPUS_STATS.countries} countries ·{" "}
              {fmtInt(CORPUS_STATS.runners)} simulated runner histories.
            </p>
          </Panel>

          <Panel>
            <PanelHead title="Deliberately excluded" />
            <ul className="stack" style={{ gap: 8, fontSize: 12.5, color: "var(--muted)" }}>
              <li>Barcodes, names and individual result rows.</li>
              <li>Any cell that could re-identify a participant in a small field.</li>
              <li>"Most first finishes" and record tables, withdrawn by parkrun in 2024.</li>
              <li>Self-reported motivation, unless it comes with a proper instrument.</li>
            </ul>
          </Panel>
        </div>
      </div>

      <Panel style={{ marginTop: 18 }}>
        <PanelHead
          title="What co-varies, before any model"
          sub={`Spearman rank correlation across ${EVENTS.length} events. Weather is the event's multi-year mean, so read this as ecological, not individual.`}
          right={<Chip kind="derived" />}
        />
        <div className="grid grid--3-2">
          <div>
            <Heatmap labels={labels} matrix={matrix.matrix} />
            <Legend
              items={[
                { label: "positive (+0.7 or more)", color: "#2a6a63" },
                { label: "zero", color: "#cfccc4" },
                { label: "negative (−0.7 or more)", color: "#d92b1f" },
              ]}
            />
            <p className="source" style={{ marginTop: 6 }}>
              Spearman ρ, cell colour by sign and |ρ|. Diagonal cells are self-correlation and are not
              informative.
            </p>
          </div>
          <div className="stack" style={{ gap: 14 }}>
            <Note>
              The obvious things are obvious: bigger catchments host bigger fields, hillier courses
              are slower, and deprivation runs the other way from attendance — as the English panel
              finds (Smith et al. 2021). The useful signal is in what does <em>not</em> correlate:
              mean temperature and attendance are almost uncorrelated at event level, because the
              weather effect is a within-event one that the cross-section averages away.
            </Note>
            <div className="grid grid--2">
              <Stat value={rPop.toFixed(2)} label="attendance × catchment" note="Spearman ρ" provenance="derived" />
              <Stat value={`${rClimb > 0 ? "+" : "−"}${Math.abs(rClimb).toFixed(2)}`} label="attendance × climb" note="Spearman ρ" provenance="derived" />
            </div>
            <p className="source">
              Correlation is not identification. Section 04 estimates the weather effect with event
              fixed effects, which is a different object entirely.
            </p>
          </div>
        </div>
      </Panel>
    </Section>
  );
}
