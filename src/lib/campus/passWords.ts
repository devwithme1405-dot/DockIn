import { addDays, fmtTime, fromDateStr, toDateStr } from "../dates";
import { DAYOUT_END, PASS_START, type LeaveType, type PassDraft, type PassReading, type TimeAsk } from "../outpass";
import { plain } from "./words";

/**
 * The outpass robot: one line in Hindi, English or both, typed or spoken, into a
 * pass. It works in two steps. First every time, day and length in the line is
 * found and marked; then each one is given its job (leaving or coming back) from
 * the words around it. With a pass already on the form, a short line changes
 * that pass instead ("5 baje kar do", "friday instead", "ek ghanta aur").
 */
export interface Understood extends PassReading {
  /** A trip home with no return day: worth one question. */
  needBack: boolean;
  /** It changed the pass on the form instead of starting a new one. */
  edited: boolean;
  /** Day, time and reason were all in the words: nothing left to guess. */
  sure: boolean;
  /** What the words themselves said, so a second opinion only fills the rest. */
  said: { day: boolean; time: boolean; reason: boolean };
}

const pad = (n: number) => String(n).padStart(2, "0");
const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const toHM = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const OPEN = toMin(PASS_START);
const SHUT = toMin(DAYOUT_END);
const clamp = (m: number) => Math.min(SHUT, Math.max(OPEN, m));
const WD = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MO = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const MONTH = MO.join("|");
const label = (s: string) => fromDateStr(s).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
/** The next such weekday after `from` (never the same day). */
const nextOf = (wd: number, from: string) => addDays(from, (wd - fromDateStr(from).getDay() + 7) % 7 || 7);

// ---------- step one: find ----------

const N: Record<string, number> = {
  ek: 1, one: 1, do: 2, two: 2, teen: 3, tin: 3, three: 3, char: 4, chaar: 4, four: 4, panch: 5, paanch: 5, five: 5, chhe: 6, che: 6, chah: 6, chhah: 6, six: 6, saat: 7, sat: 7, seven: 7,
  aath: 8, ath: 8, eight: 8, nau: 9, nine: 9, das: 10, dus: 10, ten: 10, gyarah: 11, gyara: 11, eleven: 11, barah: 12, bara: 12, baarah: 12, twelve: 12, pandrah: 15, pandra: 15, fifteen: 15, bees: 20, bis: 20, twenty: 20, tees: 30, thirty: 30, forty: 40, fortyfive: 45,
};
const NW = Object.keys(N).join("|");
const PART = "subah|dopahar|shaam|raat";
const HM = "(\\d{1,2})(?:[:.](\\d{2}))?";

interface Time {
  at: number;
  len: number;
  min: number;
  /** Null: nothing said which half of the day. */
  ap: "am" | "pm" | null;
}
interface Found {
  /** The line with everything found blanked out to § (time), ¤ (day), so the words around stay in place. */
  text: string;
  times: Time[];
  dates: { at: number; date: string }[];
  /** Leaving in this many minutes. */
  later: number | null;
  /** Out for this many minutes. */
  stay: number;
  /** For this many days. */
  days: number;
  /** Coming back this many days after leaving. */
  backAfter: number;
  whole: boolean;
}

