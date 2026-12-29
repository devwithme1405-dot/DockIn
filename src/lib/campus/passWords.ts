import { addDays, fmtTime, fromDateStr, toDateStr } from "../dates";
import { DAYOUT_END, PASS_START, readPass, type PassDraft, type PassReading } from "../outpass";
import { romanise } from "../v3/demoBrain";

/**
 * What the outpass robot understands on top of the plain reader (lib/outpass):
 * "friday ko ghar, sunday wapas", "is weekend", "ek hafte ke liye", "15 min me
 * nikal raha hu", "lunch ke baad", "pura din", "7 tak wapas", Hindi weekdays,
 * and changes to the pass already on the form ("5 baje kar do", "kal nahi parso",
 * "ek ghanta aur"). It rewrites those into words the reader knows, or settles
 * them after it, so there is one set of rules for times and dates.
 */
export interface Understood extends PassReading {
  /** A trip home with no return day: worth one question. */
  needBack: boolean;
  /** It changed the pass on the form instead of starting a new one. */
  edited: boolean;
  /** Day, time and reason were all in the words: nothing left to guess. */
  sure: boolean;
}

const pad = (n: number) => String(n).padStart(2, "0");
const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const toHM = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const OPEN = toMin(PASS_START);
const SHUT = toMin(DAYOUT_END);
const clamp = (m: number) => Math.min(SHUT, Math.max(OPEN, m));

const DAYS: [RegExp, string][] = [
  [/\b(somvaar|somvar|somwar|somwaar|mandey|mon)\b/g, "monday"],
  [/\b(mangalvaar|mangalvar|mangalwar|mangal|tuseday|tues|tue)\b/g, "tuesday"],
  [/\b(budhvaar|budhvar|budhwar|budh|wednsday|wensday|wed)\b/g, "wednesday"],
  [/\b(guruvaar|guruvar|guruwar|brihaspativar|veervar|thursay|thurs|thur|thu)\b/g, "thursday"],
  [/\b(shukravaar|shukravar|shukrawar|shukrvar|jumma|firday|fri)\b/g, "friday"],
  [/\b(shanivaar|shanivar|shaniwar|shani|saterday|satuday|sat)\b/g, "saturday"],
  [/\b(ravivaar|ravivar|raviwar|itvaar|itvar|itwar|sundey|sun)\b/g, "sunday"],
];
const WD = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const WD_RE = new RegExp(`\\b(${WD.join("|")})\\b`, "g");
const COUNT: Record<string, number> = { aadhe: 0.5, aadha: 0.5, adha: 0.5, half: 0.5, an: 1, a: 1, ek: 1, one: 1, do: 2, two: 2, teen: 3, tin: 3, three: 3, char: 4, chaar: 4, four: 4, paanch: 5, panch: 5, five: 5, chhe: 6, che: 6, six: 6, saat: 7, seven: 7, das: 10, dus: 10, ten: 10, pandrah: 15, pandra: 15, fifteen: 15, bees: 20, bis: 20, twenty: 20, tees: 30, thirty: 30, dedh: 1.5, dhai: 2.5 };
const NUM = `(\\d+(?:\\.\\d+)?|${Object.keys(COUNT).join("|")})`;
const val = (w: string) => COUNT[w] ?? Number(w);
const HOUR = "(?:ghante|ghanta|ghanto|ghnte|ghnta|hours?|hrs?|hr)";
const MIN = "(?:minutes?|mins?|minat|mint)";
const LEAVE_WORD = /\b(leave|leav|leve|chutti|chhutti|chuti|chhuti)\b/;
const HOME = /\b(ghar|home|hometown|gaon|village|native)\b/;

