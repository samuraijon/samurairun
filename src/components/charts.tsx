/**
 * Hand-built SVG chart primitives.
 *
 * No chart library: every mark is drawn here so the type, spacing and colour
 * stay under the design system's control, and every value traces back to the
 * corpus at runtime.
 */

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

export const INK = "#1a1815";
export const ACCENT = "#d92b1f";
export const TEAL = "#2a6a63";
export const SAND = "#a8823c";
export const SLATE = "#5d6b78";
export const LIGHT = "#f2f1ee";
export const GRID = "rgba(26,24,21,0.11)";
export const GRID_DARK = "rgba(242,241,238,0.13)";
export const MUTED = "rgba(26,24,21,0.55)";
export const MUTED_DARK = "rgba(242,241,238,0.62)";

const FONT = '11px ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Samurai Arrow", monospace';

/* ------------------------------------------------------------------ *
 * Sizing & scales
 * ------------------------------------------------------------------ */

export function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T | null>(null);
  const [w, setW] = useState(640);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width ?? el.clientWidth;
      if (width > 0) setW(width);
    });
    ro.observe(el);
    setW(el.clientWidth || 640);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

export function niceTicks(min: number, max: number, count = 5): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max) || min === max) return [min];
  const span = max - min;
  const step0 = span / count;
  const mag = Math.pow(10, Math.floor(Math.log10(step0)));
  const norm = step0 / mag;
  const step = (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag;
  const start = Math.ceil(min / step) * step;
  const out: number[] = [];
  for (let v = start; v <= max + step * 1e-6; v += step) out.push(Math.abs(v) < 1e-10 ? 0 : v);
  return out;
}

const scale = (v: number, d0: number, d1: number, r0: number, r1: number) =>
  r0 + ((v - d0) / (d1 - d0 || 1)) * (r1 - r0);

/* ------------------------------------------------------------------ *
 * Tooltip scaffolding
 * ------------------------------------------------------------------ */

