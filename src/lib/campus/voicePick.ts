import type { PassDraft } from "../outpass";
import { understand } from "./passWords";
import { plain } from "./words";

/** Words to listen for, so the phone's ear leans towards what is said about a pass. */
export const PASS_WORDS = [
  "day out", "outpass", "gate pass", "leave", "kal", "aaj", "parso", "abhi", "baje", "se", "tak", "wapas", "ghar jana hai", "bahar jana hai", "jaunga", "aa jaunga", "nikalna hai",
  "subah", "dopahar", "shaam", "saadhe", "sawa", "paune", "ek baje", "do baje", "teen baje", "chaar baje", "paanch baje", "chhe baje", "saat baje", "das baje", "gyarah baje", "barah baje",
  "today", "tomorrow", "morning", "evening", "from", "till", "back by", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "weekend", "January", "February", "March", "April",
  "market", "movie", "shopping", "doctor", "hospital", "bank", "station", "airport", "haircut", "medicine", "interview", "birthday", "shaadi", "dost se milne", "khana khane", "Noida", "Greater Noida", "Delhi", "Pari Chowk", "Grand Venice", "medical leave", "on duty", "chutti chahiye", "do din", "teen din", "kar do", "ek ghanta aur",
];

/** How much of a pass a line holds. Used to choose between the phone's guesses at one sentence. */
export function passWorth(text: string, now: Date, prev?: PassDraft | null): number {
  const u = understand(text, now, prev);
  if (u.edited) return 8;
  const line = plain(text);
  return (
    (u.said.time ? 3 : 0) +
    (u.said.day ? 2.5 : 0) +
    (u.said.reason ? 2 : u.reasonGiven ? 0.5 : 0) +
    (u.draft.fromTime < u.draft.toTime ? 0 : -2) +
    (/\b(dayout|outpass|leave|chutti|ghar|bahar|jana|going)\b/.test(line) ? 1 : 0) +
    // "4 baje se 7 baje tak" beats "4 baje".
    Math.min(2, (line.match(/\d/g) ?? []).length) * 0.25
  );
}

/** The guess that makes the best pass; the phone's own first choice wins a tie. */
export function pickHeard(guesses: string[], now: Date, prev?: PassDraft | null): string {
  let best = guesses[0] ?? "";
  let score = best ? passWorth(best, now, prev) : -1;
  for (const g of guesses.slice(1)) {
    const s = passWorth(g, now, prev);
    if (s > score + 0.01) [best, score] = [g, s];
  }
  return best;
}
