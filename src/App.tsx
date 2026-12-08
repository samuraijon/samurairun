import { Nav } from "./components/Nav";
import { Hero } from "./sections/Hero";
import { Open } from "./sections/Open";
import { Sample } from "./sections/Sample";
import { Archive } from "./sections/Archive";
import { Variables } from "./sections/Variables";
import { Terrain } from "./sections/Terrain";
import { Weather } from "./sections/Weather";
import { People } from "./sections/People";
import { Benchmark } from "./sections/Benchmark";
import { Retention } from "./sections/Retention";
import { Model } from "./sections/Model";
import { Programme } from "./sections/Programme";
import { CORPUS_STATS } from "./lib/corpus";

function Footer() {
  return (
    <footer className="footer">
      <div className="container">
        <div className="footer__grid">
          <div className="footer__col">
            <div className="footer__title">Samurai Run</div>
            <p>
              An independent research platform for the study of free, weekly, mass-participation
              running. Not affiliated with parkrun. The live parkrun site is never requested;
              real figures come from Internet Archive captures, reduced to aggregates only.
            </p>
            <p style={{ marginTop: 10 }}>
              Most charts are computed in the browser from a seeded simulation of{" "}
              {CORPUS_STATS.events} composite events and {CORPUS_STATS.weeks.toLocaleString("en-GB")}{" "}
              event-weeks; the real-data section is computed from archived results pages and ERA5.
              Estimators, not observations, are the contribution.
            </p>
          </div>
          <div className="footer__col">
            <div className="footer__title">The instrument</div>
            <ul>
              <li><a href="#open">Data access</a></li>
              <li><a href="#variables">Variables</a></li>
              <li><a href="#terrain">Course lab</a></li>
              <li><a href="#weather">Weather</a></li>
            </ul>
          </div>
          <div className="footer__col">
            <div className="footer__title">The programme</div>
            <ul>
              <li><a href="#people">People &amp; place</a></li>
              <li><a href="#retention">Retention</a></li>
              <li><a href="#model">Prediction</a></li>
              <li><a href="#programme">Papers &amp; methods</a></li>
            </ul>
          </div>
          <div className="footer__col">
            <div className="footer__title">Colophon</div>
            <p>
              React + Vite, no chart library, no tracking. Weather: ERA5 via Open-Meteo (CC-BY 4.0),
              including the historical joins. Geometry: OpenStreetMap (ODbL) when real courses are joined. Land outlines:
              Natural Earth, public domain. Arrow glyph: Noto Sans Math (OFL 1.1).
            </p>
            <p style={{ marginTop: 8 }} className="mono">
              seed {20260812}
            </p>
          </div>
        </div>
        <div className="footer__base">
          <span>© 2026 Samurai Run</span>
          <span>Real sample + simulated corpus · v0.1</span>
          <span>Made for argument, not for hype</span>
        </div>
      </div>
    </footer>
  );
}

export default function App() {
  return (
    <>
      <Nav />
      <main>
        <Hero />
      <Sample />
        <Archive />
        <Open />
        <Variables />
        <Terrain />
        <Weather />
        <People />
        <Benchmark />
        <Retention />
        <Model />
        <Programme />
      </main>
      <Footer />
    </>
  );
}