function Tooltip({ x, y, children }: { x: number; y: number; children: ReactNode }) {
  return (
    <div
      className="chart-tip"
      style={{ left: x, top: y }}
      role="status"
    >
      {children}
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Scatter
 * ------------------------------------------------------------------ */

export interface Point {
  x: number;
  y: number;
  color?: string;
  r?: number;
  label?: string;
  meta?: string;
}

export function Scatter({
  points,
  xLabel,
  yLabel,
  height = 320,
  xDomain,
  yDomain,
  fit,
  color = INK,
  formatX = (v) => `${v}`,
  formatY = (v) => `${v}`,
  dark = false,
  pointOpacity = 0.6,
  annotation,
}: {
  points: Point[];
  xLabel: string;
  yLabel: string;
  height?: number;
  xDomain?: [number, number];
  yDomain?: [number, number];
  fit?: { slope: number; intercept: number; label?: string };
  color?: string;
  formatX?: (v: number) => string;
  formatY?: (v: number) => string;
  dark?: boolean;
  pointOpacity?: number;
  annotation?: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<{ x: number; y: number; p: Point } | null>(null);
  const m = { t: 16, r: 18, b: 40, l: 52 };
  const w = Math.max(280, width);
  const ih = height - m.t - m.b;

  const xd = xDomain ?? [Math.min(...points.map((p) => p.x)), Math.max(...points.map((p) => p.x))];
  const yd = yDomain ?? [Math.min(...points.map((p) => p.y)), Math.max(...points.map((p) => p.y))];
  const pad = (d: [number, number]) => [d[0] - (d[1] - d[0]) * 0.05, d[1] + (d[1] - d[0]) * 0.05] as [number, number];
  const [x0, x1] = pad(xd);
  const [y0, y1] = pad(yd);
  const xt = niceTicks(x0, x1, 5);
  const yt = niceTicks(y0, y1, 5);
  const axis = dark ? MUTED_DARK : MUTED;
  const grid = dark ? GRID_DARK : GRID;

  return (
    <div className="chart" ref={ref}>
      <svg width={w} height={height} role="img" aria-label={`${yLabel} against ${xLabel}`}>
        {yt.map((t) => (
          <g key={`y${t}`}>
            <line x1={m.l} x2={w - m.r} y1={scale(t, y0, y1, m.t + ih, m.t)} y2={scale(t, y0, y1, m.t + ih, m.t)} stroke={grid} />
            <text x={m.l - 8} y={scale(t, y0, y1, m.t + ih, m.t) + 3} textAnchor="end" fontSize={10} fill={axis} fontFamily={FONT}>
              {formatY(t)}
            </text>
          </g>
        ))}
        {xt.map((t) => (
          <text key={`x${t}`} x={scale(t, x0, x1, m.l, w - m.r)} y={height - 18} textAnchor="middle" fontSize={10} fill={axis} fontFamily={FONT}>
            {formatX(t)}
          </text>
        ))}
        {fit && (
          <line
            x1={scale(x0, x0, x1, m.l, w - m.r)}
            y1={scale(fit.intercept + fit.slope * x0, y0, y1, m.t + ih, m.t)}
            x2={scale(x1, x0, x1, m.l, w - m.r)}
            y2={scale(fit.intercept + fit.slope * x1, y0, y1, m.t + ih, m.t)}
            stroke={ACCENT}
            strokeWidth={1.5}
            opacity={0.85}
          />
        )}
        {points.map((p, i) => {
          const cx = scale(p.x, x0, x1, m.l, w - m.r);
          const cy = scale(p.y, y0, y1, m.t + ih, m.t);
          return (
            <circle
              key={i}
              cx={cx}
              cy={cy}
              r={p.r ?? 2.6}
              fill={p.color ?? color}
              opacity={pointOpacity}
              onPointerEnter={() => setHover({ x: cx, y: cy, p })}
              onPointerLeave={() => setHover(null)}
            />
          );
        })}
        <text x={w - m.r} y={height - 4} textAnchor="end" fontSize={10} fill={axis} fontFamily={FONT}>
          {xLabel}
        </text>
        <text x={m.l} y={m.t - 4} fontSize={10} fill={axis} fontFamily={FONT}>
          {yLabel}
        </text>
      </svg>
      {hover && (
        <Tooltip x={hover.x} y={hover.y}>
          <strong>{hover.p.label ?? "observation"}</strong>
          <span>
            {formatX(hover.p.x)} · {formatY(hover.p.y)}
          </span>
          {hover.p.meta && <em>{hover.p.meta}</em>}
        </Tooltip>
      )}
      {annotation && <p className="chart__annotation">{annotation}</p>}
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Line chart
 * ------------------------------------------------------------------ */

export interface Series {
  name: string;
  color: string;
  points: [number, number][];
  dash?: boolean;
  width?: number;
}

export function LineChart({
  series,
  height = 300,
  yLabel,
  xLabel,
  yDomain,
  xDomain,
  formatY = (v) => `${Math.round(v)}`,
  formatX = (v) => `${Math.round(v)}`,
  band,
  zeroLine = false,
  dark = false,
  legend = true,
  markers,
}: {
  series: Series[];
  height?: number;
  yLabel: string;
  xLabel?: string;
  yDomain?: [number, number];
  xDomain?: [number, number];
  formatY?: (v: number) => string;
  formatX?: (v: number) => string;
  band?: { color: string; upper: [number, number][]; lower: [number, number][] };
  zeroLine?: boolean;
  dark?: boolean;
  legend?: boolean;
  markers?: { x: number; label: string }[];
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<{ x: number; y: number; label: string } | null>(null);
  const m = { t: 18, r: 16, b: 34, l: 50 };
  const w = Math.max(280, width);
  const ih = height - m.t - m.b;

  const all = series.flatMap((s) => s.points);
  const xd = xDomain ?? [Math.min(...all.map((p) => p[0])), Math.max(...all.map((p) => p[0]))];
  const yd =
    yDomain ?? [
      Math.min(...all.map((p) => p[1]), ...(band ? band.lower.map((p) => p[1]) : [])),
      Math.max(...all.map((p) => p[1]), ...(band ? band.upper.map((p) => p[1]) : [])),
    ];
  const padY = (yd[1] - yd[0]) * 0.08;
  const y0 = yd[0] - padY;
  const y1 = yd[1] + padY;
  const xt = niceTicks(xd[0], xd[1], w < 480 ? 4 : 6);
  const yt = niceTicks(y0, y1, 5);
  const axis = dark ? MUTED_DARK : MUTED;
  const grid = dark ? GRID_DARK : GRID;

  const path = (pts: [number, number][]) =>
    pts
      .map((p, i) => `${i === 0 ? "M" : "L"}${scale(p[0], xd[0], xd[1], m.l, w - m.r).toFixed(1)} ${scale(p[1], y0, y1, m.t + ih, m.t).toFixed(1)}`)
      .join("");

  return (
    <div className="chart" ref={ref}>
      <svg width={w} height={height} role="img" aria-label={yLabel}>
        {yt.map((t) => (
          <g key={t}>
            <line x1={m.l} x2={w - m.r} y1={scale(t, y0, y1, m.t + ih, m.t)} y2={scale(t, y0, y1, m.t + ih, m.t)} stroke={grid} />
            <text x={m.l - 8} y={scale(t, y0, y1, m.t + ih, m.t) + 3} textAnchor="end" fontSize={10} fill={axis} fontFamily={FONT}>
              {formatY(t)}
            </text>
          </g>
        ))}
        {xt.map((t) => (
          <text key={t} x={scale(t, xd[0], xd[1], m.l, w - m.r)} y={height - 16} textAnchor="middle" fontSize={10} fill={axis} fontFamily={FONT}>
            {formatX(t)}
          </text>
        ))}
        {zeroLine && y0 < 0 && y1 > 0 && (
          <line x1={m.l} x2={w - m.r} y1={scale(0, y0, y1, m.t + ih, m.t)} y2={scale(0, y0, y1, m.t + ih, m.t)} stroke={axis} strokeDasharray="2 3" />
        )}
        {markers?.map((mk, i) => {
          const px = scale(mk.x, xd[0], xd[1], m.l, w - m.r);
          const flip = px > w - 72;
          return (
            <g key={mk.label}>
              <line
                x1={px}
                x2={px}
                y1={m.t}
                y2={m.t + ih}
                stroke={axis}
                strokeDasharray="3 4"
                opacity={0.55}
              />
              <text
                x={px + (flip ? -4 : 4)}
                y={m.t + 9 + (i % 2) * 11}
                textAnchor={flip ? "end" : "start"}
                fontSize={9}
                fill={axis}
                fontFamily={FONT}
              >
                {mk.label}
              </text>
            </g>
          );
        })}
        {band && (
          <path
            d={`${path(band.upper)}L${band.lower
              .slice()
              .reverse()
              .map((p) => `${scale(p[0], xd[0], xd[1], m.l, w - m.r).toFixed(1)} ${scale(p[1], y0, y1, m.t + ih, m.t).toFixed(1)}`)
              .join("L")}Z`}
            fill={band.color}
            opacity={0.22}
            stroke="none"
          />
        )}
        {series.map((s, si) => (
          <path
            key={`${s.name}-${si}`}
            d={path(s.points)}
            fill="none"
            stroke={s.color}
            strokeWidth={s.width ?? 1.9}
            strokeDasharray={s.dash ? "4 3" : undefined}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ))}
        {xt.map((t) => (
          <rect
            key={`h${t}`}
            x={scale(t, xd[0], xd[1], m.l, w - m.r) - 12}
            y={m.t}
            width={24}
            height={ih}
            fill="transparent"
            onPointerEnter={() => {
              const nearest = series
                .map((s) => {
                  const p = s.points.reduce<[number, number] | null>((best, q) => {
                    if (!best) return q;
                    return Math.abs(q[0] - t) < Math.abs(best[0] - t) ? q : best;
                  }, null);
                  return p ? `${s.name} ${formatY(p[1])}` : s.name;
                })
                .join(" · ");
              setHover({ x: scale(t, xd[0], xd[1], m.l, w - m.r), y: m.t + 8, label: `${formatX(t)} — ${nearest}` });
            }}
            onPointerLeave={() => setHover(null)}
          />
        ))}
      </svg>
      {hover && (
        <Tooltip x={hover.x} y={hover.y}>
          <strong>{hover.label}</strong>
        </Tooltip>
      )}
      {legend && series.length > 1 && (
        <ul className="legend">
          {series.map((s) => (
            <li key={s.name}>
              <span className="legend__swatch" style={{ background: s.color }} />
              {s.name}
            </li>
          ))}
        </ul>
      )}
      {xLabel && <p className="chart__axis-note">{xLabel}</p>}
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Bars
 * ------------------------------------------------------------------ */

export function Bars({
  data,
  height,
  formatValue = (v) => `${Math.round(v)}`,
  color = INK,
  dark = false,
  highlight,
  max,
  unit,
}: {
  data: { label: string; value: number; color?: string; note?: string }[];
  height?: number;
  formatValue?: (v: number) => string;
  color?: string;
  dark?: boolean;
  highlight?: string;
  max?: number;
  unit?: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const rows = data.length;
  const rowH = 26;
  const h = height ?? rows * rowH + 16;
  const labelW = Math.min(150, Math.max(84, width * 0.32));
  const m = { t: 8, r: 64, b: 8, l: labelW };
  const w = Math.max(260, width);
  const iw = Math.max(40, w - m.l - m.r);
  const vmax = max ?? Math.max(...data.map((d) => d.value), 1);
  const axis = dark ? MUTED_DARK : MUTED;

  return (
    <div className="chart" ref={ref}>
      <svg width={w} height={h} role="img" aria-label="bar chart">
        {data.map((d, i) => {
          const y = m.t + i * rowH;
          const bw = Math.max(2, (d.value / vmax) * iw);
          const active = !highlight || highlight === d.label;
          return (
            <g key={d.label} opacity={active ? 1 : 0.35}>
              <text x={m.l - 10} y={y + 15} textAnchor="end" fontSize={10.5} fill={axis} fontFamily={FONT}>
                {d.label}
              </text>
              <rect x={m.l} y={y + 5} width={iw} height={10} fill={dark ? "rgba(242,241,238,0.06)" : "rgba(26,24,21,0.05)"} rx={2} />
              <rect x={m.l} y={y + 5} width={bw} height={10} fill={d.color ?? color} rx={2} />
              <text x={m.l + iw + 8} y={y + 14} fontSize={10.5} fill={axis} fontFamily={FONT}>
                {formatValue(d.value)}
                {unit ? ` ${unit}` : ""}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Heatmap
 * ------------------------------------------------------------------ */

export function Heatmap({
  labels,
  matrix,
  dark = false,
  height,
}: {
  labels: string[];
  matrix: number[][];
  dark?: boolean;
  height?: number;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const n = labels.length;
  const labelW = Math.min(120, Math.max(72, width * 0.26));
  const w = Math.max(320, width);
  const cell = Math.max(14, Math.min(46, (w - labelW - 8) / n));
  // On narrow charts, 52-degree column labels overlap each other. Stand them
  // upright in their own column instead and give the top the space they need.
  const vertical = w < 520;
  const topPad = vertical ? 42 : 64;
  const h = height ?? n * cell + topPad;
  const [hover, setHover] = useState<{ x: number; y: number; a: string; b: string; v: number } | null>(null);
  const axis = dark ? MUTED_DARK : MUTED;

  const colour = (v: number) => {
    const a = Math.min(1, Math.abs(v) / 0.7);
    if (v >= 0) return `rgba(42,106,99,${0.08 + a * 0.82})`;
    return `rgba(217,43,31,${0.08 + a * 0.82})`;
  };

  return (
    <div className="chart" ref={ref}>
      <svg width={w} height={h} role="img" aria-label="correlation matrix">
        {labels.map((l, i) => (
          <text key={l} x={labelW - 8} y={topPad + i * cell + cell / 2 + 3} textAnchor="end" fontSize={9.5} fill={axis} fontFamily={FONT}>
            {l}
          </text>
        ))}
        {labels.map((l, j) => {
          const cx = labelW + j * cell + cell / 2;
          if (vertical) {
            return (
              <text key={`${l}-top`} x={cx} y={topPad - 12} textAnchor="middle" fontSize={9} fill={axis} fontFamily={FONT}>
                {j + 1}
              </text>
            );
          }
          const top = 52;
          return (
            <text
              key={`${l}-top`}
              x={cx}
              y={top}
              textAnchor="start"
              fontSize={9}
              fill={axis}
              fontFamily={FONT}
              transform={`rotate(-52 ${cx} ${top})`}
            >
              {l}
            </text>
          );
        })}
        {matrix.map((row, i) =>
          row.map((v, j) => (
            <rect
              key={`${i}-${j}`}
              x={labelW + j * cell}
              y={topPad + i * cell}
              width={cell - 1.5}
              height={cell - 1.5}
              fill={colour(v)}
              onPointerEnter={() => setHover({ x: labelW + j * cell + cell / 2, y: topPad + i * cell, a: labels[i], b: labels[j], v })}
              onPointerLeave={() => setHover(null)}
            />
          )),
        )}
      </svg>
      {vertical && (
        <ol className="heat-key">
          {labels.map((l, i) => (
            <li key={l}>
              <span>{i + 1}</span>
              {l}
            </li>
          ))}
        </ol>
      )}
      {hover && (
        <Tooltip x={hover.x} y={hover.y}>
          <strong>
            {hover.a} × {hover.b}
          </strong>
          <span>ρ = {hover.v.toFixed(2)}</span>
        </Tooltip>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Forest plot
 * ------------------------------------------------------------------ */

export function Forest({
  rows,
  unit,
  height,
  dark = false,
  zero = 0,
}: {
  rows: { label: string; estimate: number; lo: number; hi: number; note?: string }[];
  unit: string;
  height?: number;
  dark?: boolean;
  zero?: number;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  // Below 430px a right-aligned label column eats the plot. Stack the label
  // above each row instead and give the interval lines the full width.
  const narrow = width < 430;
  const rowH = narrow ? 48 : 34;
  const h = height ?? rows.length * rowH + (narrow ? 56 : 48);
  const labelW = narrow ? 6 : Math.min(210, Math.max(120, width * 0.4));
  const rightPad = narrow ? 40 : 52;
  const labelFont = narrow ? 10 : 10.5;
  const w = Math.max(300, width);
  const plotX0 = labelW;
  const plotX1 = Math.max(plotX0 + 40, w - rightPad);
  const lo = Math.min(...rows.map((r) => r.lo), zero);
  const hi = Math.max(...rows.map((r) => r.hi), zero);
  const pad = (hi - lo) * 0.12;
  const x0 = lo - pad;
  const x1 = hi + pad;
  const axis = dark ? MUTED_DARK : MUTED;
  const grid = dark ? GRID_DARK : GRID;
  const ticks = niceTicks(x0, x1, narrow ? 3 : 4);

  return (
    <div className="chart" ref={ref}>
      <svg width={w} height={h} role="img" aria-label="effect estimates with intervals">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={scale(t, x0, x1, plotX0, plotX1)} x2={scale(t, x0, x1, plotX0, plotX1)} y1={8} y2={h - 26} stroke={grid} />
            <text x={scale(t, x0, x1, plotX0, plotX1)} y={h - 10} textAnchor="middle" fontSize={9.5} fill={axis} fontFamily={FONT}>
              {t.toFixed(Math.abs(t) < 10 ? 1 : 0)}
            </text>
          </g>
        ))}
        <line x1={scale(zero, x0, x1, plotX0, plotX1)} x2={scale(zero, x0, x1, plotX0, plotX1)} y1={4} y2={h - 26} stroke={axis} strokeDasharray="3 3" />
        {rows.map((r, i) => {
          const y = (narrow ? 32 : 22) + i * rowH;
          return (
            <g key={r.label}>
              <text
                x={narrow ? 6 : labelW - 10}
                y={narrow ? y - 12 : y + 3}
                textAnchor={narrow ? "start" : "end"}
                fontSize={labelFont}
                fill={axis}
                fontFamily={FONT}
              >
                {r.label}
              </text>
              <line
                x1={scale(r.lo, x0, x1, plotX0, plotX1)}
                x2={scale(r.hi, x0, x1, plotX0, plotX1)}
                y1={y}
                y2={y}
                stroke={r.estimate >= zero ? TEAL : ACCENT}
                strokeWidth={1.5}
              />
              <circle cx={scale(r.estimate, x0, x1, plotX0, plotX1)} cy={y} r={3.4} fill={r.estimate >= zero ? TEAL : ACCENT} />
              <text x={w - rightPad + 6} y={y + 3} fontSize={9.5} fill={axis} fontFamily={FONT}>
                {r.estimate > 0 ? "+" : ""}
                {r.estimate.toFixed(1)}
              </text>
            </g>
          );
        })}
        <text x={narrow ? 6 : labelW - 10} y={h - 26} textAnchor={narrow ? "start" : "end"} fontSize={labelFont} fill={axis} fontFamily={FONT}>
          {unit}
        </text>
      </svg>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Kaplan–Meier
 * ------------------------------------------------------------------ */

export function Survival({
  groups,
  height = 320,
  xMax = 104,
  dark = false,
  yLabel = "Still participating",
}: {
  groups: { label: string; color: string; curve: { t: number[]; s: number[]; lo: number[]; hi: number[] } }[];
  height?: number;
  xMax?: number;
  dark?: boolean;
  yLabel?: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<{ x: number; y: number; label: string } | null>(null);
  const m = { t: 16, r: 16, b: 38, l: 50 };
  const w = Math.max(300, width);
  const iw = w - m.l - m.r;
  const ih = height - m.t - m.b;
  const axis = dark ? MUTED_DARK : MUTED;
  const grid = dark ? GRID_DARK : GRID;

  const stepPath = (t: number[], s: number[]) => {
    let d = `M${m.l} ${m.t}`;
    for (let i = 1; i < t.length; i++) {
      const x = scale(t[i], 0, xMax, m.l, w - m.r);
      const yPrev = scale(s[i - 1], 0, 1, m.t + ih, m.t);
      const y = scale(s[i], 0, 1, m.t + ih, m.t);
      d += `L${x.toFixed(1)} ${yPrev.toFixed(1)}L${x.toFixed(1)} ${y.toFixed(1)}`;
    }
    d += `L${w - m.r} ${scale(s[s.length - 1], 0, 1, m.t + ih, m.t)}`;
    return d;
  };

  return (
    <div className="chart" ref={ref}>
      <svg width={w} height={height} role="img" aria-label="Kaplan–Meier survival curves">
        {[0, 0.25, 0.5, 0.75, 1].map((t) => (
          <g key={t}>
            <line x1={m.l} x2={w - m.r} y1={scale(t, 0, 1, m.t + ih, m.t)} y2={scale(t, 0, 1, m.t + ih, m.t)} stroke={grid} />
            <text x={m.l - 8} y={scale(t, 0, 1, m.t + ih, m.t) + 3} textAnchor="end" fontSize={10} fill={axis} fontFamily={FONT}>
              {Math.round(t * 100)}%
            </text>
          </g>
        ))}
        {[0, 13, 26, 52, 78, 104].filter((t) => t <= xMax).map((t) => (
          <text key={t} x={scale(t, 0, xMax, m.l, w - m.r)} y={height - 16} textAnchor="middle" fontSize={10} fill={axis} fontFamily={FONT}>
            {t === 0 ? "0" : `${t}w`}
          </text>
        ))}
        {groups.map((g) => (
          <g key={g.label}>
            <path
              d={`${stepPath(g.curve.t, g.curve.lo)}L${w - m.r} ${scale(g.curve.lo[0], 0, 1, m.t + ih, m.t)}`}
              fill="none"
              stroke={g.color}
              strokeWidth={1}
              opacity={0.28}
              strokeDasharray="2 3"
            />
            <path d={stepPath(g.curve.t, g.curve.s)} fill="none" stroke={g.color} strokeWidth={2} />
          </g>
        ))}
        <text x={m.l} y={m.t - 2} fontSize={10} fill={axis} fontFamily={FONT}>
          {yLabel}
        </text>
        <rect
          x={m.l}
          y={m.t}
          width={iw}
          height={ih}
          fill="transparent"
          onPointerMove={(e) => {
            const box = (e.target as SVGRectElement).ownerSVGElement!.getBoundingClientRect();
            const px = e.clientX - box.left;
            const week = ((px - m.l) / iw) * xMax;
            if (week < 0 || week > xMax) return;
            const parts = groups.map((g) => {
              let s = 1;
              for (let i = 0; i < g.curve.t.length; i++) if (g.curve.t[i] <= week) s = g.curve.s[i];
              return `${g.label} ${(s * 100).toFixed(0)}%`;
            });
            setHover({ x: px, y: m.t + 6, label: `week ${week.toFixed(0)} — ${parts.join(" · ")}` });
          }}
          onPointerLeave={() => setHover(null)}
        />
      </svg>
      {hover && (
        <Tooltip x={hover.x} y={hover.y}>
          <strong>{hover.label}</strong>
        </Tooltip>
      )}
      <ul className="legend">
        {groups.map((g) => (
          <li key={g.label}>
            <span className="legend__swatch" style={{ background: g.color }} />
            {g.label}
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Ridgeline
 * ------------------------------------------------------------------ */

export function Ridge({
  rows,
  height,
  xLabel,
  formatX = (v) => `${Math.round(v)}`,
  dark = false,
}: {
  rows: { label: string; values: number[]; color: string }[];
  height?: number;
  xLabel: string;
  formatX?: (v: number) => string;
  dark?: boolean;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const w = Math.max(300, width);
  const labelW = 88;
  const rowH = 44;
  const h = height ?? rows.length * rowH + 36;
  const axis = dark ? MUTED_DARK : MUTED;
  const all = rows.flatMap((r) => r.values);
  const min = Math.min(...all);
  const max = Math.max(...all);
  const gridN = 120;
  const densities = useMemo(() => {
    return rows.map((r) => {
      const n = r.values.length;
      const mean = r.values.reduce((a, b) => a + b, 0) / n;
      const sd = Math.sqrt(r.values.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, n - 1));
      const bw = 1.06 * sd * Math.pow(n, -0.2);
      return Array.from({ length: gridN }, (_, i) => {
        const x = min + ((max - min) * i) / (gridN - 1);
        let acc = 0;
        for (let j = 0; j < n; j++) acc += Math.exp(-0.5 * ((x - r.values[j]) / bw) ** 2);
        return { x, d: acc / (n * bw * Math.sqrt(2 * Math.PI)) };
      });
    });
  }, [rows, min, max]);
  const dmax = Math.max(...densities.map((d) => Math.max(...d.map((p) => p.d))));

  return (
    <div className="chart" ref={ref}>
      <svg width={w} height={h} role="img" aria-label="distribution by group">
        {rows.map((r, ri) => {
          const base = 24 + ri * rowH + rowH * 0.55;
          const d = densities[ri]
            .map((p, i) => {
              const x = labelW + ((p.x - min) / (max - min || 1)) * (w - labelW - 16);
              const y = base - (p.d / dmax) * rowH * 0.85;
              return `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
            })
            .join("");
          return (
            <g key={r.label}>
              <text x={labelW - 8} y={base - 4} textAnchor="end" fontSize={10} fill={axis} fontFamily={FONT}>
                {r.label}
              </text>
              <path d={`${d}L${w - 16} ${base}L${labelW} ${base}Z`} fill={r.color} opacity={0.2} />
              <path d={d} fill="none" stroke={r.color} strokeWidth={1.4} />
              <line x1={labelW} x2={w - 16} y1={base} y2={base} stroke={dark ? GRID_DARK : GRID} />
            </g>
          );
        })}
        <text x={labelW} y={h - 8} fontSize={9.5} fill={axis} fontFamily={FONT}>
          {formatX(min)}
        </text>
        <text x={w - 16} y={h - 8} textAnchor="end" fontSize={9.5} fill={axis} fontFamily={FONT}>
          {formatX(max)} · {xLabel}
        </text>
      </svg>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Candles (monthly OHLC on an index)
 * ------------------------------------------------------------------ */

export function Candles({
  data,
  height = 300,
  dark = false,
  yLabel,
}: {
  data: { label: string; open: number; high: number; low: number; close: number }[];
  height?: number;
  dark?: boolean;
  yLabel: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const m = { t: 16, r: 14, b: 34, l: 48 };
  const w = Math.max(320, width);
  const iw = w - m.l - m.r;
  const ih = height - m.t - m.b;
  const axis = dark ? MUTED_DARK : MUTED;
  const grid = dark ? GRID_DARK : GRID;
  const lo = Math.min(...data.map((d) => d.low));
  const hi = Math.max(...data.map((d) => d.high));
  const pad = (hi - lo) * 0.08;
  const cw = iw / data.length;
  const ticks = niceTicks(lo - pad, hi + pad, 5);

  return (
    <div className="chart" ref={ref}>
      <svg width={w} height={height} role="img" aria-label={yLabel}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={m.l} x2={w - m.r} y1={scale(t, lo - pad, hi + pad, m.t + ih, m.t)} y2={scale(t, lo - pad, hi + pad, m.t + ih, m.t)} stroke={grid} />
            <text x={m.l - 8} y={scale(t, lo - pad, hi + pad, m.t + ih, m.t) + 3} textAnchor="end" fontSize={10} fill={axis} fontFamily={FONT}>
              {t.toFixed(0)}
            </text>
          </g>
        ))}
        {data.map((d, i) => {
          const x = m.l + i * cw + cw / 2;
          const up = d.close >= d.open;
          const col = up ? TEAL : ACCENT;
          const bodyTop = scale(Math.max(d.open, d.close), lo - pad, hi + pad, m.t + ih, m.t);
          const bodyBottom = scale(Math.min(d.open, d.close), lo - pad, hi + pad, m.t + ih, m.t);
          return (
            <g key={d.label}>
              <line x1={x} x2={x} y1={scale(d.high, lo - pad, hi + pad, m.t + ih, m.t)} y2={scale(d.low, lo - pad, hi + pad, m.t + ih, m.t)} stroke={col} strokeWidth={1} />
              <rect x={x - Math.max(1.5, cw * 0.26)} y={bodyTop} width={Math.max(3, cw * 0.52)} height={Math.max(1.5, bodyBottom - bodyTop)} fill={col} opacity={0.85} />
            </g>
          );
        })}
        {data
          .filter((_, i) => i % Math.ceil(data.length / 6) === 0)
          .map((d, i) => {
            const idx = data.indexOf(d);
            return (
              <text key={`${d.label}-${i}`} x={m.l + idx * cw + cw / 2} y={height - 14} textAnchor="middle" fontSize={9.5} fill={axis} fontFamily={FONT}>
                {d.label}
              </text>
            );
          })}
      </svg>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * World map
 * ------------------------------------------------------------------ */

export function WorldMap({
  points,
  path,
  height = 380,
  dark = true,
}: {
  points: { lon: number; lat: number; r: number; color: string; label: string; meta?: string; count?: number }[];
  path: string;
  height?: number;
  dark?: boolean;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<{ x: number; y: number; label: string; meta?: string } | null>(null);
  const w = Math.max(320, width);
  const stroke = dark ? "rgba(242,241,238,0.18)" : "rgba(26,24,21,0.18)";
  const fill = dark ? "rgba(242,241,238,0.055)" : "rgba(26,24,21,0.045)";
  const px = (lon: number) => ((lon + 180) / 360) * w;
  const py = (lat: number) => ((80 - lat) / 140) * height;

  return (
    <div className="chart chart--map" ref={ref}>
      <svg width={w} height={height} role="img" aria-label="World map of event locations">
        <rect x={0} y={0} width={w} height={height} fill="none" />
        {[0, 60, 120, 180, 240, 300, 360].map((lon) => (
          <line key={lon} x1={px(lon - 180)} x2={px(lon - 180)} y1={0} y2={height} stroke={dark ? GRID_DARK : GRID} opacity={0.5} />
        ))}
        {[-40, -20, 0, 20, 40, 60].map((lat) => (
          <line key={lat} x1={0} x2={w} y1={py(lat)} y2={py(lat)} stroke={dark ? GRID_DARK : GRID} opacity={0.5} />
        ))}
        <g transform={`scale(${w / 360}, ${height / 140})`}>
          <path d={path} fill={fill} stroke={stroke} strokeWidth={0.35} vectorEffect="non-scaling-stroke" />
        </g>
        {points.map((p, i) => (
          <g
            key={`${p.label}-${i}`}
            onPointerEnter={(e) => {
              const target = e.currentTarget as SVGGElement;
              const box = target.ownerSVGElement!.getBoundingClientRect();
              setHover({ x: e.clientX - box.left, y: e.clientY - box.top, label: p.label, meta: p.meta });
            }}
            onPointerLeave={() => setHover(null)}
          >
            <circle
              cx={px(p.lon)}
              cy={py(p.lat)}
              r={p.count && p.count > 1 ? p.r + 3 : p.r}
              fill={p.color}
              fillOpacity={0.72}
              stroke={dark ? "rgba(10,10,10,0.5)" : "none"}
              strokeWidth={0.5}
            />
            {p.count && p.count > 1 && (
              <text x={px(p.lon)} y={py(p.lat) + 3.2} textAnchor="middle" fontSize={8.5} fontWeight={600} fill="#fff" fontFamily={FONT}>
                {p.count}
              </text>
            )}
          </g>
        ))}
      </svg>
      {hover && (
        <Tooltip x={hover.x} y={hover.y}>
          <strong>{hover.label}</strong>
          {hover.meta && <span>{hover.meta}</span>}
        </Tooltip>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Elevation profile
 * ------------------------------------------------------------------ */

export function Elevation({
  values,
  height = 130,
  color = TEAL,
  dark = false,
  label,
}: {
  values: number[];
  height?: number;
  color?: string;
  dark?: boolean;
  label?: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const w = Math.max(240, width);
  const max = Math.max(...values, 1);
  const pts = values.map((v, i) => {
    const x = (i / (values.length - 1)) * w;
    const y = height - 18 - (v / max) * (height - 30);
    return `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
  });
  const axis = dark ? MUTED_DARK : MUTED;
  return (
    <div className="chart" ref={ref}>
      <svg width={w} height={height} role="img" aria-label={label ?? "elevation profile"}>
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} x1={0} x2={w} y1={height - 18 - f * (height - 30)} y2={height - 18 - f * (height - 30)} stroke={dark ? GRID_DARK : GRID} />
        ))}
        <path d={`${pts.join("")}L${w} ${height - 18}L0 ${height - 18}Z`} fill={color} opacity={0.16} />
        <path d={pts.join("")} fill="none" stroke={color} strokeWidth={1.5} />
        <text x={0} y={height - 4} fontSize={9} fill={axis} fontFamily={FONT}>
          0 km
        </text>
        <text x={w} y={height - 4} textAnchor="end" fontSize={9} fill={axis} fontFamily={FONT}>
          5 km · max {Math.round(max)} m
        </text>
      </svg>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Sparkline
 * ------------------------------------------------------------------ */

export function Sparkline({
  values,
  color = ACCENT,
  height = 34,
  width = 110,
  fill = true,
}: {
  values: number[];
  color?: string;
  height?: number;
  width?: number;
  fill?: boolean;
}) {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const pts = values.map((v, i) => {
    const x = (i / Math.max(1, values.length - 1)) * width;
    const y = height - 3 - ((v - min) / (max - min || 1)) * (height - 6);
    return `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
  });
  return (
    <svg width={width} height={height} aria-hidden="true" className="sparkline">
      {fill && <path d={`${pts.join("")}L${width} ${height}L0 ${height}Z`} fill={color} opacity={0.12} />}
      <path d={pts.join("")} fill="none" stroke={color} strokeWidth={1.4} />
    </svg>
  );
}

/* ------------------------------------------------------------------ *
 * Legend
 * ------------------------------------------------------------------ */

export function Legend({ items }: { items: { label: string; color: string; dash?: boolean }[] }) {
  return (
    <ul className="legend">
      {items.map((i) => (
        <li key={i.label}>
          <span className="legend__swatch" style={{ background: i.color }} />
          {i.label}
        </li>
      ))}
    </ul>
  );
}