function find(line: string, now: Date): Found {
  const today = toDateStr(now);
  let t = line;
  const f: Found = { text: "", times: [], dates: [], later: null, stay: 0, days: 0, backAfter: 0, whole: false };

  // Numbers in words, where they are numbers: "do baje", not "kar do".
  t = t.replace(/\b(saade|sade|sadhe|saadhe|sawa|sava|paune) (\w+)/g, (a, w, n) => (N[n] ? `${w} ${N[n]}` : a));
  t = t.replace(new RegExp(`\\b(${NW})\\b`, "g"), (w, _x, at: number) => {
    const after = t.slice(at + w.length);
    const before = t.slice(0, at);
    const next = /^ (baje|ghante|minute|din|hafte|am|pm|se|tak|to|oclock|[-–]|ko|tareekh|half|half ghante|thirty|fifteen|bajkar)\b/.test(after) || new RegExp(`^ (${MONTH}|${NW})\\b`).test(after);
    const prev = /\b(at|by|around|se|to|tak|for|in|saade|sawa|paune|half past|quarter past|quarter to|between|agle|next|\d+)( ?-)? $/.test(before) && !/^(do|sat|bis|che)$/.test(w);
    if (w === "one" && !next && !prev) return w;
    if (w === "do" && (/\b(kar|kr|bana|banwa|de|likh|badal|karwa|rakh|hata|i|can|will|to|please) $/.test(before) || /^ (i|you|it|a|the|na|please)\b/.test(after))) return w;
    return next || prev ? String(N[w]) : w;
  });
  // "nine thirty", "4 45"
  t = t.replace(new RegExp(`\\b(\\d{1,2}) (15|30|45|20|10|40|50)\\b(?! ?(ghante|minute|din|hafte|rs|log|people|\\d|-|${MONTH}))`, "g"), "$1:$2");
  t = t.replace(/\b(a|an) (?=half ghante|ghante|minute|hafte|din\b)/g, "1 ").replace(/\b(1 )?(aadha|aadhe|adha|half) (1 )?ghante\b/g, "30 minute").replace(/\bhalf an ghante\b/g, "30 minute");
  t = t.replace(/\bdedh ghante\b/g, "90 minute").replace(/\b(dhai|dhaai) ghante\b/g, "150 minute").replace(/\b(\d+) (?:aur )?(?:a )?half ghante\b/g, (_a, n) => `${Number(n) * 60 + 30} minute`).replace(/\b(\d+)\.5 ghante\b/g, (_a, n) => `${Number(n) * 60 + 30} minute`);
  t = t.replace(/\b(\d+) ghante (?:aur )?(\d+) minute\b/g, (_a, h, m) => `${Number(h) * 60 + Number(m)} minute`);

  // Clocks said in words become figures.
  t = t.replace(/\b(saade|sade|sadhe|saadhe) (\d{1,2})\b/g, "$2:30").replace(/\b(sawa|sava) (\d{1,2})\b/g, "$2:15").replace(/\bpaune (\d{1,2})\b/g, (_a, h) => `${Number(h) - 1 || 12}:45`);
  t = t.replace(/\bdedh (?=baje|se|tak)/g, "1:30 ").replace(/\b(dhai|dhaai) (?=baje|se|tak)/g, "2:30 ");
  t = t.replace(/\bhalf (?:past )?(\d{1,2})\b(?! ghante| din)/g, "$1:30").replace(/\bquarter past (\d{1,2})\b/g, "$1:15").replace(/\bquarter (?:to|baaki) (\d{1,2})\b/g, (_a, h) => `${Number(h) - 1 || 12}:45`).replace(/\b(\d{1,2}) (?:aur|n|&) half\b/g, "$1:30");
  t = t.replace(/\b(12 )?(noon|midday)\b/g, "12:00 pm").replace(/\b(\d{1,2}) oclock\b/g, "$1 baje");
  t = t.replace(/\b(\d{1,2})(\d{2}) (am|pm)\b/g, "$1:$2 $3").replace(/\b([01]\d|2[0-3])([0-5]\d)(?: ghante)?\b(?! (?:rs|rupees|rupaye))/g, "$1:$2").replace(/\b(\d{1,2}) (\d{2}) (am|pm|baje)\b/g, "$1:$2 $3");

  // A day that is off is dropped: "aaj nahi kal", "friday nahi saturday".
  t = t.replace(new RegExp(`\\b(aaj|kal|parso|${WD.join("|")})( ko)? nahi\\b`, "g"), " ").replace(new RegExp(`\\bnot (aaj|kal|parso|${WD.join("|")})\\b`, "g"), " ");

  // ---- lengths
  const gone = (re: RegExp, fn: (...a: string[]) => void | false) => {
    t = t.replace(re, (...a) => (fn(...(a.slice(0, -2) as string[])) === false ? (a[0] as string) : " ".repeat((a[0] as string).length)));
  };
  // "15 minute me nikal raha hu", "in 2 hours", "1 ghante baad" — but "1 ghante me wapas" is how long.
  gone(/\b(?:agle |next )?(\d{1,3}) (ghante|minute) (?:me|baad|ke andar)\b(?! (?:tak )?(?:wapas|aa|aau|aaj?aunga|aaunga|aana)\b)/g, (_a, n, u) => {
    f.later = Number(n) * (u === "ghante" ? 60 : 1);
  });
  gone(/\b(?:in|baad|within) (\d{1,3}) (ghante|minute)\b/g, (_a, n, u) => {
    f.later = Number(n) * (u === "ghante" ? 60 : 1);
  });
  gone(/\b(\d{1,3}) (ghante|minute)(?: ke liye| me| for| ka| ki)?\b/g, (_a, n, u) => {
    f.stay += Number(n) * (u === "ghante" ? 60 : 1);
  });
  gone(/\b(?:baad (\d{1,2}) din|(\d{1,2}) din baad)\b/g, (_a, x, y) => {
    f.backAfter = Number(x ?? y);
  });
  gone(/\b(?:\d{1,2} ?(?:-|se|to|ya|aur) ?)?(\d{1,2}|a|ek|pura) hafte\b/g, (_a, n) => {
    f.days = (Number(n) || 1) * 7;
  });
  gone(/\b(?:\d{1,2} ?(?:-|se|to|ya) ?)?(\d{1,2}) (din|raat)\b/g, (_a, n) => {
    f.days = Number(n);
  });
  gone(/\b(?:pura|all|sara|1) din\b|\bdin ?bhar\b/g, () => {
    f.whole = true;
  });

  // ---- days
  const day = (at: number, date: string) => f.dates.push({ at, date });
  const mark = (re: RegExp, fn: (at: number, ...a: string[]) => string | null) => {
    t = t.replace(re, (...a) => {
      const at = a[a.length - 2] as number;
      const date = fn(at, ...(a.slice(0, -2) as string[]));
      if (!date) return a[0] as string;
      day(at, date);
      return "¤".padEnd((a[0] as string).length, " ");
    });
  };
  const near = (d: number, m: number | null): string | null => {
    if (d < 1 || d > 31) return null;
    let x = new Date(now.getFullYear(), m ?? (d < now.getDate() ? now.getMonth() + 1 : now.getMonth()), d);
    if (x.getDate() !== d) return null;
    if (toDateStr(x) < today) x = new Date(x.getFullYear() + 1, x.getMonth(), d);
    return toDateStr(x);
  };
  const month = (s: string) => MO.indexOf(s);
  const later: { at: number; d: number; len: number }[] = [];
  // "2 se 6 january", "2 aur 3 january": the first takes the second's month.
  t = t.replace(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?( ?(?:se|to|tak|-|aur|till) ?)(\\d{1,2})(?:st|nd|rd|th)? (${MONTH})\\b`, "g"), "$1 $4$2$3 $4");
  mark(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)? ?(?:of )?(${MONTH})\\b(?: (?:20)?\\d{2}\\b(?! ?(?:baje|am|pm|:)))?`, "g"), (_at, _a, d, m) => near(Number(d), month(m)));
  mark(new RegExp(`\\b(${MONTH}) (\\d{1,2})(?:st|nd|rd|th)?\\b(?! ?(?:baje|am|pm|:))`, "g"), (_at, _a, m, d) => near(Number(d), month(m)));
  mark(/\b(\d{1,2})\/(\d{1,2})(?:\/\d{2,4})?\b/g, (_at, _a, d, m) => (Number(m) >= 1 && Number(m) <= 12 ? near(Number(d), Number(m) - 1) : null));
  mark(/\b(\d{1,2}) ?(?:st|nd|rd|th)\b/g, (_at, _a, d) => near(Number(d), null));
  mark(/\b(\d{1,2}) (?:tareekh(?: ko)?|ko)\b/g, (at, _a, d) => (/:$/.test(t.slice(0, at)) ? null : near(Number(d), null)));
  mark(/\btareekh (\d{1,2})\b/g, (_at, _a, d) => near(Number(d), null));
  mark(/\b(aaj|kal|parso)\b/g, (_at, _a, w) => (w === "aaj" ? today : addDays(today, w === "kal" ? 1 : 2)));
  t = t.replace(/\bweekend\b/g, (w, at: number) => {
    const sat = now.getDay() === 6 ? today : nextOf(6, today);
    day(at, sat);
    day(at + 1, addDays(sat, 1));
    return "¤".padEnd(w.length, " ");
  });
  // Weekdays count on from the day before them: "friday ko, sunday wapas".
  t = t.replace(new RegExp(`\\b(${WD.join("|")})\\b`, "g"), (w, _x, at: number) => {
    later.push({ at, d: WD.indexOf(w), len: w.length });
    return "¤".padEnd(w.length, " ");
  });
  for (const w of later) {
    const before = f.dates.filter((x) => x.at < w.at).sort((a, b) => b.at - a.at)[0];
    day(w.at, nextOf(w.d, before?.date ?? today));
  }
  f.dates.sort((a, b) => a.at - b.at);

  // ---- clocks
  const partNear = (at: number, len: number): "am" | "pm" | null => {
    const b = new RegExp(`\\b(${PART})(?: ko| me| ke| ki| time| around| at| about| jaldi| early| kareeb| hi)* $`).exec(t.slice(0, at));
    const a = new RegExp(`^ ?(?:baje |ko |ki |ke |in the |me )*(${PART})\\b`).exec(t.slice(at + len));
    const p = b?.[1] ?? a?.[1];
    return p ? (p === "subah" ? "am" : "pm") : null;
  };
  const put = (at: number, len: number, h: number, m: number, ap: "am" | "pm" | null) => {
    if (h > 23 || m > 59) return false;
    if (h > 12) ap = "pm";
    f.times.push({ at, len, min: (h % 12) * 60 + m, ap: ap ?? partNear(at, len) });
    return true;
  };
  t = t.replace(new RegExp(`(?<![\\d:/])${HM} (am|pm|baje)\\b(?: (am|pm)\\b)?|(?<![\\d:/])(\\d{1,2})[:.](\\d{2})(?![\\d/])`, "g"), (...a) => {
    const [all, h1, m1, suf, suf2, h2, m2, at] = a as [string, string, string, string, string, string, string, number];
    const ap = suf === "am" || suf === "pm" ? suf : suf2 === "am" || suf2 === "pm" ? suf2 : null;
    return put(at, all.length, Number(h1 ?? h2), Number(m1 ?? m2 ?? 0), ap) ? "§".padEnd(all.length, " ") : all;
  });
  // Bare numbers: only where a clock belongs.
  const wantsDates = /\b(ghar|chutti|shaadi)\b|\bleave\b/.test(line) && !/\b(aaj|kal|parso)\b/.test(line) && !f.times.length && !later.length;
  t = t.replace(/(?<![\d:/])\b(\d{1,2}) ?(se|to|-|tak|aur|till) ?(\d{1,2})\b(?![\d:/])/g, (all, a, join, b, at: number) => {
    const x = Number(a);
    const y = Number(b);
    const between = /\bbetween $/.test(t.slice(0, at));
    if (join === "aur" && !between) return all;
    if (x > 12 || y > 12 || (wantsDates && !new RegExp(`\\b(${PART})\\b`).test(line))) {
      const s = near(x, f.dates.length ? fromDateStr(f.dates[0].date).getMonth() : null);
      const e = s && y >= x ? near(y, fromDateStr(s).getMonth()) : s ? near(y, (fromDateStr(s).getMonth() + 1) % 12) : null;
      if (!s || !e) return all;
      // The range is the trip; a day named earlier was only what it is for.
      f.dates.splice(0, f.dates.length, { at, date: s }, { at: at + 1, date: e });
      return "¤".padEnd(all.length, " ");
    }
    const j = all.length - b.length;
    put(at, a.length, x, 0, null);
    put(at + j, b.length, y, 0, null);
    return "§".padEnd(j, " ").replace(/^§.*/, `§ ${join === "-" ? "se" : join} `.padEnd(j, " ").slice(0, j)) + "§".padEnd(b.length, " ");
  });
  t = t.replace(/(?<![\d:/])\b(\d{1,2})\b(?![\d:/]| ?(?:st|nd|rd|th|ghante|minute|din|hafte|log|people|friend|rs)\b)/g, (all, a, at: number) => {
    const before = t.slice(0, at);
    const after = t.slice(at + all.length);
    const ok = /\b(at|by|around|about|till|tak|se|between|wapas|leave|nikal\w*|ke|kareeb|approx|sector|make it|to)( (at|by|around|about|before|pehle|to))* $/.test(before) || /^ (tak|se|wapas|ko nahi)\b|^ ?(to|-) ?§/.test(after) || new RegExp(`\\b(${PART})( ko)? $`).test(before) || new RegExp(`^ (${PART})\\b`).test(after) || /§\s+(aur|to|se|-|\|)?\s*$/.test(before);
    if (!ok || /\b(sector|block|gate|no|number|hostel|room|platform) $/.test(before)) return all;
    return put(at, all.length, Number(a), 0, null) ? "§".padEnd(all.length, " ") : all;
  });
  f.times.sort((a, b) => a.at - b.at);
  f.text = t;
  return f;
}

