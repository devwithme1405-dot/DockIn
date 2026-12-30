import { open } from "@/lib/pdfSwap/open";

/**
 * Makes a PDF smaller by re-saving its big photos (JPEGs) at a sensible size
 * and quality. Text and drawings are untouched.
 */
export async function shrinkPdf(file: Blob, target: number): Promise<Blob> {
  if (file.size <= target) return file;
  const { L, doc } = await open(file);
  const { PDFName, PDFRawStream, PDFNumber } = L;
  for (const [quality, maxSide] of [
    [0.62, 1700],
    [0.5, 1300],
    [0.4, 1000],
  ] as const) {
    for (const [ref, obj] of doc.context.enumerateIndirectObjects()) {
      if (!(obj instanceof PDFRawStream)) continue;
      const d = obj.dict;
      if (d.lookupMaybe(PDFName.of("Subtype"), PDFName)?.asString() !== "/Image") continue;
      const filter = d.lookup(PDFName.of("Filter"));
      if (!(filter instanceof PDFName) || filter.asString() !== "/DCTDecode") continue;
      if (obj.contents.length < 60_000) continue;
      try {
        const bmp = await createImageBitmap(new Blob([obj.contents as BlobPart], { type: "image/jpeg" }));
        const k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(bmp.width * k));
        c.height = Math.max(1, Math.round(bmp.height * k));
        const ctx = c.getContext("2d");
        if (!ctx) continue;
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(bmp, 0, 0, c.width, c.height);
        bmp.close?.();
        const jpg = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", quality));
        if (!jpg || jpg.size >= obj.contents.length) continue;
        const next = doc.context.stream(new Uint8Array(await jpg.arrayBuffer()), {
          Type: "XObject",
          Subtype: "Image",
          Width: c.width,
          Height: c.height,
          ColorSpace: "DeviceRGB",
          BitsPerComponent: 8,
          Filter: "DCTDecode",
        });
        const smask = d.get(PDFName.of("SMask"));
        if (smask) next.dict.set(PDFName.of("SMask"), smask);
        doc.context.assign(ref, next);
        void PDFNumber;
      } catch {
        /* an image we can't redo stays as it was */
      }
    }
    const out = new Blob([(await doc.save()) as BlobPart], { type: "application/pdf" });
    if (out.size <= target) return out;
  }
  return new Blob([(await doc.save()) as BlobPart], { type: "application/pdf" });
}
