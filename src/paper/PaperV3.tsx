/**
 * The draft v3 paper, built on the design system:
 * 12-column grid, text columns 3-9, margin notes 10-12, sticky rail 1-2.
 * Values: styles/tokens.css. Figures: figures/style.tsx.
 */
import { useEffect, useState, type ReactNode } from "react";

export type FrontCounts = {
  generated: string;
  frame_events: number;
  events_with_history: number;
  saturdays: number;
  finishers: number;
  volunteer_roles: number;
  countries_with_history: number;
  first_date: string | null;
  last_date: string | null;
  weeks_with_both_winners: number;
  complete: boolean;
  note: string;
};

const int = (value: number) => new Intl.NumberFormat("en-GB").format(value);

const date = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
};

function Kicker({ children }: { children: ReactNode }) {
  return <p className="p3-kicker">{children}</p>;
}

function Heading({ number, children, id }: { number: string; children: ReactNode; id: string }) {
  return (
    <h2 className="p3-h2" id={id}>
      <span>{number}</span>
      {children}
    </h2>
  );
}

function Toc({ sections }: { sections: { id: string; label: string }[] }) {
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    const onScroll = () => {
      const height = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(height > 0 ? Math.min(1, window.scrollY / height) : 0);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return (
    <nav className="p3-toc" aria-label="Contents">
      <Kicker>Contents</Kicker>
      <ol>
        {sections.map((section) => (
          <li key={section.id}>
            <a href={`#${section.id}`}>{section.label}</a>
          </li>
        ))}
      </ol>
      <div className="p3-toc__progress" aria-hidden="true">
        <span style={{ width: `${Math.round(progress * 100)}%` }} />
      </div>
    </nav>
  );
}

function Findings({ front }: { front: FrontCounts }) {
  const items: [number, string][] = [
    [front.frame_events, "events in the frame"],
    [front.events_with_history, "events parsed so far"],
    [front.saturdays, "Saturdays held"],
    [front.finishers, "finishers counted"],
  ];
  return (
    <div className="p3-findings">
      {items.map(([value, label]) => (
        <div key={label}>
          <strong>{int(value)}</strong>
          <span>
            {label} · <a href="#status">Status</a>
          </span>
        </div>
      ))}
    </div>
  );
}

function Footer({ front }: { front: FrontCounts }) {
  return (
    <footer className="p3-footer">
      <div className="p3-grid">
        <div className="p3-main">
          <p>
            <strong>parkrun census paper</strong> · draft v3 · built {date(front.generated)}
          </p>
          <p>
            Text and figures © 2026 Jonathan Wei, CC BY-NC-ND 4.0. Event pages read from the
            Internet Archive. Course traces from OpenStreetMap, © OpenStreetMap contributors, ODbL.
            Weather from ERA5, © Copernicus Climate Change Service.
          </p>
        </div>
        <div className="p3-margin">
          <ul>
            <li>
              <a href="#/appendix">Appendix and tables</a>
            </li>
            <li>
              <a href="#/style">Design sheet</a>
            </li>
            <li>
              <a href="https://parkrun-census-paper-48gord.freebuff.site/credits">Quality and validation</a>
            </li>
          </ul>
        </div>
      </div>
    </footer>
  );
}

export function PaperV3({ front }: { front: FrontCounts }) {
  const sections = [
    { id: "summary", label: "Summary" },
    { id: "frame", label: "The frame" },
    { id: "measures", label: "What it measures" },
    { id: "status", label: "Status" },
  ];

  const parsedShare = front.frame_events
    ? Math.round((front.events_with_history / front.frame_events) * 100)
    : 0;

  return (
    <div className="p3">
      <header className="p3-masthead">
        <div className="p3-grid">
          <div className="p3-main">
            <Kicker>Draft v3 · design rebuild on live archive data</Kicker>
            <h1 className="p3-title">
              How weather, daylight, terrain and neighbourhood shape attendance and performance at
              parkrun worldwide across two decades: a secondary open-data analysis
            </h1>
            <p className="p3-standfirst">
              parkrun runs the same free 5 km at thousands of sites every Saturday. The format is
              fixed. The weather, the light, the ground and the place are not.
            </p>
            <p className="p3-byline">
              <strong>Jonathan Wei</strong>
              <span>Draft v3 · {date(front.generated)}</span>
              <span>
                DOI <a href="#status">pending</a>
              </span>
              <span>
                <a href="#/appendix">Data and code</a>
              </span>
            </p>
            <Findings front={front} />
          </div>
        </div>
      </header>

      <div className="p3-grid">
        <div className="p3-rail">
          <Toc sections={sections} />
        </div>
        <section className="p3-abstract p3-main" id="summary">
          <h2>Abstract</h2>
          <div className="p3-abstract__body">
            <div>
              <h3>Background</h3>
              <p>
                parkrun is the largest repeated natural experiment in everyday physical activity:
                thousands of sites, one distance, one format, every Saturday.
              </p>
            </div>
            <div>
              <h3>Aim</h3>
              <p>
                Build the most complete open, de-identified parkrun panel that public archives and
                open data allow, and measure how conditions shape attendance, performance and
                participation.
              </p>
            </div>
            <div>
              <h3>Data</h3>
              <p>
                The backbone is the archived event-history page: one capture lists every Saturday an
                event has held, with finishers, volunteers and the first two finishers. So far{" "}
                {int(front.events_with_history)} of {int(front.frame_events)} events are parsed,
                covering {int(front.saturdays)} Saturdays and {int(front.finishers)} finishers.
              </p>
            </div>
            <div>
              <h3>Status</h3>
              <p>
                This page shows the design and the frame, not effects. A number appears only when
                the file behind it exists.
              </p>
            </div>
          </div>
        </section>

        <section className="p3-section p3-row" id="frame">
          <div className="p3-main">
            <Heading number="1" id="frame-heading">
              The frame
            </Heading>
            <p className="p3-p p3-p--lede">
              The frame holds {int(front.frame_events)} events. An archived history page exists for
              part of it, not all of it, and the crawl is still running.
            </p>
            <p className="p3-p">
              Each history page lists one row per Saturday: finishers, volunteers, and the first
              male and female finisher with their times. That single page is enough to rebuild a
              weekly panel for an event without reading thousands of individual results pages.
            </p>
            <p className="p3-p">
              A missing page is missing, not zero. The panel records the status of every source and
              never fills a gap by inference.
            </p>
            <div className="p3-table__wrap">
              <table className="p3-table">
                <caption>
                  What the archive yields so far. Source: cached event-history pages,{" "}
                  {date(front.generated)}.
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Count</th>
                    <th scope="col" className="p3-num">
                      Value
                    </th>
                    <th scope="col">Level</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Events in the frame</td>
                    <td className="p3-num">{int(front.frame_events)}</td>
                    <td>Between-event</td>
                  </tr>
                  <tr>
                    <td>Events with a parsed history page</td>
                    <td className="p3-num">{int(front.events_with_history)}</td>
                    <td>Between-event</td>
                  </tr>
                  <tr>
                    <td>Saturdays held</td>
                    <td className="p3-num">{int(front.saturdays)}</td>
                    <td>Within-event</td>
                  </tr>
                  <tr>
                    <td>Finishers counted</td>
                    <td className="p3-num">{int(front.finishers)}</td>
                    <td>Within-event</td>
                  </tr>
                  <tr>
                    <td>Weeks with both winners</td>
                    <td className="p3-num">{int(front.weeks_with_both_winners)}</td>
                    <td>Within-event</td>
                  </tr>
                  <tr>
                    <td>Countries with a parsed history</td>
                    <td className="p3-num">{int(front.countries_with_history)}</td>
                    <td>Between-event</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
          <aside className="p3-margin">
            <div className="p3-note">
              <strong>Frame.</strong> The list of parkrun events from the public event index.
              Events are counted once, whatever their status today.
            </div>
          </aside>
        </section>

        <section className="p3-section p3-row" id="measures">
          <div className="p3-main">
            <Heading number="2" id="measures-heading">
              What the census measures
            </Heading>
            <p className="p3-p">
              Four families of conditions sit around the fixed format: weather, light, course and
              place. Each family keeps one colour in every figure, so a reader can follow it across
              the paper.
            </p>
            <p className="p3-p">
              Weather and light are within-event: the same event meets sun, rain and wind on
              different Saturdays. Course and place are between-event: a hill and a town do not
              change from week to week.
            </p>
            <p className="p3-p">
              That split decides the model. A within-event effect is estimated against the
              event&rsquo;s own baseline. A between-event effect needs the places to differ, and is
              reported with the caveat that places also differ in who lives there.
            </p>
          </div>
          <aside className="p3-margin">
            <div className="p3-note">
              <strong>Two levels.</strong> Weather and light change week to week inside one event.
              Course and place differ between events. Every result is labelled with its level.
            </div>
          </aside>
        </section>

        <section className="p3-section p3-row" id="status">
          <div className="p3-main">
            <Heading number="3" id="status-heading">
              Status
            </Heading>
            <div className="p3-callout">
              <p className="p3-callout__label">Limitation</p>
              <p>
                The history crawl is running: {int(front.events_with_history)} of{" "}
                {int(front.frame_events)} events are parsed ({parsedShare}%). No effect is reported
                on this page yet. The published paper stays at version 1 until the panel, the
                analysis and the figures are complete.
              </p>
            </div>
            <p className="p3-p">
              The design is fixed now so that content drops into a settled frame: the same grid, the
              same type scale, the same spacing, and one plotting module for every figure.
            </p>
          </div>
          <aside className="p3-margin">
            <div className="p3-stat">
              <strong>{parsedShare}%</strong>
              <span>of the frame parsed at the last build. This number moves.</span>
            </div>
          </aside>
        </section>
      </div>
      <Footer front={front} />
    </div>
  );
}
