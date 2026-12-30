// ---------------------------------------------------------------------------
// Content stream tokens

export type Tok =
  | { t: "num"; v: number; s: number; e: number }
  | { t: "name"; v: string; s: number; e: number }
  | { t: "str"; v: number[]; s: number; e: number }
  | { t: "arr"; v: Tok[]; s: number; e: number }
  | { t: "op"; v: string; s: number; e: number }
  | { t: "other"; s: number; e: number };

const WS = new Set([0, 9, 10, 12, 13, 32]);
const DELIM = new Set(["(", ")", "<", ">", "[", "]", "{", "}", "/", "%"]);

function isWs(ch: string | undefined) {
  return ch !== undefined && WS.has(ch.charCodeAt(0));
}

/** Splits a content stream (as a one-byte-per-char string) into operations. */
export function* operations(src: string): Generator<{ op: string; args: Tok[]; s: number; e: number }> {
  let i = 0;
  const n = src.length;
  let args: Tok[] = [];
  let argStart = -1;

  const skipWs = () => {
    while (i < n) {
      const c = src[i];
      if (isWs(c)) i++;
      else if (c === "%") {
        while (i < n && src[i] !== "\n" && src[i] !== "\r") i++;
      } else break;
    }
  };

  const readLiteral = (): Tok => {
    const s = i;
    i++; // (
    let depth = 1;
    const bytes: number[] = [];
    while (i < n && depth > 0) {
      const c = src[i];
      if (c === "\\") {
        const d = src[i + 1];
        i += 2;
        if (d === "n") bytes.push(10);
        else if (d === "r") bytes.push(13);
        else if (d === "t") bytes.push(9);
        else if (d === "b") bytes.push(8);
        else if (d === "f") bytes.push(12);
        else if (d === "\r") {
          if (src[i] === "\n") i++;
        } else if (d === "\n") {
          /* line continuation */
        } else if (d !== undefined && d >= "0" && d <= "7") {
          let oct = d;
          while (oct.length < 3 && src[i] >= "0" && src[i] <= "7") oct += src[i++];
          bytes.push(parseInt(oct, 8) & 255);
        } else if (d !== undefined) bytes.push(d.charCodeAt(0));
        continue;
      }
      if (c === "(") depth++;
      if (c === ")") {
        depth--;
        if (depth === 0) {
          i++;
          break;
        }
      }
      bytes.push(c.charCodeAt(0));
      i++;
    }
    return { t: "str", v: bytes, s, e: i };
  };

  const readHex = (): Tok => {
    const s = i;
    i++; // <
    let hex = "";
    while (i < n && src[i] !== ">") {
      if (!isWs(src[i])) hex += src[i];
      i++;
    }
    i++; // >
    if (hex.length % 2) hex += "0";
    const bytes: number[] = [];
    for (let k = 0; k < hex.length; k += 2) bytes.push(parseInt(hex.slice(k, k + 2), 16) || 0);
    return { t: "str", v: bytes, s, e: i };
  };

  const readToken = (): Tok | null => {
    skipWs();
    if (i >= n) return null;
    const c = src[i];
    const s = i;
    if (c === "(") return readLiteral();
    if (c === "<") {
      if (src[i + 1] === "<") {
        // a dictionary (marked-content properties): skip it whole
        let depth = 0;
        while (i < n) {
          if (src[i] === "<" && src[i + 1] === "<") {
            depth++;
            i += 2;
          } else if (src[i] === ">" && src[i + 1] === ">") {
            depth--;
            i += 2;
            if (depth === 0) break;
          } else if (src[i] === "(") readLiteral();
          else i++;
        }
        return { t: "other", s, e: i };
      }
      return readHex();
    }
    if (c === "[") {
      i++;
      const items: Tok[] = [];
      for (;;) {
        skipWs();
        if (i >= n) break;
        if (src[i] === "]") {
          i++;
          break;
        }
        const t = readToken();
        if (!t) break;
        items.push(t);
      }
      return { t: "arr", v: items, s, e: i };
    }
    if (c === "/") {
      i++;
      while (i < n && !isWs(src[i]) && !DELIM.has(src[i])) i++;
      return { t: "name", v: src.slice(s + 1, i), s, e: i };
    }
    if (c === "]" || c === ")" || c === ">" || c === "{" || c === "}") {
      i++;
      return { t: "other", s, e: i };
    }
    while (i < n && !isWs(src[i]) && !DELIM.has(src[i])) i++;
    const word = src.slice(s, i);
    if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(word)) return { t: "num", v: parseFloat(word), s, e: i };
    return { t: "op", v: word, s, e: i };
  };

  for (;;) {
    const tok = readToken();
    if (!tok) return;
    if (tok.t === "op") {
      const s = argStart >= 0 ? argStart : tok.s;
      yield { op: tok.v, args, s, e: tok.e };
      args = [];
      argStart = -1;
      if (tok.v === "ID") {
        // inline image data: binary until whitespace + "EI" + whitespace
        const m = /\sEI(?=[\s]|$)/g;
        m.lastIndex = i + 1;
        const hit = m.exec(src);
        i = hit ? hit.index + 3 : n;
      }
    } else {
      if (argStart < 0) argStart = tok.s;
      args.push(tok);
    }
  }
}