// ---------- step two: who does what ----------

const BACK = /\b(wapas|aana|aaunga|aaungi|aau|aajaunga|aa ja\w*|aa jau\w*|aa raha|aa rahe|coming|come|reach|andar|in by|pahunch\w*|milna nahi)\b/;
const GO = /\b(nikal\w*|niklunga|jaunga|jaungi|jana|jaana|jna|ja raha|ja rahi|going|go|leaving|leave|start|starting|chalna|out|bahar|begin)\b/;

/** What a time or day at `at` is for, from the words right around it. */
function role(f: Found, at: number, len: number): "from" | "to" | null {
  const t = f.text;
  const stop = (s: string) => s.search(/[§¤|]/);
  let after = t.slice(at + len).replace(/^\s*(baje|am|pm|ko|ki|ke|ka)\b/, "").replace(new RegExp(`^\\s*(${PART})\\b( ko)?`), "");
  let before = t.slice(0, at);
  // Across an "and" or a pause it is about something else.
  const cut = stop(after.replace(/ (aur|but|lekin) /g, " |   "));
  if (cut >= 0) after = after.slice(0, cut);
  const lastMark = Math.max(before.lastIndexOf("§"), before.lastIndexOf("¤"), before.lastIndexOf("|"));
  before = before.slice(lastMark + 1).replace(/^.* (aur|but|lekin) /, "");
  // Right next to it is what counts most.
  // "10 till 4", "friday till sunday": between two, it only joins them.
  if (/^\s*(tak|to|se|-)\s*(§|¤)/.test(t.slice(at + len))) return "from";
  if (/^\s*(tak|se pehle)\b/.test(after)) return "to";
  if (/\b(tak|by|se pehle|pehle|wapas at|wapas by|wapas|to)( ko| at| by| around)?\s*$/.test(before)) return "to";
  if (/^\s*(se|onwards|ke baad)\b/.test(after)) return "from";
  if (/\b(se|baad|between|leave|leaving|nikal\w*|starting|start)( ko| at| around| by)?\s*$/.test(before)) return "from";
  if (/^\s*(\w+ ){0,3}?/.test(after)) {
    const b = after.search(BACK);
    const g = after.search(GO);
    if (b >= 0 && b < 26 && (g < 0 || b < g)) return "to";
    if (g >= 0 && g < 26 && (b < 0 || g < b)) return "from";
  }
  const pb = [...before.matchAll(new RegExp(BACK, "g"))].pop()?.index ?? -1;
  const pg = [...before.matchAll(new RegExp(GO, "g"))].pop()?.index ?? -1;
  if (pb > pg) return "to";
  if (pg > pb) return "from";
  return null;
}

