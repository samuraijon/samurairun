/** Presentation helpers. British English, tabular where it matters. */

export const fmtInt = (n: number): string => Math.round(n).toLocaleString("en-GB");

export const fmtCompact = (n: number): string => {
  const abs = Math.abs(n);
  if (abs >= 1e9) return `${(n / 1e9).toFixed(1)}bn`;
  if (abs >= 1e6) return `${(n / 1e6).toFixed(abs >= 1e7 ? 0 : 1)}m`;
  if (abs >= 1e4) return `${(n / 1e3).toFixed(0)}k`;
  if (abs >= 1e3) return `${(n / 1e3).toFixed(1)}k`;
  return `${Math.round(n)}`;
};

export const fmtPct = (n: number, digits = 1): string => `${n > 0 ? "+" : ""}${n.toFixed(digits)}%`;

export const fmtPctPlain = (n: number, digits = 1): string => `${n.toFixed(digits)}%`;

export const fmtSigned = (n: number, digits = 0): string => `${n > 0 ? "+" : ""}${n.toFixed(digits)}`;

export const fmtClock = (seconds: number): string => {
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${m}:${String(sec).padStart(2, "0")}`;
};

export const fmtP = (p: number): string => {
  if (!Number.isFinite(p)) return "—";
  if (p < 0.0001) return "<0.0001";
  if (p < 0.001) return p.toFixed(4);
  return p.toFixed(3);
};

export const fmtNum = (n: number, digits = 1): string =>
  n.toLocaleString("en-GB", { minimumFractionDigits: digits, maximumFractionDigits: digits });

export const fmtDate = (iso: string): string => {
  const d = new Date(`${iso}T00:00:00Z`);
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
};

export const fmtMonth = (iso: string): string => {
  const d = new Date(`${iso}T00:00:00Z`);
  return d.toLocaleDateString("en-GB", { month: "short", year: "2-digit", timeZone: "UTC" });
};
