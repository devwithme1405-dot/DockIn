/**
 * The words the outpass robot knows, and how to get a sentence down to them:
 * Hindi script into letters, a hundred spellings into one, a slip of the thumb
 * (or of the phone's ear) into the word that was meant. Pure and offline.
 */

// ---------- Hindi script ----------

/** English and common words the phone writes in Hindi script, and ones letters alone would get wrong. */
const HINDI: Record<string, string> = {
  डे: "day", आउट: "out", डेआउट: "dayout", आउटपास: "outpass", पास: "paas", गेट: "gate", गेटपास: "gatepass", आउटिंग: "outing", लीव: "leave", पास्: "pass",
  टुमारो: "tomorrow", टुमॉरो: "tomorrow", टूमारो: "tomorrow", टुडे: "today", टुनाइट: "tonight", नाउ: "now", मॉर्निंग: "morning", मोर्निंग: "morning", इवनिंग: "evening", ईवनिंग: "evening", आफ्टरनून: "afternoon", नून: "noon", नाइट: "night", वीकेंड: "weekend",
  मंडे: "monday", ट्यूजडे: "tuesday", ट्यूसडे: "tuesday", वेडनेसडे: "wednesday", वेडनसडे: "wednesday", थर्सडे: "thursday", फ्राइडे: "friday", फ्रायडे: "friday", सैटरडे: "saturday", सैटर्डे: "saturday", संडे: "sunday",
  एएम: "am", पीएम: "pm", एम: "am", ओक्लॉक: "oclock", वन: "one", टू: "to", थ्री: "three", फोर: "four", फाइव: "five", सिक्स: "six", सेवन: "seven", एट: "eight", नाइन: "nine", टेन: "ten", इलेवन: "eleven", ट्वेल्व: "twelve", थर्टी: "thirty", फिफ्टीन: "fifteen",
  मार्केट: "market", मार्किट: "market", बाजार: "market", मूवी: "movie", फिल्म: "movie", पिक्चर: "movie", सिनेमा: "movie", डॉक्टर: "doctor", डाक्टर: "doctor", हॉस्पिटल: "hospital", अस्पताल: "hospital", बैंक: "bank", एटीएम: "atm", शॉपिंग: "shopping", शोपिंग: "shopping", मॉल: "mall", स्टेशन: "station", रेलवे: "railway", एयरपोर्ट: "airport", फ्लाइट: "flight", ट्रेन: "train", मेट्रो: "metro", बस: "bus", इंटरव्यू: "interview", एग्जाम: "exam", एग्ज़ाम: "exam", परीक्षा: "exam", पासपोर्ट: "passport", ऑफिस: "office", हेयरकट: "haircut", सैलून: "salon", पार्सल: "parcel", पार्टी: "party", बर्थडे: "birthday", रेस्टोरेंट: "restaurant", कैफे: "cafe", डिनर: "dinner", लंच: "lunch", ब्रेकफास्ट: "breakfast", नाश्ता: "breakfast", नाश्ते: "breakfast", क्लास: "class", क्लासेस: "classes", लैब: "lab", कॉलेज: "college", जिम: "gym", मैच: "match", इवेंट: "event", हैकाथॉन: "hackathon", मेडिकल: "medical", फीवर: "fever", फेस्ट: "fest", होम: "home", फ्रेंड: "friend", फ्रेंड्स: "friends", मीटिंग: "meeting", प्रोग्राम: "function", फंक्शन: "function", मैरिज: "wedding", वेडिंग: "wedding",
  आई: "i", वांट: "want", गो: "go", गोइंग: "going", नीड: "need", फ्रॉम: "from", टिल: "till", बैक: "back", रिटर्न: "return", चेंज: "change", कैंसिल: "cancel", हाफ: "half", ऑवर: "hour", आवर: "hour", आवर्स: "hours", मिनट: "minute", मिनिट: "minute", डेज: "days", एंड: "and", द: "the",
  आज: "aaj", कल: "kal", परसों: "parso", परसो: "parso", अभी: "abhi", बजे: "baje", से: "se", तक: "tak", को: "ko", में: "me", है: "hai", हैं: "hai", हूं: "hu", हूँ: "hu", का: "ka", की: "ki", के: "ke", और: "aur", मुझे: "mujhe", मैं: "main", नहीं: "nahi", नही: "nahi", लिए: "liye", बाद: "baad", पहले: "pehle", दिन: "din", रात: "raat", सुबह: "subah", सवेरे: "subah", शाम: "shaam", दोपहर: "dopahar", घर: "ghar", गांव: "gaon", गाँव: "gaon", बाहर: "bahar", वापस: "wapas", वापिस: "wapas", छुट्टी: "chutti", छुट्टि: "chutti", जाना: "jana", जाऊंगा: "jaunga", जाऊँगा: "jaunga", जाऊंगी: "jaunga", जा: "ja", रहा: "raha", रही: "raha", आऊंगा: "aaunga", आऊँगा: "aaunga", आऊंगी: "aaunga", निकलना: "nikalna", निकलूंगा: "niklunga", निकलूंगी: "niklunga", आना: "aana", चाहिए: "chahiye", बना: "bana", कर: "kar", घंटे: "ghante", घंटा: "ghante", घण्टे: "ghante", घण्टा: "ghante", हफ्ते: "hafte", हफ्ता: "hafte", महीने: "month", तारीख: "tareekh", पूरा: "pura", पूरे: "pura", सारा: "pura",
  एक: "1", दो: "do", तीन: "3", चार: "4", पांच: "5", पाँच: "5", छह: "6", छः: "6", छ: "6", छे: "6", सात: "7", आठ: "8", नौ: "9", दस: "10", ग्यारह: "11", बारह: "12", पंद्रह: "15", पन्द्रह: "15", बीस: "20", तीस: "30", पैंतालीस: "45", आधे: "aadha", आधा: "aadha", साढ़े: "saade", साढे: "saade", सवा: "sawa", पौने: "paune", डेढ़: "dedh", डेढ: "dedh", ढाई: "dhai",
  सोमवार: "monday", मंगलवार: "tuesday", मंगल: "tuesday", बुधवार: "wednesday", बुध: "wednesday", गुरुवार: "thursday", गुरूवार: "thursday", बृहस्पतिवार: "thursday", शुक्रवार: "friday", शुक्र: "friday", शनिवार: "saturday", शनि: "saturday", रविवार: "sunday", इतवार: "sunday",
  जनवरी: "january", फरवरी: "february", मार्च: "march", अप्रैल: "april", मई: "may", जून: "june", जुलाई: "july", अगस्त: "august", सितंबर: "september", सितम्बर: "september", अक्टूबर: "october", नवंबर: "november", नवम्बर: "november", दिसंबर: "december", दिसम्बर: "december",
  दोस्त: "friend", दोस्तों: "friends", मिलने: "milne", मिलना: "milne", शादी: "shaadi", बीमार: "bimar", बुखार: "bukhar", तबीयत: "tabiyat", तबियत: "tabiyat", खराब: "kharab", दवाई: "medicine", दवा: "medicine", खाना: "khana", खाने: "khana", घूमने: "ghumne", मम्मी: "mummy", पापा: "papa", भाई: "bhai", बहन: "behen", दीदी: "didi", मंदिर: "mandir", दिल्ली: "delhi", नोएडा: "noida", बाल: "baal", कटवाने: "katwane", सामान: "samaan", किराने: "grocery", त्योहार: "festival", दिवाली: "diwali", होली: "holi",
};
const CONS: Record<string, string> = { क: "k", ख: "kh", ग: "g", घ: "gh", ङ: "n", च: "ch", छ: "chh", ज: "j", झ: "jh", ञ: "n", ट: "t", ठ: "th", ड: "d", ढ: "dh", ण: "n", त: "t", थ: "th", द: "d", ध: "dh", न: "n", प: "p", फ: "f", ब: "b", भ: "bh", म: "m", य: "y", र: "r", ल: "l", व: "v", श: "sh", ष: "sh", स: "s", ह: "h", ळ: "l" };
const VOWEL: Record<string, string> = { अ: "a", आ: "aa", इ: "i", ई: "i", उ: "u", ऊ: "u", ए: "e", ऐ: "ai", ओ: "o", औ: "au", ऑ: "o", ऋ: "ri", ऍ: "e" };
const SIGN: Record<string, string> = { "ा": "a", "ि": "i", "ी": "i", "ु": "u", "ू": "u", "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ॉ": "o", "ृ": "ri", "ॅ": "e" };
const NUKTA = /\u093c/g;
const BARE = new Map(Object.entries(HINDI).map(([k, v]) => [k.normalize("NFD").replace(NUKTA, ""), v]));

