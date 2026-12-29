"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Sheet } from "@/components/ui";

const drawn = new Map<string, string>();

/** The pass as a picture, drawn once per value. */
export function usePassSvg(value: string): string {
  const [svg, setSvg] = useState(() => drawn.get(value) ?? "");
  useEffect(() => {
    if (!value) return;
    let alive = true;
    void (drawn.has(value) ? Promise.resolve(drawn.get(value)!) : QRCode.toString(value, { type: "svg", margin: 1, errorCorrectionLevel: "M" }))
      .then((s) => {
        drawn.set(value, s);
        if (alive) setSvg(s);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [value]);
  return value ? svg : "";
}

export function PassQr({ svg, className }: { svg: string; className: string }) {
  return (
    <span
      role="img"
      aria-label="Mess pass QR code"
      className={`block bg-white [&_svg]:block [&_svg]:h-full [&_svg]:w-full ${className}`}
      // qrcode returns a self-contained SVG; it carries no script.
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

/** The pass at a size a scanner likes, over whatever you were doing. */
export function PassSheet({ open, onClose, svg, name }: { open: boolean; onClose: () => void; svg: string; name?: string }) {
  return (
    <Sheet open={open} onClose={onClose} title="Mess pass">
      <div className="flex flex-col items-center pb-3 text-center">
        <PassQr svg={svg} className="size-[230px] rounded-3xl border border-line p-3" />
        {name && <p className="mt-4 text-[18px] font-bold">{name}</p>}
        <p className="text-[15px] text-muted">Hold it up at the counter</p>
      </div>
    </Sheet>
  );
}
