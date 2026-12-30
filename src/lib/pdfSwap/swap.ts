import type { PDFFont } from "pdf-lib";
import type { Swap } from "@/lib/docx";
import { open, pageSources } from "@/lib/pdfSwap/open";
import { apply, type Glyph, type Mat, readPage, type StrTok } from "@/lib/pdfSwap/page";
import { standardFor } from "@/lib/pdfSwap/standard";

function matcher(find: string): RegExp | null {
  const words = find.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return null;
  return new RegExp(words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s*"), "gi");
}

const fmt = (n: number) => (Math.abs(n) < 1e-6 ? "0" : String(Math.round(n * 1000) / 1000));
const hex = (bytes: number[]) => `<${bytes.map((b) => b.toString(16).padStart(2, "0")).join("")}>`;

/**
 * Replaces each swap's text in a PDF. Returns the new file and how many
 * places were changed (0 means nothing was found as text).
 */
export async function replaceInPdf(file: Blob | ArrayBuffer | Uint8Array, swaps: Swap[]): Promise<{ blob: Blob; count: number }> {
  const live = swaps.filter((s) => s.find.trim() && s.replace.trim() && s.find.trim() !== s.replace.trim());
  const { L, doc } = await open(file);
  let count = 0;
  const embedded = new Map<string, PDFFont>();

  for (const page of doc.getPages()) {
    let parsed: Awaited<ReturnType<typeof pageSources>>;
    try {
      parsed = await pageSources(L, doc, page);
    } catch {
      continue;
    }
    const pt = readPage(parsed.src, parsed.fonts);
    let box: { x: number; y: number; w: number; h: number } | null = null;
    try {
      const mb = page.getMediaBox();
      box = { x: Math.min(mb.x, mb.x + mb.width), y: Math.min(mb.y, mb.y + mb.height), w: Math.abs(mb.width), h: Math.abs(mb.height) };
    } catch {
      box = null;
    }

    type Hit = { at: number; len: number; replace: string };
    const hits: Hit[] = [];
    for (const sw of live) {
      const re = matcher(sw.find);
      if (!re) continue;
      for (const m of pt.text.matchAll(re)) hits.push({ at: m.index!, len: m[0].length, replace: sw.replace.trim() });
    }
    hits.sort((a, b) => b.len - a.len || a.at - b.at);
    const taken: Hit[] = [];
    for (const h of hits) if (!taken.some((t) => h.at < t.at + t.len && t.at < h.at + h.len)) taken.push(h);
    if (!taken.length) continue;

    // Left to right, so text moved by one change is placed right for the next.
    taken.sort((x, y) => x.at - y.at);
    const plans: { glyph: Glyph; text: string; font: PDFFont; size: number; m: Mat }[] = [];
    const opShift = new Map<number, number>(); // op start → TJ units to prepend
    const lineShift: { y: number; dx: number; dy: number; after: number }[] = [];
    const blank = (c: string) => /^\s*$/.test(c) || c === "\u00a0";

    for (const h of taken) {
      const idx = [...new Set(pt.owner.slice(h.at, h.at + h.len).filter((x) => x >= 0))];
      if (!idx.length) continue;
      // A name broken over two lines is left alone rather than half-changed.
      if (pt.text.slice(h.at, h.at + h.len).includes("\n")) continue;
      // Where it sits must be known for sure: a new name is never written at a guessed place.
      if (idx.some((gi) => !pt.glyphs[gi].sure)) continue;
      const at0 = apply(pt.glyphs[idx[0]].m, 0, 0);
      if (box && (at0.x < box.x - 2 || at0.x > box.x + box.w + 2 || at0.y < box.y - 2 || at0.y > box.y + box.h + 2)) continue;
      const first = pt.glyphs[idx[0]];
      const lastIdx = idx[idx.length - 1];
      const last = pt.glyphs[lastIdx];
      for (const gi of idx) pt.strings[pt.glyphs[gi].str].remove.add(pt.glyphs[gi].code);

      const scale = Math.hypot(first.m[0], first.m[1]) || 1;
      const ux = first.m[0] / scale;
      const uy = first.m[1] / scale;
      const start = apply(first.m, 0, 0);
      const em = first.size * scale;
      const onLine = (g: Glyph) => Math.abs(apply(g.m, 0, 0).y - start.y) < em * 0.5;

      // Earlier changes on this line have already moved this text.
      let mx = 0;
      let my = 0;
      for (const ls of lineShift) {
        if (Math.abs(ls.y - start.y) < em * 0.5 && idx[0] > ls.after) {
          mx += ls.dx;
          my += ls.dy;
        }
      }
      const m: Mat = [first.m[0], first.m[1], first.m[2], first.m[3], first.m[4] + mx, first.m[5] + my];

      const std = standardFor(L, parsed.fonts.get(first.font)?.baseName ?? "");
      let font = embedded.get(std);
      if (!font) {
        font = await doc.embedFont(std);
        embedded.set(std, font);
      }
      let size = first.size;
      // "SACHIN KUMAR" in a header stays in capitals.
      const seen = pt.text.slice(h.at, h.at + h.len);
      const text = /[a-z]/i.test(seen) && seen === seen.toUpperCase() && seen !== seen.toLowerCase() ? h.replace.toUpperCase() : h.replace;
      const want = font.widthOfTextAtSize(text, size) * first.hscale;
      // Measured on the page, so kerning between runs (Chrome splits at "AV") counts.
      const endAt = apply(last.m, last.adv, 0);
      const oldW = ((endAt.x - start.x) * ux + (endAt.y - start.y) * uy) / scale;
      const delta = want - oldW;

      // The next visible text on this line, if any.
      let k = lastIdx + 1;
      while (k < pt.glyphs.length && blank(pt.glyphs[k].ch)) k++;
      const nextVis = k < pt.glyphs.length && onLine(pt.glyphs[k]) ? pt.glyphs[k] : null;
      const endOld = apply(last.m, last.adv, 0);
      const gap = nextVis ? Math.hypot(apply(nextVis.m, 0, 0).x - endOld.x, apply(nextVis.m, 0, 0).y - endOld.y) : Infinity;

      if (nextVis && gap > em * 2.5 && delta > 0) {
        // A separate column (a table cell): keep it in place, fit the name.
        const room = (Math.hypot(apply(nextVis.m, 0, 0).x - start.x, apply(nextVis.m, 0, 0).y - start.y) / scale) - first.size * 0.4;
        if (want > room) size = Math.max(first.size * 0.75, size * (room / want));
      } else if (Math.abs(delta) > 0.01) {
        // Normal text: the rest of the line moves by the difference.
        const lastSt = pt.strings[last.str];
        lastSt.extra.set(last.code, (lastSt.extra.get(last.code) ?? 0) + delta);
        const devDelta = delta * scale;
        for (const st of pt.strings) {
          if (!st.fresh || st.op.s <= lastSt.op.s || st.firstGlyph >= pt.glyphs.length) continue;
          const g0 = pt.glyphs[st.firstGlyph];
          if (!onLine(g0)) continue;
          if (pt.strings.findIndex((x) => x.op.s === st.op.s) !== pt.strings.indexOf(st)) continue; // first string of its op only
          const sc = Math.hypot(g0.m[0], g0.m[1]) || 1;
          const units = -((devDelta / sc) / ((st.size * st.hscale) || 1)) * 1000;
          opShift.set(st.op.s, (opShift.get(st.op.s) ?? 0) + units);
        }
        lineShift.push({ y: start.y, dx: devDelta * ux, dy: devDelta * uy, after: lastIdx });
      }
      plans.push({ glyph: first, text, font, size, m });
      count++;
    }
    if (!plans.length) continue;

    // 1) Rewrite the strings that lost glyphs, leaving their width as spacing.
    type Edit = { s: number; e: number; text: string };
    const edits: Edit[] = [];
    const byOp = new Map<number, { op: StrTok["op"]; how: StrTok["how"]; strs: StrTok[] }>();
    for (const st of pt.strings) {
      if (!st.remove.size) continue;
      const k = st.op.s;
      const g = byOp.get(k) ?? { op: st.op, how: st.how, strs: [] };
      g.strs.push(st);
      byOp.set(k, g);
    }
    const rebuilt = (st: StrTok): string => {
      const step = st.font.twoByte ? 2 : 1;
      const out: string[] = [];
      let run: number[] = [];
      let gap = 0;
      const unit = st.size * st.hscale || 1;
      const codes = Math.floor(st.tok.v.length / step);
      for (let ci = 0; ci < codes; ci++) {
        const bytes = st.tok.v.slice(ci * step, ci * step + step);
        if (st.remove.has(ci)) {
          if (run.length) {
            out.push(hex(run));
            run = [];
          }
          gap += (st.adv[ci] ?? 0) + (st.extra.get(ci) ?? 0);
        } else {
          if (gap) {
            out.push(fmt((-gap / unit) * 1000));
            gap = 0;
          }
          run.push(...bytes);
        }
      }
      if (run.length) out.push(hex(run));
      if (gap) out.push(fmt((-gap / unit) * 1000));
      return out.join(" ");
    };
    const pre = (k: number) => (opShift.has(k) ? `${fmt(opShift.get(k)!)} ` : "");
    for (const { op, how, strs } of byOp.values()) {
      if (how === "TJ") {
        // Spaced out: TJ arrays are often written "<..>1<..>" with no gaps.
        for (const st of strs) edits.push({ s: st.tok.s, e: st.tok.e, text: ` ${rebuilt(st)} ` });
        if (opShift.has(op.s)) {
          const arr = op.args.find((a) => a.t === "arr");
          if (arr) edits.push({ s: arr.s + 1, e: arr.s + 1, text: ` ${pre(op.s)}` });
        }
      } else if (how === "Tj") {
        edits.push({ s: op.s, e: op.e, text: `[${pre(op.s)}${rebuilt(strs[0])}] TJ` });
      } else if (how === "'") {
        edits.push({ s: op.s, e: op.e, text: `T* [${pre(op.s)}${rebuilt(strs[0])}] TJ` });
      } else {
        const nums = op.args.filter((a) => a.t === "num") as { v: number }[];
        edits.push({ s: op.s, e: op.e, text: `${fmt(nums[0]?.v ?? 0)} Tw ${fmt(nums[1]?.v ?? 0)} Tc T* [${pre(op.s)}${rebuilt(strs[0])}] TJ` });
      }
      opShift.delete(op.s);
    }
    // Ops that only move along (nothing removed from them).
    for (const st of pt.strings) {
      if (!opShift.has(st.op.s)) continue;
      const k = st.op.s;
      const raw = parsed.src.slice(st.tok.s, st.tok.e);
      if (st.how === "TJ") {
        const arr = st.op.args.find((a) => a.t === "arr");
        if (arr) edits.push({ s: arr.s + 1, e: arr.s + 1, text: ` ${pre(k)}` });
      } else if (st.how === "Tj") edits.push({ s: st.op.s, e: st.op.e, text: `[${pre(k)}${raw}] TJ` });
      else if (st.how === "'") edits.push({ s: st.op.s, e: st.op.e, text: `T* [${pre(k)}${raw}] TJ` });
      else {
        const nums = st.op.args.filter((a) => a.t === "num") as { v: number }[];
        edits.push({ s: st.op.s, e: st.op.e, text: `${fmt(nums[0]?.v ?? 0)} Tw ${fmt(nums[1]?.v ?? 0)} Tc T* [${pre(k)}${raw}] TJ` });
      }
      opShift.delete(k);
    }
    // Back to front; at the same spot the replacement goes before the insert.
    edits.sort((a, b) => b.s - a.s || b.e - a.e);
    let src = parsed.src;
    for (const ed of edits) src = src.slice(0, ed.s) + ed.text + src.slice(ed.e);

    // 2) Draw the new text where the old began.
    let extra = "";
    for (const { glyph: g, text, font, size, m } of plans) {
      const key = page.node.newFontDictionary("DkSwap", font.ref).asString();
      const [r, gg, b] = g.color;
      extra +=
        `\nq ${fmt(r)} ${fmt(gg)} ${fmt(b)} rg BT ${key} ${fmt(size)} Tf ${fmt(g.hscale * 100)} Tz ${fmt(g.rise)} Ts ${g.render === 3 ? 3 : 0} Tr ` +
        `${m.map(fmt).join(" ")} Tm ${font.encodeText(text).toString()} Tj ET Q`;
    }

    // Original drawing wrapped in q/Q so its state can't leak into ours — and
    // balanced first: a page that leaves a "q … cm" open (or closes more than
    // it opened) would otherwise have the new name drawn through its leftover
    // transform, landing somewhere else on the page.
    const head = "q\n".repeat(pt.underQ + 1);
    const tail = "\nQ".repeat(pt.openQ) + "\nQ".repeat(pt.underQ + 1);
    const bytes = new Uint8Array([...(head + src + tail + extra + "\n")].map((c) => c.charCodeAt(0) & 255));
    const stream = doc.context.flateStream(bytes);
    page.node.set(L.PDFName.of("Contents"), doc.context.register(stream));
  }

  const out = await doc.save();
  return { blob: new Blob([out as BlobPart], { type: "application/pdf" }), count };
}

/** Where a piece of text starts on each page (bottom-left origin, points). For checks and tests. */
export async function whereIs(file: Blob | ArrayBuffer | Uint8Array, find: string): Promise<{ page: number; x: number; y: number }[]> {
  const { L, doc } = await open(file);
  const out: { page: number; x: number; y: number }[] = [];
  const re = matcher(find);
  if (!re) return out;
  const pages = doc.getPages();
  for (let p = 0; p < pages.length; p++) {
    try {
      const { src, fonts } = await pageSources(L, doc, pages[p]);
      const pt = readPage(src, fonts);
      for (const m of pt.text.matchAll(re)) {
        const gi = pt.owner.slice(m.index!, m.index! + m[0].length).find((x) => x >= 0);
        if (gi === undefined) continue;
        const at = apply(pt.glyphs[gi].m, 0, 0);
        out.push({ page: p, x: at.x, y: at.y });
      }
    } catch {
      /* skip */
    }
  }
  return out;
}