/** One Hindi word in letters, near enough to look up: बाज़ार → bazar. */
function letters(w: string): string {
  let out = "";
  const s = [...w];
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (CONS[c]) {
      const next = s[i + 1];
      out += CONS[c];
      if (next && SIGN[next] === undefined && next !== "्" && next !== "ं" && next !== "ँ" && CONS[next] && s.length - i > 2) out += "a";
      else if ((next === "ं" || next === "ँ") && i < s.length) out += "a";
    } else if (VOWEL[c]) out += VOWEL[c];
    else if (SIGN[c]) out += SIGN[c];
    else if (c === "ं" || c === "ँ") out += "n";
  }
  return out;
}

export function fromHindi(raw: string): string {
  return raw
    .replace(/[०-९]/g, (d) => String("०१२३४५६७८९".indexOf(d)))
    .replace(/[\u0900-\u097F]+/g, (w) => ` ${HINDI[w] ?? BARE.get(w.normalize("NFD").replace(NUKTA, "")) ?? letters(w.normalize("NFD").replace(NUKTA, ""))} `);
}

// ---------- one spelling each ----------

/** canonical ← every way it gets typed. */
const SAME: Record<string, string> = {
  aaj: "aaj aj ajj aaaj today tday todays 2day",
  kal: "kal kl kall kaal tomorrow tommorow tommorrow tomorow tomorro tomarrow tmrw tmrow tmr tmw 2mrw 2moro tomorrows",
  parso: "parso parson parsoo parsu prso parsoon",
  abhi: "abhi abi abhee now rn turant immediately foran",
  subah: "subah sbh subh subha subhe savere sawere morning mrng morng mornin",
  dopahar: "dopahar dophar dopehar dupahar dopaher dpahar afternoon aftrnoon noontime",
  shaam: "shaam sham shm shyam shaamko evening eve evng evenin",
  raat: "raat rat night nite tonight raatko",
  baje: "baje bje bjey bajey bajay bajje bajkar bjh bajhe baj oclock o'clock",
  se: "se sy say seh sey from frm",
  tak: "tak tk tkk takk till til untill until upto",
  ghante: "ghante ghanta ghanto ghnte ghnta ghante ghntey hour hours hr hrs hourss",
  minute: "minute minutes min mins minat mint minut minuts",
  din: "din dino dinon day days dinn",
  hafte: "hafte hafta hafton week weeks haftey",
  wapas: "wapas vapas wapis vapis waapas waapis wps back return returning returned laut lautna lautunga lautungi loutna lautenge reach",
  nahi: "nahi nhi nahin nai nahee na not nope dont don't",
  baad: "baad bad after bd",
  pehle: "pehle phle pahle pehley before",
  ghar: "ghar ghr home hometown gaon gaav village native",
  chutti: "chutti chuti chhuti chhutti chuttiyan chhuttiyan chuttii leav leve leaev leavee leaves holiday vacation",
  dayout: "dayout dyout dayot deyout dayoutpass outing outting",
  outpass: "outpass outpas outpaas outpss autpass gatepass gatepas",
  bahar: "bahar baahar bhr bahr outside",
  hospital: "hospital hospitl hospitel hosptal hspital",
  market: "market markit marktt mkt mrkt mrket bazaar bazar bazzar",
  movie: "movie movi mvie movies film flim cinema picture pvr inox",
  shopping: "shopping shoping shpng shopng",
  doctor: "doctor docter dr doc daktar clinic dentist physician",
  medicine: "medicine medicines dawai dawa davai pharmacy chemist",
  station: "station stesan steshan stn",
  sunday: "sunday sundey sun ravivaar ravivar raviwar itvaar itvar itwar itwaar",
  monday: "monday mandey mon somvaar somvar somwar somwaar",
  tuesday: "tuesday tuseday tues tue mangalvaar mangalvar mangalwar mangal",
  wednesday: "wednesday wednsday wensday wedensday wed budhvaar budhvar budhwar budh",
  thursday: "thursday thursay thrusday thurs thur thu guruvaar guruvar guruwar brihaspativar veervar veerwar",
  friday: "friday firday fryday fri shukravaar shukravar shukrawar shukrvar shukarwar jumma",
  saturday: "saturday saterday satuday saturaday sat shanivaar shanivar shaniwar shanichar",
  january: "january jan janury janvary", february: "february feb febuary", march: "march mar", april: "april apr", june: "june jun", july: "july jul", august: "august aug", september: "september sep sept", october: "october oct", november: "november nov", december: "december dec",
  pura: "pura poora pure poore puri poori sara saara whole entire full",
  breakfast: "breakfast nashta nashte naashta", lunch: "lunch lanch", dinner: "dinner diner",
  class: "class classes clas lecture lectures college clg lab labs",
  shaadi: "shaadi shadi wedding marriage vivah",
  friend: "friend friends frnd frnds dost dosto doston yaaron buddy",
  bukhar: "bukhar fever feaver bukar", bimar: "bimar beemar sick ill unwell bimaar", tabiyat: "tabiyat tabiyet tabyat tabiat",
  aur: "aur or and then phir fir", ko: "ko", ke: "ke k ka ki", liye: "liye lie lia liy",
  tareekh: "tareekh tarikh tareek tarik date",
  haircut: "haircut salon saloon parlour parlor barber", grocery: "grocery groceries grosery grocry kirana ration",
  exam: "exam exams paper", medical: "medical", weekend: "weekend weekends",
};
const CANON = new Map<string, string>();
for (const [to, list] of Object.entries(SAME)) for (const w of list.split(" ")) CANON.set(w, to);

