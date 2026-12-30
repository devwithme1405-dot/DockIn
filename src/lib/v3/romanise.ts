

/** Hindi words the rest of the rules (and the outpass parser) read in Roman letters. */
export function romanise(text: string): string {
  const map: [RegExp, string][] = [
    [/आज/g, " aaj "],
    [/कल/g, " kal "],
    [/परसों|परसो/g, " parso "],
    [/बजे/g, " baje "],
    [/से/g, " se "],
    [/तक/g, " tak "],
    [/छुट्टी|छुट्टि/g, " chutti "],
    [/आउट ?पास|आउटपास/g, " outpass "],
    [/डे ?आउट/g, " day out "],
    [/लीव/g, " leave "],
    [/घर/g, " ghar "],
    [/क्लास(ें|ेस)?/g, " class "],
    [/अटेंडेंस|हाज़िरी|हाजिरी|उपस्थिति/g, " attendance "],
    [/मेस|खाना|भोजन/g, " mess "],
    [/टाइम ?टेबल|समय ?सारणी/g, " timetable "],
    [/बंक|छोड़|छोड/g, " bunk "],
    [/रिमाइंडर|याद दिला(ना|ओ|दो|देना)?|याद/g, " remind "],
    [/काम|असाइनमेंट/g, " task "],
    [/नमस्ते|नमस्कार|हेलो|हाय/g, " hello "],
    [/धन्यवाद|शुक्रिया/g, " thanks "],
    [/रविवार|इतवार/g, " sunday "],
    [/सोमवार/g, " monday "],
    [/मंगलवार/g, " tuesday "],
    [/बुधवार/g, " wednesday "],
    [/गुरुवार|बृहस्पतिवार/g, " thursday "],
    [/शुक्रवार/g, " friday "],
    [/शनिवार/g, " saturday "],
    [/सुबह/g, " am "],
    [/शाम|दोपहर/g, " pm "],
  ];
  let t = text.replace(/[०-९]/g, (d) => String("०१२३४५६७८९".indexOf(d)));
  for (const [re, to] of map) t = t.replace(re, to);
  return t.replace(/\s+/g, " ").trim();
}