/** Reasons the plain reader has no word for. First match wins. */
const WHY: [RegExp, string][] = [
  [/\b(interview|intervew)\b/, "Interview"],
  [/\b(passport)\b/, "Passport office"],
  [/\b(internship|intern|office)\b/, "Internship work"],
  [/\b(visa|embassy)\b/, "Visa work"],
  [/\b(aadhar|aadhaar|pan card|driving licen[cs]e|licen[cs]e|rto)\b/, "Document work"],
  [/\b(exam|paper dene|test dene|centre|center)\b/, "Exam"],
  [/\b(railway|station|train|metro station)\b/, "Railway station"],
  [/\b(airport|flight)\b/, "Airport"],
  [/\b(mummy|mumma|maa|papa|parents|mom|dad|family)\b(?=.*\b(aa|aaye|aayi|aane|milne|meet|visit|coming)\b)/, "Meeting parents"],
  [/\b(birthday|bday|b'day|janamdin)\b/, "Birthday"],
  [/\b(party|treat)\b/, "Birthday party"],
  [/\b(cousin|bhai|behen|didi|bhaiya|chacha|mama|mausi|bua|uncle|aunty|relative|rishtedar)\b/, "Meeting family"],
  [/\b(friend|frnd|frnds|dost|yaar)s?\b.*\b(milne|mil|meet|meeting|se)\b|\b(meet|milne)\b.*\b(friend|frnd|dost)/, "Meeting a friend"],
  [/\b(gym|workout)\b/, "Gym"],
  [/\b(match|cricket|football|stadium|turf|game khel)/, "Sports"],
  [/\b(concert|show|comedy)\b/, "Show"],
  [/\b(mandir|temple|gurudwara|masjid|church|darshan|pooja|puja)\b/, "Temple visit"],
  [/\b(phone|mobile|laptop|screen)\b.*\b(repair|theek|thik|service|banwane)\b|\b(service center|repair)\b/, "Repair work"],
  [/\b(coaching|tuition|class attend)\b/, "Coaching"],
  [/\b(hackathon|workshop|seminar|event|competition|fest|conference)\b/, "Event"],
  [/\b(petrol|bike|scooty|car service)\b/, "Vehicle work"],
  [/\b(pizza|burger|biryani|momo|momos|kfc|mcd|mcdonald|domino'?s|chai|coffee|starbucks)\b/, "Food outside"],
  [/\b(new year|naya saal)\b/, "Festival"],
];
const PLACES: [RegExp, string][] = [
  [/\b(connaught place|connaught|rajiv chowk)\b/, "Connaught Place"],
  [/\b(pari chowk|parichowk)\b/, "Pari Chowk"],
  [/\b(greater noida|gr noida|g noida)\b/, "Greater Noida"],
  [/\b(noida)\b/, "Noida"],
  [/\b(new delhi|delhi|dilli|dehli)\b/, "Delhi"],
  [/\b(gurgaon|gurugram)\b/, "Gurugram"],
  [/\b(ghaziabad)\b/, "Ghaziabad"],
  [/\b(grand venice|venice mall)\b/, "Grand Venice Mall"],
  [/\b(dlf mall|dlf)\b/, "DLF Mall"],
  [/\b(agra)\b/, "Agra"],
  [/\b(jaipur)\b/, "Jaipur"],
];

const soon = (now: Date, after = 1) => toHM(clamp(Math.ceil((now.getHours() * 60 + now.getMinutes() + after) / 5) * 5));
const dm = (s: string) => `${Number(s.slice(8))}/${Number(s.slice(5, 7))}`;
const label = (s: string) => fromDateStr(s).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
/** The next such weekday after `from` (never the same day). */
const nextOf = (wd: number, from: string) => addDays(from, (wd - fromDateStr(from).getDay() + 7) % 7 || 7);

/** Typed in Hindi: the words `romanise` leaves alone. */
const HINDI: [RegExp, string][] = [
  [/मार्केट|मार्किट|बाज़ार|बाजार/g, " market "],
  [/फिल्म|फ़िल्म|मूवी/g, " movie "],
  [/डॉक्टर|डाक्टर/g, " doctor "],
  [/अस्पताल|हॉस्पिटल/g, " hospital "],
  [/बैंक/g, " bank "],
  [/शॉपिंग/g, " shopping "],
  [/दोस्त/g, " dost "],
  [/मिलने|मिलना/g, " milne "],
  [/शादी/g, " shaadi "],
  [/वापस|वापिस/g, " wapas "],
  [/बाहर/g, " bahar "],
  [/अभी/g, " abhi "],
  [/दिल्ली/g, " delhi "],
  [/नोएडा/g, " noida "],
  [/दिन/g, " din "],
  [/घंटे|घंटा/g, " ghante "],
  [/को/g, " ko "],
  [/बीमार|बुखार/g, " bimar "],
];

function clean(raw: string): string {
  for (const [re, to] of HINDI) raw = raw.replace(re, to);
  let t = ` ${romanise(raw).toLowerCase().replace(/[’`]/g, "'").replace(/[–—]/g, "-").replace(/[,!?;"()|]/g, " ").replace(/\s+/g, " ")} `;
  t = t.replace(/(\w)'s\b/g, "$1");
  for (const [re, to] of DAYS) t = t.replace(re, to);
  t = t
    .replace(/\b(mein|mai|main|m)\b(?= (nikal|ja|aa|wapas|return|back|jana|ghar))/g, "me")
    .replace(/\b(kl|kall)\b/g, "kal")
    .replace(/\b(aj|ajj|today)\b/g, "aaj")
    .replace(/\b(bje|bajey|bajay|bjey)\b/g, "baje")
    .replace(/\b(tk|takk|till|until|untill|upto)\b/g, "tak")
    .replace(/\b(shm|sham)\b/g, "shaam")
    .replace(/\b(sbh|subha|subh)\b/g, "subah")
    .replace(/\b(dophar|dopahr|dupahar)\b/g, "dopahar")
    .replace(/\b(wapis|vapas|vapis|waapas|wps|return|back|lautna|laut|lautunga|loutna)\b/g, "wapas")
    .replace(/\b(tareekh|tarikh|tareek|date)\b/g, "ko")
    .replace(/\b(nhi|nahin|nai|nahee|not|cancel)\b/g, "nahi");
  // "aaj nahi kal jana hai", "kal nahi parso": the day that is off is dropped.
  t = t.replace(new RegExp(`\\b(aaj|kal|tomorrow|parso|${WD.join("|")})\\s+(?:ko\\s+)?nahi\\b`, "g"), " ");
  return t.replace(/\s+/g, " ");
}

/** Words that change what is on the form instead of asking for something new. */
const EDIT = /\b(kar ?do|kr ?do|karde|krde|kar de|kr de|kardo|krdo|kar dena|badal|badlo|change|instead|make it|set|aur|extend|badha|badhao|pehle kar|shift|update|rakh do|rakhdo|hata)\b|\bnahi\b/;

export function understand(raw: string, now: Date = new Date(), prev?: PassDraft | null): Understood {
  const today = toDateStr(now);
  const text = clean(raw);
  if (prev && (EDIT.test(text) || /\b(nahi|nhi|nahin|not)\b/i.test(raw))) {
    const e = edit(text, prev, now);
    if (e) return e;
  }

  let t = text;
  // ---- how long
  t = t.replace(new RegExp(`\\b(?:is |this |iss )?weekend\\b`, "g"), " saturday se sunday ");
  t = t.replace(new RegExp(`\\b${NUM}\\s*(?:hafte|hafta|hafton|week|weeks)\\b`, "g"), (_a, n) => ` ${Math.round(val(n) * 7)} din `);
  t = t.replace(/\b(?:hafte bhar|pure hafte|poore hafte|pura hafta|whole week)\b/g, " 7 din ");
  t = t.replace(new RegExp(`\\b${NUM}\\s*(din|dino|day|days|raat|nights?)\\b(?! ?(out|pass))`, "g"), (a, n) => (Number.isFinite(val(n)) && val(n) >= 1 && !/^a /.test(a.trim()) ? ` ${Math.round(val(n))} din ` : a));

  // ---- leaving in a while: "15 min me nikal raha hu", "aadhe ghante baad"
  let from: string | null = null;
  let minutes = 0;
  const later = new RegExp(`\\b(?:agle )?${NUM}\\s*(${HOUR}|${MIN})\\s*(me|baad|after|ke andar)\\b(?!\\s*(?:aa|wapas|lautu))|\\b(?:in|after)\\s+${NUM}\\s*(${HOUR}|${MIN})\\b`);
  const lm = later.exec(t);
  if (lm) {
    const n = val(lm[1] ?? lm[4]);
    const unit = lm[2] ?? lm[5];
    from = soon(now, Math.round(n * (/^m/.test(unit) ? 1 : 60)));
    t = t.replace(lm[0], " aaj ");
  }
  // ---- for how long: "2 ghante ke liye", "30 min", "1 ghante me aa jaunga"
  t = t.replace(new RegExp(`\\b${NUM}\\s*(${HOUR}|${MIN})(?:\\s*(?:ke liye|me|for|ka|ki))?\\b`, "g"), (a, n, unit) => {
    if (!Number.isFinite(val(n))) return a;
    minutes += Math.round(val(n) * (/^m/.test(unit) ? 1 : 60));
    return " ";
  });

  // ---- which days: two weekdays are a trip there and back
  const wds = [...t.matchAll(WD_RE)].map((m) => WD.indexOf(m[1]));
  const pair = wds.filter((d, i) => wds.indexOf(d) === i);
  if (pair.length >= 2) {
    const a = nextOf(pair[0], today);
    const b = nextOf(pair[pair.length - 1], a);
    let k = 0;
    t = t.replace(WD_RE, () => (k++ === 0 ? ` ${dm(a)} se ${dm(b)} ` : " "));
    t = `${t} leave `;
  } else {
    t = t.replace(/\b(next|agle|agla) (sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/g, "$2");
  }
  // "5 ko", "5 ko jaunga 8 ko wapas": dates, not times.
  t = t.replace(/\b(\d{1,2}) ko\b(?! baje)/g, "$1th ");

  // ---- when it is only a part of the day
  const whole = /\b(pura din|poora din|pure din|poore din|sara din|saara din|din bhar|dinbhar|whole day|full day|all day|entire day)\b/;
  const allDay = whole.test(t);
  if (allDay) t = t.replace(whole, " ");
  const meal: [RegExp, string][] = [
    [/\b(breakfast|nashte|nashta) (ke )?(baad|after)\b|\bafter breakfast\b/, "10am"],
    [/\b(lunch) (ke )?(baad|after)\b|\bafter lunch\b/, "2pm"],
    [/\b(class|classes|college|lab|clg) (ke |khatam hone ke )?(baad|after)\b|\bafter (class|classes|college|lab)\b/, "5pm"],
  ];
  const hasClock = () => /\b\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm|baje|a\.?m|p\.?m)\b|\b\d{1,2}[:.]\d{2}\b|\b(?:\d{1,2}|ek|do|teen|char|chaar|paanch|panch|chhe|saat)\s*(?:se|to|-)\s*\d{1,2}\b(?!\/)|\b(?:saade|sadhe|sawa|paune|dedh)\b/.test(t.replace(/\b\d{1,2}\/\d{1,2}\b/g, " ").replace(/\b\d{1,2}\s*(?:se|to|-)\s*\d{1,2}\s*(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/g, " "));
  for (const [re, at] of meal) if (re.test(t)) t = t.replace(re, hasClock() ? " " : ` ${at} `);

  // ---- "7 tak", "5 baje tak wapas", "by 6": only a return time
  let to: string | null = null;
  const timeRe = "(\\d{1,2})(?:[:.](\\d{2}))?\\s*(am|pm|baje)?";
  const times = [...t.matchAll(new RegExp(`\\b${timeRe}\\b(?!\\/|th|st|nd|rd|\\s*(?:din|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec))`, "g"))].filter((m) => m[0].trim() && Number(m[1]) <= 23 && !/\/$/.test(t.slice(0, m.index)));
  if (times.length === 1) {
    const m = times[0];
    const before = t.slice(0, m.index);
    const after = t.slice(m.index! + m[0].length);
    if (/^\s*(tak|se pehle)\b/.test(after) || /^\s*(ko |tak )?(me )?(wapas|aa ja|aa jau|aaunga|aaungi)/.test(after) || /\b(by|tak|wapas)\s*$/.test(before)) {
      let h = Number(m[1]);
      const am = m[3] === "am" || /\bsubah\s*$/.test(before);
      if (!am && h < 12 && (h <= 7 || m[3] === "pm" || /\bshaam\b/.test(t))) h += 12;
      to = toHM(clamp(h * 60 + Number(m[2] ?? 0)));
      t = `${before} ${after.replace(/^\s*(tak|se pehle)\b/, " ")}`;
    }
  }
  if (!hasClock() && !allDay && !from) {
    const part = /\b(subah|dopahar|shaam)\b/.exec(t)?.[1];
    if (part) from = { subah: "09:00", dopahar: "13:00", shaam: "17:00" }[part] as string;
  }

  const r = readPass(t, now);
  const d: PassDraft = { ...r.draft };
  let { asks, needStart } = r;

  // ---- settle what the plain reader could not
  const oneDay = d.fromDate === d.toDate;
  const timed = r.asks.length > 0 || hasClock() || !!from || !!to || minutes > 0;
  // "kal 10 se 1 hospital" is a day out: a leave needs the word, or another day.
  if (d.kind === "leave" && oneDay && !LEAVE_WORD.test(text) && !HOME.test(text) && (timed || allDay || !/\b(bimar|beemar|fever|bukhar|sick)\b/.test(text))) {
    d.kind = "dayout";
    d.leaveType = "Leave";
    if (!timed && !allDay) needStart = true;
  }
  if (from) {
    d.fromTime = from;
    needStart = false;
    if (lm) asks = asks.filter((a) => a.which !== "from");
  }
  if (allDay) {
    d.fromTime = d.fromDate === today ? soon(now) : "09:00";
    d.toTime = DAYOUT_END;
    needStart = false;
    asks = [];
  }
  if (minutes && oneDay && !to) {
    d.toTime = toHM(clamp(toMin(d.fromTime) + minutes));
    asks = asks.filter((a) => a.which !== "to");
  }
  if (to) d.toTime = to;
  // Going today: a start that has already passed becomes now.
  const wall = toHM(now.getHours() * 60 + now.getMinutes());
  if (d.fromDate === today && d.fromTime < wall && d.kind === "leave") d.fromTime = soon(now);
  if (d.fromDate === d.toDate && d.toTime <= d.fromTime) d.toTime = DAYOUT_END;

  const why = WHY.find(([re]) => re.test(text))?.[1];
  const place = PLACES.find(([re]) => re.test(text))?.[1];
  const said = /\b(because|reason|kyunki|kyuki|due to|wajah)\b/.test(text);
  // A meal that only said when ("lunch ke baad") is not why.
  const foodOnlyWhen = d.reason === "Food outside" && meal.some(([re]) => re.test(text)) && !/\b(khana|cafe|restaurant|dhaba|dinner|momo|pizza)\b/.test(text);
  if (foodOnlyWhen) d.reason = "";
  if (why && !said && (!d.reason || d.reason === "Going home" || !/^(Movie|Doctor visit|Market|Shopping|Bank work|Haircut|Collect a parcel|Family function)$/.test(d.reason))) d.reason = HOME.test(text) && d.kind === "leave" ? d.reason || "Going home" : why;
  if (!d.reason && place) d.reason = `Going to ${place}`;

  if (!d.reason && d.leaveType === "Medical") d.reason = "Medical";

  const needBack = d.kind === "leave" && d.fromDate === d.toDate && HOME.test(text) && !/\b\d+ din\b/.test(t);
  if (needBack) d.toDate = addDays(d.fromDate, 1);
  const dated = /\b(aaj|kal|tomorrow|parso|abhi|now)\b|\d\/\d|\d(?:st|nd|rd|th)\b/.test(t) || wds.length > 0 || !!lm || /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/.test(t);
  return { draft: d, asks, needStart, reasonGiven: !!d.reason, heard: hear(d, today, needStart), needBack, edited: false, sure: !!d.reason && dated && !needStart };
}

function hear(d: PassDraft, today: string, needStart: boolean): string[] {
  const one = (s: string) => (s === today ? "Today" : s === addDays(today, 1) ? "Tomorrow" : label(s));
  const out = [d.kind === "dayout" ? "Day out" : d.leaveType === "Leave" ? "Leave" : `${d.leaveType} leave`];
  out.push(d.fromDate === d.toDate ? one(d.fromDate) : `${one(d.fromDate)} to ${one(d.toDate)}`);
  if (!needStart) out.push(`${fmtTime(d.fromTime)} to ${fmtTime(d.toTime)}`);
  if (d.reason) out.push(d.reason);
  return out;
}

/** "5 baje kar do", "kal nahi parso", "wapas 6 baje", "ek ghanta aur", "reason movie kar do". Null: not a change. */
function edit(text: string, prev: PassDraft, now: Date): Understood | null {
  const today = toDateStr(now);
  const d = { ...prev };
  let hit = false;

  const more = new RegExp(`\\b${NUM}\\s*(${HOUR}|${MIN})\\s*(?:aur|more|extra|badha|extend|late|baad|pehle|jaldi|early)`).exec(text) ?? new RegExp(`\\b(?:aur|extend|badha)\\w*\\s+(?:by\\s+)?${NUM}\\s*(${HOUR}|${MIN})`).exec(text);
  if (more) {
    const mins = Math.round(val(more[1]) * (/^m/.test(more[2]) ? 1 : 60));
    if (/\b(pehle|jaldi|early)\b/.test(text)) d.fromTime = toHM(clamp(toMin(d.fromTime) - mins));
    else if (/\b(late|baad)\b/.test(text)) d.fromTime = toHM(clamp(Math.min(toMin(d.toTime) - 5, toMin(d.fromTime) + mins)));
    else d.toTime = toHM(clamp(toMin(d.toTime) + mins));
    hit = true;
  } else {
    const time = /\b(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|baje)\b|\b(\d{1,2})[:.](\d{2})\b/g;
    const found = [...text.matchAll(time)];
    const put = (m: RegExpMatchArray, end: boolean) => {
      let h = Number(m[1] ?? m[4]);
      const mm = Number(m[2] ?? m[5] ?? 0);
      const near = text.slice(Math.max(0, m.index! - 10), m.index!);
      if (m[3] === "pm" && h < 12) h += 12;
      else if (m[3] !== "am" && h < 12 && !/subah/.test(near) && (h <= (end ? 7 : 6) || /shaam|dopahar/.test(near) || (end && h * 60 + mm <= toMin(d.fromTime)))) h += 12;
      const v = toHM(clamp(h * 60 + mm));
      if (end) d.toTime = v;
      else d.fromTime = v;
      hit = true;
    };
    if (found.length >= 2) {
      put(found[0], false);
      put(found[1], true);
    } else if (found.length === 1) {
      const m = found[0];
      const around = text.slice(Math.max(0, m.index! - 14), m.index! + m[0].length + 14);
      put(m, /\b(tak|wapas|end|aana|aaunga)\b/.test(around));
    }
  }

  const wd = [...text.matchAll(WD_RE)][0];
  const day = /\baaj\b/.test(text) ? today : /\bparso\b/.test(text) ? addDays(today, 2) : /\b(kal|tomorrow)\b/.test(text) ? addDays(today, 1) : wd ? nextOf(WD.indexOf(wd[1]), today) : null;
  if (day) {
    const long = Math.max(0, Math.round((fromDateStr(d.toDate).getTime() - fromDateStr(d.fromDate).getTime()) / 864e5));
    if (d.kind === "leave" && /\bwapas\b/.test(text)) {
      if (day >= d.fromDate) d.toDate = day;
    } else {
      d.fromDate = day;
      d.toDate = d.kind === "dayout" ? day : addDays(day, long);
    }
    hit = true;
  }
  if (/\b(day ?out)\b/.test(text) && d.kind !== "dayout") {
    d.kind = "dayout";
    d.toDate = d.fromDate;
    hit = true;
  } else if (LEAVE_WORD.test(text) && d.kind !== "leave") {
    d.kind = "leave";
    if (d.toDate <= d.fromDate) d.toDate = addDays(d.fromDate, 1);
    hit = true;
  }
  const own = /\breason (?:me |ko |to )?(.+?)(?: (?:kar ?do|kr ?do|karde|krde|kardo|krdo|likh do|likhdo|rakh do))?\s*$/.exec(text)?.[1]?.trim();
  const known = WHY.find(([re]) => re.test(text))?.[1] ?? readPass(own ?? text, now).draft.reason;
  if (own || known) {
    d.reason = known || own!.charAt(0).toUpperCase() + own!.slice(1);
    hit = true;
  }
  // A whole new request that happens to say "aur" or "nahi" is not a change.
  if (!hit || text.trim().split(" ").length > 9) return null;
  if (d.fromDate === d.toDate && d.toTime <= d.fromTime) d.toTime = DAYOUT_END;
  return { draft: d, asks: [], needStart: false, reasonGiven: !!d.reason, heard: hear(d, today, false), needBack: false, edited: true, sure: true };
}

/** Return days worth one tap for a trip home. */
export function backChoices(from: string): { date: string; label: string }[] {
  const out = [1, 2, 3].map((n) => ({ date: addDays(from, n), label: label(addDays(from, n)) }));
  const sunday = nextOf(0, from);
  if (!out.some((o) => o.date === sunday)) out.push({ date: sunday, label: label(sunday) });
  return out;
}