/** Which half of the day an unmarked hour means: passes run 6 AM to 7 PM. */
const guess = (min: number, end: boolean): number => {
  const h = Math.floor(min / 60);
  if (h === 0) return min + 720; // 12 is noon
  return h < (end ? 8 : 7) ? min + 720 : min;
};
const settle = (x: Time, end: boolean) => (x.ap === "pm" ? x.min + 720 : x.ap === "am" ? x.min : guess(x.min, end));

const soon = (now: Date, after = 1) => clamp(Math.ceil((now.getHours() * 60 + now.getMinutes() + after) / 5) * 5);
const PARTS: Record<string, [number, number]> = { subah: [540, 720], dopahar: [780, 900], shaam: [1020, SHUT], raat: [1080, SHUT] };

function times(f: Found): { from: Time | null; to: Time | null } {
  let from: Time | null = null;
  let to: Time | null = null;
  const loose: Time[] = [];
  for (const x of f.times) {
    const r = role(f, x.at, x.len);
    if (r === "to" && !to) to = x;
    else if (r === "from" && !from) from = x;
    else loose.push(x);
  }
  for (const x of loose) {
    if (!from && !(to && f.times.length === 1)) from = x;
    else if (!to) to = x;
  }
  return { from, to };
}

/** The two ends in minutes, each unmarked hour read so that back is after out. */
function clocks(from: Time | null, to: Time | null): [number | null, number | null] {
  if (!from || !to) return [from && settle(from, false), to && settle(to, true)];
  let a = settle(from, false);
  let b = settle(to, true);
  if (!from.ap && to.ap === "pm" && from.min && from.min < to.min && from.min < 420) a = from.min + 720;
  if (b <= a && !to.ap && b < 720) b += 720;
  if (b <= a && !from.ap && a >= 720) a -= 720;
  return [a, b];
}

// ---------- why ----------

