import type { CamuMeal } from "./native";

/** Reading Camu's mess menu: meal names, timings and dishes, as text it can be shown from. */

/** Split Camu's one-blob menu text into clean lines. */
export function foodLines(items: string): string[] {
  return items
    .split("\n")
    .map((l) => l.replace(/^["']|["']$/g, "").trim())
    .filter(Boolean);
}

/** "KADAI PANEER" / "kadai paneer" → "Kadai Paneer"; already-mixed case is left alone. */
export function dishName(raw: string): string {
  const t = raw.replace(/\s+/g, " ").trim();
  if (t !== t.toUpperCase() && t !== t.toLowerCase()) return t;
  return t.toLowerCase().replace(/(^|[\s/(-])([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase());
}

/** Each dish on its own, from lines that may hold several. */
export function dishesOf(lines: string[]): string[] {
  return lines.flatMap((l) => l.split(/\s*,\s*/)).map(dishName).filter(Boolean);
}

/** "07:30 AM - 09:30 AM" → "7:30 – 9:30 AM". */
export function tidyTime(t: string): string {
  const m = t.match(/(\d{1,2}):(\d{2})\s*(AM|PM)?\s*[-–]\s*(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
  if (!m) return t;
  const a = `${Number(m[1])}:${m[2]}`;
  const b = `${Number(m[4])}:${m[5]}`;
  const ap1 = (m[3] ?? "").toUpperCase();
  const ap2 = (m[6] ?? "").toUpperCase();
  return ap1 && ap1 !== ap2 ? `${a} ${ap1} – ${b} ${ap2}` : `${a} – ${b}${ap2 ? ` ${ap2}` : ""}`;
}

/** "12:00 PM - 03:00 PM" → [720, 900] in minutes since midnight. */
export function mealWindow(label: string): [number, number] | null {
  const m = label.match(/(\d{1,2}):(\d{2})\s*(AM|PM)?\s*[-–]\s*(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
  if (!m) return null;
  const toMin = (h: string, mm: string, ap: string | undefined, fallback?: string) => {
    let hr = Number(h) % 12;
    const a = (ap || fallback || "").toUpperCase();
    if (a === "PM") hr += 12;
    if (!a && Number(h) === 12) hr = 12;
    return hr * 60 + Number(mm);
  };
  const end = toMin(m[4], m[5], m[6]);
  const start = toMin(m[1], m[2], m[3], m[6]);
  return [start, end > start ? end : end + 12 * 60];
}

export interface MealNow {
  name: string;
  from: number;
  to: number;
  dishes: string[];
}

/** Camu's meals that have a timing, in order. */
export function mealsOf(meals: CamuMeal[] | undefined): MealNow[] {
  return (meals ?? [])
    .map((m) => {
      const w = mealWindow(m.label || "");
      return w ? { name: m.meal || m.label, from: w[0], to: w[1], dishes: dishesOf(foodLines(m.items)) } : null;
    })
    .filter((m): m is MealNow => !!m)
    .sort((a, b) => a.from - b.from);
}
