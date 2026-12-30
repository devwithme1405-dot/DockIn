import { randomBytes } from "node:crypto";

/**
 * One line of JSON per failure, for the hosting's log search. The person gets
 * the same short id and no details: an error's own words can name tables, keys
 * or another student.
 */
const SECRET = /(bearer\s+)\S+|(eyJ[\w-]{10,}\.[\w-]+\.[\w-]+)|((?:password|pwd|token|cookie|secret|key)["'=:\s]+)[^\s"',}]+/gi;
export const redact = (s: string) => s.replace(SECRET, (_, a, __, c) => `${a ?? c ?? ""}[hidden]`).slice(0, 800);

/** Something worth knowing that is not a failure. Names and counts only, nothing of a student's. */
export function logNote(where: string, more: Record<string, string | number | string[]>): void {
  console.warn(JSON.stringify({ level: "note", where, ...more }));
}

export function logFailure(where: string, e: unknown, more: Record<string, string | number | null> = {}): string {
  const id = randomBytes(4).toString("hex");
  const err = e instanceof Error ? e : new Error(String(e));
  console.error(JSON.stringify({ level: "error", id, where, name: err.name, message: redact(err.message), at: err.stack?.split("\n")[1]?.trim(), ...more }));
  return id;
}