/** First match wins; order matters ("doctor" before "outing"). */
const WHY: [RegExp, string][] = [
  [/\binterview\b/, "Interview"],
  [/\bpassport\b/, "Passport office"],
  [/\b(internship|intern|office)\b/, "Internship work"],
  [/\b(visa|embassy)\b/, "Visa work"],
  [/\b(aadhar|aadhaar|pan card|driving|licence|license|rto)\b/, "Document work"],
  [/\bexam\b/, "Exam"],
  [/\b(mummy|mumma|maa|papa|parents|mom|dad|family|ghar wale)\b(?=.*\b(aa|aaye|aayi|aane|milne|milna|meet|visit|coming|aa rahe|lene)\b)|\b(meet|milne)\b.*\b(mummy|papa|parents|mom|dad|family)\b/, "Meeting parents"],
  [/\b(doctor|hospital|checkup|check up)\b/, "Doctor visit"],
  [/\bmedicine\b/, "Buying medicine"],
  [/\b(railway|station|train|metro)\b/, "Railway station"],
  [/\b(airport|flight)\b/, "Airport"],
  [/\bshaadi\b/, "Family function"],
  [/\b(birthday|bday|janamdin)\b/, "Birthday"],
  [/\bparty\b/, "Party"],
  [/\bmovie\b/, "Movie"],
  [/\bbank\b|\batm\b/, "Bank work"],
  [/\bhaircut\b|\bbaal\b/, "Haircut"],
  [/\b(shopping|kapde|kapda|clothes|shoes|mall)\b/, "Shopping"],
  [/\b(grocery|samaan|saman)\b/, "Grocery"],
  [/\bmarket\b/, "Market"],
  [/\b(parcel|courier|delivery|amazon|flipkart)\b/, "Collect a parcel"],
  [/\b(phone|mobile|laptop|screen)\b.*\b(repair|theek|thik|service|banwane|banwana)\b|\b(service center|repair)\b/, "Repair work"],
  [/\b(hackathon|workshop|seminar|event|competition|fest|conference)\b/, "Event"],
  [/\b(gym|workout)\b/, "Gym"],
  [/\b(match|cricket|football|stadium|turf|badminton)\b/, "Sports"],
  [/\b(concert|comedy)\b/, "Show"],
  [/\b(mandir|temple|gurudwara|masjid|church|darshan|pooja|puja)\b/, "Temple visit"],
  [/\b(coaching|tuition)\b/, "Coaching"],
  [/\b(petrol|bike|scooty|car) (service|repair|bharwane)\b|\bpetrol\b/, "Vehicle work"],
  [/\b(diwali|holi|eid|festival|chhath|rakhi|christmas|new year|naya saal)\b/, "Festival"],
  [/\bfriend\b.*\b(milne|milna|mil|meet|meeting|se)\b|\b(meet|milne|meeting)\b.*\bfriend\b/, "Meeting a friend"],
  [/\b(cousin|bhaiya|didi|behen|chacha|mama|mausi|bua|uncle|aunty|relatives?|rishtedar)\b/, "Meeting family"],
  [/\b(khana|khane|food|dinner|lunch|breakfast|restaurant|cafe|dhaba|pizza|burger|biryani|momos?|kfc|mcd|mcdonalds?|dominos?|chai|coffee|starbucks)\b/, "Food outside"],
  [/\b(ghumne|ghoomne|ghumna|walk|walking|tehelne|tahalne)\b/, "Walking"],
];
const PLACES: [RegExp, string][] = [
  [/\b(connaught place|connaught|rajiv chowk|cp)\b/, "Connaught Place"],
  [/\b(pari chowk|parichowk)\b/, "Pari Chowk"],
  [/\b(greater noida|gr noida|g noida)\b/, "Greater Noida"],
  [/\bnoida\b/, "Noida"],
  [/\b(new delhi|delhi|dilli|dehli)\b/, "Delhi"],
  [/\b(gurgaon|gurugram)\b/, "Gurugram"],
  [/\bghaziabad\b/, "Ghaziabad"],
  [/\b(grand venice|venice)\b/, "Grand Venice Mall"],
  [/\bdlf\b/, "DLF Mall"],
  [/\bagra\b/, "Agra"],
  [/\bjaipur\b/, "Jaipur"],
];
/** Words that are never a reason or a place by themselves. */
const FILL = new Set(
  "i i'm i'll im ill id i'd ive i've it it's its me my mine we us you your he she they them is am are was be been being will would can could should may might must do does did a an the this that these there here of on in at by to for with about around up off so very just only also please plz pls get getting take taking make making made need want wanna gonna gotta have has had let give some any all day days time times date from till until go going goes come coming came out outside pass leave leaving left start starting back return again now later then than when where what how because reason due since work kuch bhi hi toh to ye yeh wo woh koi sab saath sath mujhe mujhko main mai hum ham ko ka ki ke se tak me mein par pe aur or and liye hai hain he h hu hoon hun ho hoga hogi tha thi raha rahi rahe rha rhi rhe rahunga rahungi rahna jana jaana jna ja jaa jao jaunga jaungi jau nikal nikalna nikalunga niklunga niklungi aa aana aunga aaunga aaungi aau kar kr karna krna karne karo kardo krdo karde de dena dedo do diya bana banao banado banade banwa book create mark fill apply chahiye chaiye chahie chiye lena lene leke lekar ek agle agla agli next is iss us bhai yaar yar bro sir madam hello hi hey please ok okay thoda jaldi zaruri urgent wapas bahar dayout outpass chutti medical baje ghante minute din hafte subah dopahar shaam raat aaj kal parso abhi baad pehle pura nahi ghar bukhar bimar tabiyat kharab lunch breakfast dinner weekend tareekh class friend lag rahe rahi wali wala vala outing trip around approx kareeb se long short".split(
    " ",
  ),
);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function reasonIn(line: string, f: Found, raw: string): { reason: string; own: boolean } {
  const because = /\b(?:because|reason|kyunki|kyuki|kyoki|due to|coz|cuz|wajah)\b(?: (?:of|is|hai|se|me|ko|to|that))*\s+([^|]+)/.exec(f.text)?.[1] ?? "";
  // "lunch ke baad", "after class": when, not why.
  const why = line.replace(/\b(lunch|breakfast|dinner|class) (?:ke )?baad\b|\bbaad (lunch|breakfast|dinner|class)\b|\b(lunch|breakfast|dinner|class) (?:se |ke )?pehle\b|\bpehle (lunch|dinner)\b/g, " ");
  const hit = WHY.find(([re]) => re.test(because || why))?.[1] ?? WHY.find(([re]) => re.test(why))?.[1];
  if (hit) return { reason: hit, own: false };
  if (/\bbukhar\b/.test(because)) return { reason: "Fever", own: false };
  if (/\b(bimar|tabiyat)\b/.test(because)) return { reason: "Medical", own: false };
  const left = (s: string) => s.replace(/[§¤|]/g, " ").split(/\s+/).filter((w) => w && !FILL.has(w) && !/^\d+$/.test(w));
  if (because) {
    const w = because.replace(/[§¤|].*$/, "").trim().split(/\s+/).filter((x) => !/^(kar|kardo|karde|krdo|do|hai|h|likh|rakh)$/.test(x)).slice(0, 6);
    if (w.length) return { reason: cap(w.join(" ")), own: true };
  }
  const place = PLACES.find(([re]) => re.test(line))?.[1];
  if (place) return { reason: `Going to ${place}`, own: false };
  // Something it has no word for: "sector 62 jana hai", "for photography club shoot".
  const sector = /\b(sector|block) (\d{1,3})\b/.exec(line);
  if (sector) return { reason: `Going to ${cap(sector[1])} ${sector[2]}`, own: true };
  const forWhat = /\bfor ([^|§¤]+)/.exec(f.text)?.[1] ?? /(?:^|[|§¤])([^|§¤]+?) (?:ke )?liye\b/.exec(f.text)?.[1] ?? "";
  const w1 = left(forWhat);
  if (w1.length && w1.length <= 5) return { reason: cap(w1.join(" ")), own: true };
  const w2 = left(f.text).filter((w) => raw.toLowerCase().includes(w));
  if (w2.length && w2.length <= 3 && /\b(jana|jaana|jna|jaunga|ja raha|ja rahi|going|go to|visit)\b/.test(f.text)) return { reason: `Going to ${w2.map(cap).join(" ")}`, own: true };
  return { reason: "", own: false };
}

