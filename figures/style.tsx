/**
 * The one plotting module. Every static and interactive figure in the paper
 * draws through it, so a change here changes every figure.
 *
 * Tokens: figures/theme.json (mirror of styles/tokens.css).
 * Chart chrome: styles/paper3.css (`.p3-*`), so type and colour come from CSS too.
 */
import type { ReactNode } from "react";
import theme from "./theme.json";

export const T = theme;
export type Family = keyof typeof theme.families;

export function colour(family: Family): string {
  return T.families[family];
}

/** Linear scale from a data domain to a pixel range. */
export function linear(domain: [number, number], range: [number, number]) {
  const [d0, d1] = domain;
  const [r0, r1] = range;
  const span = d1 - d0 || 1;
  return (value: number) => r0 + ((value - d0) / span) * (r1 - r0);
}

/** Round tick values at 1, 2, 2.5 or 5 times a power of ten. */
export function ticks(d0: number, d1: number, count = 5): number[] {
  if (!Number.isFinite(d0) || !Number.isFinite(d1) || d0 === d1) return [d0];
  const raw = (d1 - d0) / count;
  const magnitude = Math.pow(10, Math.floor(Math.log10(Math.abs(raw))));
  const step =
    [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((s) => s >= raw) ?? magnitude * 10;
  const out: number[] = [];
  for (let v = Math.ceil(d0 / step) * step; v <= d1 + step * 1e-9; v += step) {
    out.push(Number(v.toFixed(10)));
  }
  return out;
}

function mix(a: string, b: string, t: number): string {
  const parse = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const [ar, ag, ab] = parse(a);
  const [br, bg, bb] = parse(b);
  const channel = (x: number, y: number) => Math.round(x + (y - x) * t).toString(16).padStart(2, "0");
  return `#${channel(ar, br)}${channel(ag, bg)}${channel(ab, bb)}`;
}

/** Diverging scale centred exactly on zero, symmetric limits. */
export function diverging(value: number, limit: number): string {
  const { negative, mid, positive } = T.scales.diverging;
  const t = Math.min(1, Math.abs(value) / (limit || 1));
  return value < 0 ? mix(mid, negative, t) : mix(mid, positive, t);
}

/** Single-hue sequential ramp, t in 0..1. */
export function sequential(t: number): string {
  const stops = T.scales.sequential;
  const clamped = Math.min(1, Math.max(0, t));
  const scaled = clamped * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(scaled));
  return mix(stops[i], stops[i + 1], scaled - i);
}

export function numberOf(value: number): string {
  return new Intl.NumberFormat("en-GB").format(Math.round(value));
}

export function oneDecimal(value: number): string {
  return value.toFixed(1);
}

export function percent(value: number, digits = 0): string {
  return `${(value * 100).toFixed(digits)}%`;
}

export type PlotGeometry = {
  sx: (value: number) => number;
  sy: (value: number) => number;
  left: number;
  right: number;
  top: number;
  bottom: number;
};

/**
 * A single plot: value-axis gridlines only, no chart border, no minor gridlines,
 * 3-6 ticks per axis, units in the axis titles.
 */
export function Plot({
  x,
  y,
  label,
  xLabel,
  yLabel,
  height = 320,
  xTicks = 5,
  yTicks = 4,
  xFormat = numberOf,
  yFormat = numberOf,
  children,
}: {
  x: [number, number];
  y: [number, number];
  label: string;
  xLabel: string;
  yLabel: string;
  height?: number;
  xTicks?: number;
  yTicks?: number;
  xFormat?: (value: number) => string;
  yFormat?: (value: number) => string;
  children: (geometry: PlotGeometry) => ReactNode;
}) {
  const width = T.figure.width;
  const left = 8;
  const right = width - 8;
  const top = 40;
  const bottom = height - 44;
  const sx = linear(x, [left, right]);
  const sy = linear(y, [bottom, top]);
  const geometry: PlotGeometry = { sx, sy, left, right, top, bottom };
  const yTickValues = ticks(y[0], y[1], yTicks);
  const xTickValues = ticks(x[0], x[1], xTicks);

  return (
    <svg
      className="p3-plot"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={label}
      preserveAspectRatio="xMidYMid meet"
    >
      <text className="p3-axis-title" x={left} y={top - 16}>
        {yLabel}
      </text>
      {yTickValues.map((value) => (
        <g key={`y-${value}`}>
          <line
            className="p3-gridline"
            x1={left}
            x2={right}
            y1={sy(value)}
            y2={sy(value)}
          />
          <text className="p3-tick" x={left} y={sy(value) - 6}>
            {yFormat(value)}
          </text>
        </g>
      ))}
      <line className="p3-axis-line" x1={left} x2={right} y1={bottom} y2={bottom} />
      {xTickValues.map((value) => (
        <g key={`x-${value}`}>
          <line className="p3-axis-tick" x1={sx(value)} x2={sx(value)} y1={bottom} y2={bottom + 5} />
          <text className="p3-tick" x={sx(value)} y={bottom + 22} textAnchor="middle">
            {xFormat(value)}
          </text>
        </g>
      ))}
      <text className="p3-axis-title" x={(left + right) / 2} y={height - 8} textAnchor="middle">
        {xLabel}
      </text>
      {children(geometry)}
    </svg>
  );
}