/** Words that are fine as they are, so a near miss of another word isn't "corrected". */
const FINE = new Set(
  "i me my mine we us you he she they them it is am are was be been will would can could should shall may might must do does did done has have had a an the this that these those there here of on in at by to for with without about around between over under up down off out go going goes gone went come coming comes get getting give take taking took make making made need want wanna gonna gotta let please plz pls just only also so very much more less some any all each both few other another same new old next last first second third early late later long short quick soon start end time times pass gate leave leaving left visit visiting meet meeting see seeing buy buying pick drop bring send call book ask tell say said know think like love hey hi hello sir madam okay ok yes no if else when where why who what which how because since due reason purpose work personal important urgent mail mall male tale take table call hall ball sale cake lake bike like date late rate gate fate mate walk talk park dark work word world room road mera meri mere mujhe mujhko main mai hum ham tum aap hai hain he h hu hoon hun ho hoga hogi tha thi the raha rahi rahe rha rhi rhe rahunga rahungi rahna jana jaana jna ja jaa jao jaunga jaungi jaenge jayenge jau jaun jata jati nikal nikalna nikalunga niklunga niklungi niklenge nikla aa aana aunga aaunga aaungi aaenge aayenge aau aajaunga aajaungi kar kr karna krna karne karo kardo krdo karde krde dena dedo dede de do diya bana banao banado banade banwa chahiye chaiye chahie chiye lena lene leke lekar ek agle agla agli is iss us uss wahi yahi bhai yaar yar bro pls par pe mein bhi hi toh to ye yeh wo woh koi kuch sab saath sath milne milna mil dekhne dekhna khana khane kha ghumne ghoomne ghumna katwane baal kaam zaruri jaldi der thoda kam zyada kab kaha kahan kyu kyun kyunki kyuki reh rehna mom dad mummy papa maa mumma bhaiya didi behen sister brother cousin uncle aunty chacha mama parents family train flight airport metro bus railway passport interview internship office visa aadhar pan bank atm paise money birthday party treat function festival diwali holi eid chhath rakhi christmas year event fest hackathon competition workshop seminar duty od match cricket football gym temple mandir coaching parcel courier delivery amazon flipkart food restaurant cafe dhaba pizza burger momo coffee chai delhi noida greater agra jaipur gurgaon gurugram ghaziabad pari chowk connaught place sector mall grand venice dlf half quarter past noon midday midnight am pm set change shift update extend instead cancel add remove aadha aadhe adha saade sade sadhe saadhe sawa sava paune dedh dhai dhaai one two three four five six seven eight nine ten eleven twelve fifteen twenty thirty forty fortyfive teen tin char chaar panch paanch chhe che chah saat aath ath nau das dus gyarah gyara barah bara baarah pandrah pandra bees bis tees step stepping sector block street house wala wali vale hospital market nursing ration month mahine".split(
    " ",
  ),
);
/** The words worth finding behind a slip. */
const AIM = [...CANON.keys()].filter((w) => w.length >= 5).concat("interview", "passport", "restaurant", "birthday", "hackathon", "internship", "railway", "airport", "festival", "personal");

