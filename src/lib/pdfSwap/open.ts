import type { PDFDict as PDFDictT, PDFDocument as PDFDocumentT, PDFNumber as PDFNumberT, PDFPage } from "pdf-lib";
import { type FontInfo, latin1, parseCMap } from "@/lib/pdfSwap/fonts";
import { type Lib, lib } from "@/lib/pdfSwap/lib";
import { readPage } from "@/lib/pdfSwap/page";
import { standardFor } from "@/lib/pdfSwap/standard";

export async function pageSources(lib: Lib, doc: PDFDocumentT, page: PDFPage) {
  const { PDFName, PDFDict, PDFArray, PDFRawStream, PDFNumber, decodePDFRawStream } = lib;
  const ctx = doc.context;
  const contents = page.node.Contents();
  const parts: Uint8Array[] = [];
  const list = contents instanceof PDFArray ? contents.asArray().map((x) => ctx.lookup(x)) : [contents];
  for (const c of list) {
    if (c instanceof PDFRawStream) parts.push(decodePDFRawStream(c).decode());
  }
  const joined = parts.map((p) => latin1(p)).join("\n");

  const resources =
    (page.node.Resources() as PDFDictT | undefined) ??
    (page.node.getInheritableAttribute(PDFName.of("Resources")) as PDFDictT | undefined);
  const fonts = new Map<string, FontInfo>();
  const fontDict = resources?.lookupMaybe(PDFName.of("Font"), PDFDict);
  if (fontDict) {
    for (const [key, ref] of fontDict.entries()) {
      const f = ctx.lookup(ref);
      if (!(f instanceof PDFDict)) continue;
      const sub = f.lookupMaybe(PDFName.of("Subtype"), PDFName)?.asString() ?? "";
      const base = f.lookupMaybe(PDFName.of("BaseFont"), PDFName)?.asString() ?? "";
      let toUni = new Map<number, string>();
      const tu = f.lookup(PDFName.of("ToUnicode"));
      if (tu instanceof PDFRawStream) {
        try {
          toUni = parseCMap(latin1(decodePDFRawStream(tu).decode()));
        } catch {
          /* no map: letters cannot be read for this font */
        }
      }
      let width: (c: number) => number = () => 500;
      const twoByte = sub === "/Type0";
      if (twoByte) {
        const enc = f.lookupMaybe(PDFName.of("Encoding"), PDFName)?.asString() ?? "";
        if (!/Identity/.test(enc)) continue; // other CMaps: not supported, leave alone
        const desc = f.lookupMaybe(PDFName.of("DescendantFonts"), PDFArray)?.lookup(0);
        const ws = new Map<number, number>();
        let dw = 1000;
        if (desc instanceof PDFDict) {
          const d = desc.lookupMaybe(PDFName.of("DW"), PDFNumber);
          if (d) dw = d.asNumber();
          const w = desc.lookupMaybe(PDFName.of("W"), PDFArray);
          if (w) {
            const items = w.asArray().map((x) => ctx.lookup(x));
            for (let k = 0; k < items.length; ) {
              const first = items[k];
              const next = items[k + 1];
              if (!(first instanceof PDFNumber)) {
                k++;
                continue;
              }
              if (next instanceof PDFArray) {
                next.asArray().forEach((x, j) => {
                  const n = ctx.lookup(x);
                  if (n instanceof PDFNumber) ws.set(first.asNumber() + j, n.asNumber());
                });
                k += 2;
              } else {
                const last = items[k + 1];
                const val = items[k + 2];
                if (last instanceof PDFNumber && val instanceof PDFNumber) {
                  for (let c = first.asNumber(); c <= last.asNumber() && c - first.asNumber() < 65536; c++) ws.set(c, val.asNumber());
                }
                k += 3;
              }
            }
          }
        }
        width = (c) => ws.get(c) ?? dw;
      } else {
        const fc = f.lookupMaybe(PDFName.of("FirstChar"), PDFNumber)?.asNumber() ?? 0;
        const arr = f.lookupMaybe(PDFName.of("Widths"), PDFArray);
        const widths = arr ? arr.asArray().map((x) => (ctx.lookup(x) as PDFNumberT)?.asNumber?.() ?? 0) : [];
        const missing =
          (f.lookupMaybe(PDFName.of("FontDescriptor"), PDFDict)?.lookupMaybe(PDFName.of("MissingWidth"), PDFNumber)?.asNumber() ?? 0) || 500;
        if (widths.length) width = (c) => widths[c - fc] ?? missing;
        else {
          // The 14 standard fonts (and files that lean on them) give no widths:
          // use the standard metrics, not a flat guess that drifts along the line.
          const std = lib.StandardFontEmbedder.for(
            standardFor(lib, base.replace(/^\/?([A-Z]{6}\+)?/, "")) as unknown as Parameters<typeof lib.StandardFontEmbedder.for>[0],
          );
          const cache = new Map<number, number>();
          width = (c) => {
            let w = cache.get(c);
            if (w === undefined) {
              try {
                w = std.widthOfTextAtSize(String.fromCharCode(c), 1000) || missing;
              } catch {
                w = missing;
              }
              cache.set(c, w);
            }
            return w;
          };
        }
      }
      fonts.set(key.asString().slice(1), { twoByte, toUni, width, baseName: base });
    }
  }
  return { src: joined, fonts };
}

export async function open(file: Blob | ArrayBuffer | Uint8Array) {
  const L = await lib();
  const bytes = file instanceof Blob ? new Uint8Array(await file.arrayBuffer()) : file instanceof Uint8Array ? file : new Uint8Array(file);
  try {
    return { L, doc: await L.PDFDocument.load(bytes, { updateMetadata: false }) };
  } catch (e) {
    if (/encrypt/i.test(String(e))) throw new PdfSwapError("This PDF is locked, so it can't be edited. Ask for the Word file.");
    throw new PdfSwapError("That PDF could not be opened.");
  }
}

export class PdfSwapError extends Error {}

/** All the text in a PDF (for finding the name and counting it). Empty for scans. */
export async function readPdfText(file: Blob | ArrayBuffer | Uint8Array): Promise<string> {
  const { L, doc } = await open(file);
  const out: string[] = [];
  for (const page of doc.getPages()) {
    try {
      const { src, fonts } = await pageSources(L, doc, page);
      out.push(readPage(src, fonts).text);
    } catch {
      /* a page we can't read just adds nothing */
    }
  }
  return out.join("\n\n");
}
