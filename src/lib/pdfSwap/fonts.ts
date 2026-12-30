// ---------------------------------------------------------------------------
// Fonts

export interface FontInfo {
  twoByte: boolean;
  toUni: Map<number, string>;
  width: (code: number) => number; // glyph space, 1/1000 em
  baseName: string;
}

export function latin1(bytes: Uint8Array): string {
  let s = "";
  const CH = 0x8000;
  for (let k = 0; k < bytes.length; k += CH) s += String.fromCharCode(...bytes.subarray(k, k + CH));
  return s;
}

function utf16be(hex: string): string {
  let out = "";
  for (let k = 0; k + 3 < hex.length + 0; k += 4) out += String.fromCharCode(parseInt(hex.slice(k, k + 4), 16));
  if (hex.length === 2) out = String.fromCharCode(parseInt(hex, 16));
  return out;
}

export function parseCMap(text: string): Map<number, string> {
  const map = new Map<number, string>();
  for (const block of text.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
    for (const m of block[1].matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]*)>/g)) map.set(parseInt(m[1], 16), utf16be(m[2]));
  }
  for (const block of text.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    const body = block[1];
    const re = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(<([0-9a-fA-F]+)>|\[([^\]]*)\])/g;
    for (const m of body.matchAll(re)) {
      const lo = parseInt(m[1], 16);
      const hi = parseInt(m[2], 16);
      if (hi - lo > 65535) continue;
      if (m[4] !== undefined) {
        const base = m[4];
        const last = parseInt(base.slice(-4) || base, 16);
        const head = base.length > 4 ? base.slice(0, -4) : "";
        for (let c = lo; c <= hi; c++) map.set(c, utf16be(head + (last + c - lo).toString(16).padStart(4, "0")));
      } else if (m[5] !== undefined) {
        const list = [...m[5].matchAll(/<([0-9a-fA-F]*)>/g)].map((x) => x[1]);
        list.forEach((h, k) => map.set(lo + k, utf16be(h)));
      }
    }
  }
  return map;
}
