import { summarize } from "@/lib/attendance";
import type { CamuPeriod, CamuSubject } from "@/lib/native";
import type { AttendanceSummary } from "@/lib/types";

// ---------------------------------------------------------------------------
// Names

/** "Database Management Systems ( P-LA-203 )" → "Database Management Systems". */
export function cleanName(name: string): string {
  return name
    .replace(/\s*\(\s*[^)]*\)?\s*$/, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/** "2025CSET200" → "CSET200": the year Camu prefixes says nothing to a student. */
export function cleanCode(code: string): string {
  return code.replace(/^(?:19|20)\d{2}(?=[A-Z])/, "").trim();
}

const COLORS = ["#3B6FD4", "#7A5BC7", "#C2517E", "#1F8A94", "#5F6B7A", "#8C6A4F", "#7F8A2E", "#4F5BD5"];

/** The same subject keeps the same colour on every screen and every phone. */
export function colorFor(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return COLORS[h % COLORS.length];
}

// ---------------------------------------------------------------------------
// Attendance maths on Camu's numbers

export function camuSummary(present: number, total: number, target: number): AttendanceSummary {
  return summarize(
    [
      { status: "present", weight: Math.max(0, present) },
      { status: "absent", weight: Math.max(0, total - present) },
    ],
    target,
  );
}

/**
 * The id a class goes by on every screen. MyCamu lists a subject only once a class
 * of it is marked, so in a semester's first days the timetable is all there is.
 */
export function subjectIdOf(p: Pick<CamuPeriod, "subId" | "code" | "name">, subjects: CamuSubject[]): string {
  return `camu:${subjectOf(p, subjects)?.id ?? (p.subId || p.code || cleanName(p.name).toLowerCase())}`;
}

/** Which Camu subject a timetable period belongs to: by id, then by code, then by name. */
export function subjectOf(p: Pick<CamuPeriod, "subId" | "code" | "name">, subjects: CamuSubject[]): CamuSubject | undefined {
  const byId = subjects.find((s) => s.id === p.subId);
  if (byId) return byId;
  if (p.code) {
    const code = p.code.toUpperCase();
    const byCode = subjects.find((s) => s.code.toUpperCase().endsWith(code) || cleanCode(s.code).toUpperCase() === code);
    if (byCode) return byCode;
  }
  const name = cleanName(p.name).toLowerCase();
  return subjects.find((s) => cleanName(s.name).toLowerCase() === name);
}