/** A line mark. Points are [x, y] pairs in data units. */
export function LineMark({
  points,
  family,
  width = T.figure.lineWidth,
  opacity = 1,
  sx,
  sy,
}: {
  points: [number, number][];
  family: Family;
  width?: number;
  opacity?: number;
  sx: (value: number) => number;
  sy: (value: number) => number;
}) {
  if (points.length === 0) return null;
  const d = points
    .map(([px, py], index) => `${index === 0 ? "M" : "L"}${sx(px).toFixed(1)} ${sy(py).toFixed(1)}`)
    .join(" ");
  return (
    <path
      d={d}
      fill="none"
      stroke={colour(family)}
      strokeWidth={width}
      strokeOpacity={opacity}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  );
}

/** A point mark. */
export function Dot({
  cx,
  cy,
  family,
  radius = T.figure.dotRadius,
  opacity = 1,
}: {
  cx: number;
  cy: number;
  family: Family;
  radius?: number;
  opacity?: number;
}) {
  return <circle cx={cx} cy={cy} r={radius} fill={colour(family)} fillOpacity={opacity} />;
}

/** A dashed reference line in mid grey (zero, a mean, a policy date). */
export function Reference({
  y,
  sx,
  sy,
  low,
  high,
  label,
}: {
  y: number;
  sx: (value: number) => number;
  sy: (value: number) => number;
  low: number;
  high: number;
  label?: string;
}) {
  return (
    <g>
      <line
        className="p3-reference"
        x1={sx(low)}
        x2={sx(high)}
        y1={sy(y)}
        y2={sy(y)}
      />
      {label ? (
        <text className="p3-tick" x={sx(high)} y={sy(y) - 6} textAnchor="end">
          {label}
        </text>
      ) : null}
    </g>
  );
}

/** A direct label at the end of a line, in the mark's own colour. */
export function DirectLabel({
  x,
  y,
  text,
  family,
  anchor = "end",
}: {
  x: number;
  y: number;
  text: string;
  family: Family;
  anchor?: "start" | "middle" | "end";
}) {
  return (
    <text className="p3-direct-label" x={x} y={y} textAnchor={anchor} fill={colour(family)}>
      {text}
    </text>
  );
}

/** Panel letter a, b, c: 16 px bold, top-left of the panel, aligned. */
export function PanelLetter({ letter }: { letter: string }) {
  return (
    <text className="p3-panel-letter" x={0} y={14}>
      {letter}
    </text>
  );
}

/** Confidence interval band in the same hue at 20% opacity. */
export function Band({
  low,
  high,
  x0,
  x1,
  family,
  sx,
  sy,
}: {
  low: [number, number][];
  high: [number, number][];
  x0: number;
  x1: number;
  family: Family;
  sx: (value: number) => number;
  sy: (value: number) => number;
}) {
  if (low.length === 0) return null;
  const top = high.map(([px, py], i) => `${i === 0 ? "M" : "L"}${sx(px)} ${sy(py)}`).join(" ");
  const bottom = [...low]
    .reverse()
    .map(([px, py]) => `L${sx(px)} ${sy(py)}`)
    .join(" ");
  return (
    <path
      d={`${top} ${bottom} L${sx(x1)} ${sy(high[high.length - 1][1])}`}
      fill={colour(family)}
      fillOpacity={T.figure.bandOpacity}
      stroke="none"
      data-x0={sx(x0)}
    />
  );
}
