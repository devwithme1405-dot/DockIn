// ---------- how much this phone can do ----------

/** Sharpness, and whether carts and people move, from best to lightest. */
export const LEVELS = [
  { dpr: 2, alive: true, near: 620, fine: 900 },
  { dpr: 1.5, alive: true, near: 420, fine: 620 },
  { dpr: 1.15, alive: true, near: 260, fine: 420 },
  { dpr: 0.85, alive: false, near: 0, fine: 260 },
];
export const LEVEL = "dockin-map-level";
export function firstLevel(): number {
  try {
    // "level@day": after three days the phone gets another chance, a bad moment is not for ever.
    const [kept, day] = (localStorage.getItem(LEVEL) ?? "").split("@").map(Number);
    if (kept >= 0 && kept < LEVELS.length && Date.now() / 86400_000 - day < 3) return kept;
  } catch {
    /* private mode */
  }
  const gb = (navigator as { deviceMemory?: number }).deviceMemory ?? 8;
  const cores = navigator.hardwareConcurrency ?? 8;
  return gb <= 2 ? 2 : gb <= 4 || cores <= 4 ? 1 : 0;
}
