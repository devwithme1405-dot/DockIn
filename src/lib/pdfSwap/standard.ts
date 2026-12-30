import type { Lib } from "@/lib/pdfSwap/lib";

export function standardFor(L: Lib, base: string) {
  const b = base.toLowerCase();
  const bold = /bold|black|heavy|semibold/.test(b);
  const italic = /italic|oblique/.test(b);
  const S = L.StandardFonts;
  if (/times|serif|cambria|caladea|georgia|garamond|bookman|bookantiqua|minion|palatino|tinos|charter|baskerville|didot|constantia|century|bodoni|lora|merriweather|playfair|crimson|cormorant|spectral|literata/.test(b) && !/sans/.test(b))
    return bold ? (italic ? S.TimesRomanBoldItalic : S.TimesRomanBold) : italic ? S.TimesRomanItalic : S.TimesRoman;
  if (/courier|mono|consol|code/.test(b)) return bold ? S.CourierBold : S.Courier;
  return bold ? (italic ? S.HelveticaBoldOblique : S.HelveticaBold) : italic ? S.HelveticaOblique : S.Helvetica;
}
