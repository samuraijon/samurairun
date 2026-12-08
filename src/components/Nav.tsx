import { useEffect, useState } from "react";

const LINKS = [
  { id: "sample", label: "Sample" },
  { id: "archive", label: "Archive 2025" },
  { id: "open", label: "Openness" },
  { id: "variables", label: "Variables" },
  { id: "terrain", label: "Terrain" },
  { id: "weather", label: "Weather" },
  { id: "people", label: "People" },
  { id: "benchmark", label: "Benchmark" },
  { id: "retention", label: "Retention" },
  { id: "model", label: "Model" },
  { id: "programme", label: "Programme" },
];

export function Nav() {
  const [scrolled, setScrolled] = useState(false);
  const [progress, setProgress] = useState(0);
  const [active, setActive] = useState("");

  useEffect(() => {
    const onScroll = () => {
      const top = window.scrollY;
      const height = document.documentElement.scrollHeight - window.innerHeight;
      setScrolled(top > 8);
      setProgress(height > 0 ? Math.min(1, top / height) : 0);

      let current = "";
      for (const link of LINKS) {
        const el = document.getElementById(link.id);
        if (el && el.getBoundingClientRect().top <= 140) current = link.id;
      }
      setActive(current);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header className={`nav ${scrolled ? "nav--scrolled" : ""}`}>
      <div className="nav__inner">
        <a className="nav__brand" href="#top" aria-label="Samurai Run, back to top">
          <span className="seal" aria-hidden="true">
            走
          </span>
          Samurai Run
        </a>
        <nav className="nav__links" aria-label="Sections">
          {LINKS.map((l) => (
            <a key={l.id} href={`#${l.id}`} className={active === l.id ? "is-active" : ""}>
              {l.label}
            </a>
          ))}
        </nav>
        <a className="nav__badge" href="#open" title="What is real and what is simulated on this site">
          Real + simulated
        </a>
      </div>
      <div className="nav__progress" style={{ width: `${progress * 100}%` }} />
    </header>
  );
}
