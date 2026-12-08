import { Chip, Stat } from "../components/ui";
import { Sparkline, ACCENT, TEAL } from "../components/charts";
import { weeklyAggregate } from "../lib/corpus";

/** Procedural contour lines: a topographic field, not a picture of anywhere. */
function contours(): string[] {
  const paths: string[] = [];
  for (let ring = 0; ring < 26; ring++) {
    const base = 42 + ring * 27;
    const pts: string[] = [];
    const steps = 150;
    for (let i = 0; i <= steps; i++) {
      const th = (i / steps) * Math.PI * 2;
      const r =
        base *
        (1 +
          0.16 * Math.sin(3 * th + ring * 0.22) +
          0.07 * Math.sin(5 * th - ring * 0.14) +
          0.035 * Math.sin(9 * th + ring * 0.4));
      const x = 760 + Math.cos(th) * r * 1.28 - ring * 3.4;
      const y = 330 + Math.sin(th) * r * 0.9 + ring * 1.6;
      pts.push(`${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`);
    }
    paths.push(`${pts.join("")}Z`);
  }
  return paths;
}

const CONTOURS = contours();

export function Hero() {
  const weekly = weeklyAggregate();
  const recent = weekly.slice(-104).map((w) => w.fin);

  return (
    <section className="hero" id="top">
      <div className="hero__grid" aria-hidden="true" />
      <svg
        className="hero__topo"
        viewBox="0 0 1200 800"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        {CONTOURS.map((d, i) => (
          <path
            key={i}
            d={d}
            fill="none"
            stroke={i % 7 === 0 ? "rgba(217,43,31,0.28)" : "rgba(26,24,21,0.16)"}
            strokeWidth={i % 7 === 0 ? 0.9 : 0.6}
          />
        ))}
        <path
          d="M120 620C300 560 360 430 520 400s250-40 380-160 190-120 280-130"
          fill="none"
          stroke="#d92b1f"
          strokeWidth="1.4"
          strokeDasharray="1 5"
          strokeLinecap="round"
          opacity="0.8"
        />
        <circle cx="520" cy="400" r="3.4" fill="#d92b1f" />
      </svg>

      <div className="hero__inner">
        <div className="hero__kicker">
          <span className="rule" />
          parkrun observatory
          <span className="rule" />
          <span>est. 2026</span>
        </div>

        <h1 className="hero__title">
          <span>Samurai</span>
          <span className="line2">Run</span>
        </h1>

        <div className="hero__bottom">
          <div>
            <p className="hero__claim">
              A free five-kilometre time trial, repeated every Saturday for twenty years, in
              thousands of parks. <em>The natural experiment is already running.</em> This is the
              instrument for reading it.
            </p>
            <div className="hero__scroll">
              <span className="line" />
              Scroll to the data
            </div>
          </div>

          <div>
            <div className="hero__stats">
              <Stat value="2,800+" label="events" note="23 countries" provenance="measured" />
              <Stat value="450k" label="per weekend" note="avg. participation" provenance="measured" />
              <Stat value="12m" label="registrations" note="since 2004" provenance="measured" />
            </div>
            <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 16, marginTop: 18 }}>
              <div>
                <div className="mono" style={{ fontSize: 9.5, letterSpacing: "0.12em", color: "var(--muted-2)", textTransform: "uppercase" }}>
                  simulated panel · weekly finishers
                </div>
                <Sparkline values={recent} color={ACCENT} width={150} height={30} />
              </div>
              <div>
                <div className="mono" style={{ fontSize: 9.5, letterSpacing: "0.12em", color: "var(--muted-2)", textTransform: "uppercase" }}>
                  mean finish time
                </div>
                <Sparkline values={weekly.slice(-104).map((w) => w.meanS)} color={TEAL} width={110} height={30} />
              </div>
            </div>
            <p className="source" style={{ marginTop: 10 }}>
              Scale figures: parkrun Global Annual Report 2025/26. Sparklines: this site's simulated
              corpus, shown to demonstrate the instrument. <Chip kind="simulated" />
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