// ---------- the whole thing ----------

const EDIT = /\b(kar|kr|kardo|krdo|karde|krde|badal\w*|badlo|change|instead|make it|set|aur|extend|badha\w*|shift|update|rakh\w*|hata\w*|nahi|galat|wrong|add|more|extra|actually|sorry|se pehle|jaldi|late)\b/;

export function understand(raw: string, now: Date = new Date(), prev?: PassDraft | null): Understood {
  const today = toDateStr(now);
  const line = plain(raw);
  if (prev) {
    const e = edit(line, raw, prev, now);
    if (e) return e;
  }
  const f = find(line, now);
  const T = f.text;
  const { reason: why, own } = reasonIn(line, f, raw);
  let reason = why;

  const sick = /\b(medical|bimar|bukhar|tabiyat)\b/.test(line);
  const duty = /\b(on ?duty|od|hackathon|competition|fest|conference|event)\b/.test(line);
  const home = /\bghar\b(?! wale)/.test(line.replace(/\b(mausi|chacha|mama|bua|didi|bhaiya|bhai|behen|uncle|aunty|cousin|nana|nani|dada|dadi|friend|relatives?|rishtedar|mere friend|uske|unke) (ke |k )?ghar\b/g, " "));
  // "leave at 4" is going; "leave chahiye", "medical leave", "leave for 3 days" is a leave.
  const verb = /\b(will|i'll|ill|can|to|gonna|i|and|aur|we) leave\b(?! (chahiye|leni|lena|ke|for|se|tak|application))|\bleave (at|by|around|now|abhi|college|campus|hostel|by|§)/.test(T.replace(/\s+/g, " ")) || /\bleave\s+§/.test(T);
  const noun = /\bchutti\b/.test(line) || (/\bleave\b/.test(line) && !verb);
  const says = /\b(dayout|outpass|bahar)\b/.test(line);

  // ---- days: the first that isn't a return is the start
  let start: string | null = null;
  let end: string | null = null;
  for (const x of f.dates) {
    const r = role(f, x.at, 1);
    if (r === "to" && !end && (start || f.dates.length > 1 || home || noun)) end = x.date;
    else if (!start) start = x.date;
    else if (x.date !== start && !end) end = x.date;
  }
  if (start && end && end < start) [start, end] = end >= today && f.dates[0].date === end ? [end, start] : [start, null];
  const base = start ?? today;
  const manyDays = f.days > 1 || f.backAfter > 0 || (!!end && end > base);

  // ---- times
  const got = times(f);
  const clock = clocks(got.from, got.to);
  const [, b] = clock;
  let a = clock[0];
  if (f.later !== null) a = soon(now, f.later);
  const span = new RegExp(`\\b(${PART})\\b( ko| me)? se (${PART})\\b`).exec(line);
  const partTo = new RegExp(`\\b(${PART})( ko)? tak\\b|\\btak (${PART})\\b|\\bwapas (?:by |in the |ko )?(${PART})\\b`).exec(line);
  // On a trip, a part of the day after the return day is about coming back.
  const till = manyDays && f.dates.length > 1 ? T.slice(0, f.dates[1].at) : T;
  const partFrom = span ? span[1] : new RegExp(`\\b(${PART})\\b(?!( ko)? tak)`).exec(till)?.[1];
  const meal: number | null = /\b(breakfast (ke )?baad|baad breakfast)\b/.test(line) ? 600 : /\b(lunch (ke )?baad|baad lunch)\b/.test(line) ? 840 : /\b(class (ke |khatam hone ke )?baad|baad class)\b/.test(line) ? 1020 : null;
  const nowish = /\babhi\b|\bright (?:abhi|now)\b/.test(line);
  let to: number | null = b;
  const oneDay = !manyDays;
  if (a === null && meal !== null) a = meal;
  if (a === null && nowish && base === today) a = soon(now, 1);
  if (a === null && partFrom && !(partTo && !span && (partTo[1] ?? partTo[3] ?? partTo[4]) === partFrom)) a = PARTS[partFrom][0];
  if (to === null && (span || partTo)) to = PARTS[span ? span[3] : (partTo![1] ?? partTo![3] ?? partTo![4])]?.[1] ?? null;
  if (to === null && f.stay && oneDay) to = (a ?? (base === today ? soon(now) : 600)) + f.stay;
  const timed = a !== null || to !== null || f.stay > 0;

  // ---- which pass
  let kind: PassDraft["kind"];
  if (manyDays || noun) kind = "leave";
  else if (/\bdayout\b/.test(line)) kind = "dayout";
  else if (home) kind = "leave";
  else if (/\b(bimar|bukhar)\b/.test(line) && !timed && !says && reason !== "Doctor visit") kind = "leave";
  else kind = "dayout";
  const leaveType: LeaveType = kind === "dayout" ? "Leave" : sick ? "Medical" : duty ? "On Duty" : "Leave";
  if (home && kind === "leave" && (!reason || /^(Meeting family|Food outside)$/.test(reason))) reason = "Going home";
  if (!reason && kind === "leave" && sick) reason = "Medical";

  const fromDate = base;
  const toDate = kind === "dayout" ? base : (end ?? addDays(base, f.backAfter || Math.max(0, f.days - 1)));
  const needBack = kind === "leave" && home && !manyDays;
  const same = fromDate === toDate && !needBack;

  let needStart = false;
  let fromTime: number;
  if (f.whole && oneDay) fromTime = fromDate === today ? soon(now) : 540;
  else if (a !== null) fromTime = clamp(a);
  else {
    needStart = kind === "dayout";
    fromTime = fromDate === today ? soon(now) : kind === "dayout" ? 600 : 480;
  }
  // "raat 8 baje": after the gate shuts there is no going out; the form says so by asking.
  if (kind === "dayout" && a !== null && a >= SHUT) {
    needStart = true;
    fromTime = fromDate === today ? soon(now) : 1020;
  }
  let toTime = to === null || f.whole ? SHUT : clamp(to);
  if (same && toTime <= fromTime) toTime = SHUT;
  if (same && fromTime >= toTime) fromTime = clamp(toTime - 60);

  // Six is the only hour that can be both.
  const asks: TimeAsk[] = [];
  if (got.from && !got.from.ap && Math.floor(got.from.min / 60) === 6 && kind === "dayout" && f.later === null) {
    const am = got.from.min;
    asks.push({ which: "from", said: `6:${pad(am % 60)}`, options: [toHM(am), toHM(am + 720)], valid: [true, am + 720 < SHUT], picked: toHM(fromTime), must: !to || to > am + 720 });
  }

  const d: PassDraft = { kind, leaveType, fromDate, fromTime: toHM(fromTime), toDate: needBack ? addDays(fromDate, 1) : toDate, toTime: toHM(toTime), reason };
  const said = { day: f.dates.length > 0 || f.later !== null || nowish || f.days > 0, time: timed || f.whole, reason: !!reason && !own };
  return { draft: d, asks, needStart, reasonGiven: !!reason, heard: hear(d, today, needStart), needBack, edited: false, said, sure: !!reason && (said.day || said.time) && !needStart };
}

function hear(d: PassDraft, today: string, needStart: boolean): string[] {
  const one = (s: string) => (s === today ? "Today" : s === addDays(today, 1) ? "Tomorrow" : label(s));
  const out = [d.kind === "dayout" ? "Day out" : d.leaveType === "Leave" ? "Leave" : `${d.leaveType} leave`];
  out.push(d.fromDate === d.toDate ? one(d.fromDate) : `${one(d.fromDate)} to ${one(d.toDate)}`);
  if (!needStart) out.push(`${fmtTime(d.fromTime)} to ${fmtTime(d.toTime)}`);
  if (d.reason) out.push(d.reason);
  return out;
}

/** "5 baje kar do", "kal nahi parso", "back by 6", "add one hour", "reason movie". Null: not a change. */
function edit(line: string, raw: string, prev: PassDraft, now: Date): Understood | null {
  const words = line.replace(/[|]/g, " ").trim().split(/\s+/);
  const f = find(line, now);
  // A short line that is only a time, a day or a reason also means the pass on the form.
  const rest = f.text.replace(/[§¤|]/g, " ").split(/\s+/).filter((w) => w && !FILL.has(w));
  const marked = EDIT.test(line);
  if (!marked && (words.length > 5 || /\b(jana|jaana|going|want|need|chahiye|bana|make a|book)\b/.test(line))) return null;
  if (words.length > 11 || (/\b(jana|jaana|going to|want to go)\b/.test(line) && f.dates.length && f.times.length)) return null;

  const today = toDateStr(now);
  const d = { ...prev };
  let hit = false;
  const back = BACK.test(line) || /\btak\b/.test(line);

  const lengths = find0(line);
  const more = /\b(\d{1,3}) (ghante|minute)\b/.exec(lengths);
  const moreDays = /\b(\d{1,2}) din\b/.exec(lengths);
  if (more && /\b(aur|more|extra|badha\w*|extend|add|late|baad|pehle|jaldi|early|zyada|kam)\b/.test(line)) {
    const mins = Number(more[1]) * (more[2] === "ghante" ? 60 : 1);
    if (/\b(pehle|jaldi|early)\b/.test(line)) d.fromTime = toHM(clamp(toMin(d.fromTime) - mins));
    else if (/\b(late|baad)\b/.test(line)) d.fromTime = toHM(clamp(Math.min(toMin(d.toTime) - 5, toMin(d.fromTime) + mins)));
    else if (/\bkam\b/.test(line)) d.toTime = toHM(clamp(Math.max(toMin(d.fromTime) + 5, toMin(d.toTime) - mins)));
    else d.toTime = toHM(clamp(toMin(d.toTime) + mins));
    hit = true;
  } else if (f.times.length) {
    const g = times(f);
    // One time alone is when they go, unless the line talks of coming back.
    if (f.times.length === 1) [g.from, g.to] = back ? [null, f.times[0]] : [f.times[0], null];
    const [a, b] = clocks(g.from, g.to);
    if (a !== null) d.fromTime = toHM(clamp(a));
    if (b !== null) d.toTime = toHM(clamp(b <= toMin(d.fromTime) && !g.to!.ap && b < 720 && d.fromDate === d.toDate ? b + 720 : b));
    hit = true;
  }

  if (moreDays && !more && d.kind === "leave" && /\b(aur|more|extra|badha\w*|extend|add)\b/.test(line)) {
    d.toDate = addDays(d.toDate, Number(moreDays[1]));
    hit = true;
  } else if (f.dates.length) {
    const long = Math.max(0, Math.round((fromDateStr(d.toDate).getTime() - fromDateStr(d.fromDate).getTime()) / 864e5));
    const last = f.dates[f.dates.length - 1].date;
    if (f.dates.length > 1 && f.dates[0].date < last) {
      d.kind = "leave";
      d.fromDate = f.dates[0].date;
      d.toDate = last;
    } else if (d.kind === "leave" && back) {
      if (last >= d.fromDate) d.toDate = last;
    } else {
      d.fromDate = last;
      d.toDate = d.kind === "dayout" ? last : addDays(last, long);
    }
    hit = true;
  } else if (f.days > 1) {
    d.kind = "leave";
    d.toDate = addDays(d.fromDate, f.days - 1);
    hit = true;
  }
  if (/\bdayout\b/.test(line) && d.kind !== "dayout") {
    d.kind = "dayout";
    d.leaveType = "Leave";
    d.toDate = d.fromDate;
    hit = true;
  } else if (/\b(chutti|leave)\b/.test(line) && !f.times.length && d.kind !== "leave") {
    d.kind = "leave";
    if (d.toDate <= d.fromDate) d.toDate = addDays(d.fromDate, 1);
    hit = true;
  }
  const own = /\breason (?:me |ko |to |is |should be )?([^|§¤]+?)(?: (?:kar ?do|kr ?do|karde|krde|kardo|krdo|likh do|likhdo|rakh do|kar|do))*\s*$/.exec(f.text)?.[1]?.trim();
  const known = WHY.find(([re]) => re.test(own ?? line))?.[1] ?? (own || rest.length <= 3 ? PLACES.find(([re]) => re.test(own ?? line))?.[1] : undefined);
  if (own || known) {
    d.reason = known ? (PLACES.some(([, p]) => p === known) ? `Going to ${known}` : known) : cap(own!);
    hit = true;
  }
  if (!hit) return null;
  // Words it has no place for, and nothing that says "change": a new request.
  if (!marked && rest.length && !known) return null;
  if (d.fromDate === d.toDate && d.toTime <= d.fromTime) d.toTime = DAYOUT_END;
  return { draft: d, asks: [], needStart: false, reasonGiven: !!d.reason, heard: hear(d, today, false), needBack: false, edited: true, said: { day: true, time: true, reason: true }, sure: true };
}

/** The line with number words and halves turned into figures, lengths still in it. */
function find0(line: string): string {
  return line
    .replace(/\b(more|extra|aur) (ghante|minute|din)\b/g, "$2 $1")
    .replace(/\b(?:an? |ek )?(aadha|aadhe|adha|half) (?:an? )?ghante\b/g, "30 minute")
    .replace(/\b(a|an|ek|one) ghante\b/g, "1 ghante")
    .replace(new RegExp(`\\b(${NW}) (ghante|minute|din)\\b`, "g"), (_a, w, u) => `${N[w]} ${u}`);
}

/** Return days worth one tap for a trip home. */
export function backChoices(from: string): { date: string; label: string }[] {
  const out = [1, 2, 3].map((n) => ({ date: addDays(from, n), label: label(addDays(from, n)) }));
  const sunday = nextOf(0, from);
  if (!out.some((o) => o.date === sunday)) out.push({ date: sunday, label: label(sunday) });
  return out;
}