/** Edits between two words, a swap counting as one; stops caring past `max`. */
function apart(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let p2: number[] = [];
  let p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const c = [i];
    for (let j = 1; j <= b.length; j++) {
      c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c[j] = Math.min(c[j], p2[j - 2] + 1);
    }
    p2 = p;
    p = c;
  }
  return p[b.length];
}

function mend(w: string): string {
  if (w.length < 5 || /\d/.test(w)) return w;
  const max = w.length >= 9 ? 2 : 1;
  let best = "";
  let n = max + 1;
  for (const a of AIM) {
    if (a[0] !== w[0]) continue;
    const d = apart(w, a, max);
    if (d < n) [best, n] = [a, d];
  }
  return best ? (CANON.get(best) ?? best) : w;
}

const known = (w: string) => CANON.has(w) || FINE.has(w);

/** Any sentence, down to lower-case words with one spelling each. `|` marks a pause. */
export function plain(raw: string): string {
  let t = ` ${fromHindi(raw).toLowerCase()} `
    .replace(/[’`´]/g, "'")
    .replace(/[–—]/g, "-")
    // What phones hear for "day out" and friends.
    .replace(/\b(they|de|dey|the|day|d|di) ?-? ?(out|aut|oute)\b(?! (of|at|for|by|from|with|in|on)\b)/g, " dayout ")
    .replace(/\bday ?-? ?out\b/g, " dayout ")
    .replace(/\b(out|aut|all|our) ?-? ?(pass|paas|pas|pahas)\b/g, " outpass ")
    .replace(/\b(gate|get|great) ?-? ?(pass|paas|pas)\b/g, " outpass ")
    .replace(/\bday after (tomorrow|tmrw|tmr|tommorow|tomorow)\b/g, " parso ")
    .replace(/\b([ap])\s?\.?\s?m\b\.?/g, " $1m ")
    .replace(/(\d)\s*([ap])m\b/g, "$1 $2m")
    .replace(/(\d)\s*(baje|bje|bajey)\b/g, "$1 $2")
    .replace(/(\d)(hrs?|hours?|mins?|minutes?|din|days?)\b/g, "$1 $2")
    .replace(/\bo'? ?clock\b/g, " oclock ")
    .replace(/[,;!?।]|\.(?=\s|$)|\n/g, " | ")
    .replace(/["()*_#]/g, " ")
    .replace(/(\w)'s\b/g, "$1");
  t = t
    .split(/\s+/)
    .map((w) => (!w || /^[\d|:./-]+$/.test(w) ? w : (CANON.get(w) ?? (known(w) ? w : mend(w)))))
    .join(" ");
  return ` ${t.replace(/\s+/g, " ").trim()} `;
}
