// ponytail: plain comma split, no quoted fields. Fine for metric,value,date rows;
// switch to a CSV library if people start uploading quoted text.
export function parseKpiCsv(
  text: string,
): { ok: true; rows: Record<string, string>[] } | { ok: false; error: string } {
  const lines = text
    .replace(/^﻿/, "")
    .split(/\r?\n/)
    .filter((l) => l.trim() !== "");
  if (lines.length < 2) return { ok: false, error: "the file needs a header line and at least one data row" };

  const header = lines[0].split(",").map((h) => h.trim().toLowerCase());
  const col = (...names: string[]) => header.findIndex((h) => names.includes(h));
  const m = col("metric");
  const v = col("value");
  const d = col("date", "ts", "time", "timestamp");
  if (m < 0 || v < 0) {
    return { ok: false, error: 'the first line must name the columns, for example "metric,value,date"' };
  }

  return {
    ok: true,
    rows: lines.slice(1).map((line) => {
      const cells = line.split(",").map((c) => c.trim());
      return {
        metric: cells[m] ?? "",
        value: cells[v] ?? "",
        ...(d >= 0 && cells[d] ? { ts: cells[d] } : {}),
      };
    }),
  };
}
