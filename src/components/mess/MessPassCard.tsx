"use client";

import { ScanLine } from "lucide-react";
import type { Dispatch, RefObject, SetStateAction } from "react";
import { Corner } from "@/components/mess/QrSheet";
import { cx } from "@/components/ui";
import { fmtDayLong } from "@/lib/dates";
import type { CamuCafeteria } from "@/lib/native";

interface MessPassCardProps {
  caf: CamuCafeteria | undefined;
  grown: boolean;
  qrRef: RefObject<HTMLDivElement | null>;
  qrValue: string;
  setQrSheet: Dispatch<SetStateAction<boolean>>;
  svg: string;
  today: string;
}

export function MessPassCard({ caf, grown, qrRef, qrValue, setQrSheet, svg, today }: MessPassCardProps) {
  return (
    <div id="mess-pass" className="mx-5 mt-7 scroll-mt-[calc(var(--sat)+4.5rem)]">
      <div className="flex items-center gap-3">
        <span className="grid size-11 place-items-center rounded-2xl bg-mess-soft text-mess">
          <ScanLine size={21} />
        </span>
        <div>
          <p className="text-[18px] font-extrabold tracking-tight">Mess pass</p>
          <p className="text-[13px] text-muted">Hold it up at the counter, that&rsquo;s it</p>
        </div>
      </div>

      <div className="grid min-h-[70vh] place-items-center pt-7 pb-24">
        {qrValue ? (
          <div className="flex flex-col items-center">
            <div ref={qrRef} className={cx("mess-grow relative", grown && "in")}>
              {/* warm light behind the pass, breathing */}
              <span className="anim-halo pointer-events-none absolute -inset-8 rounded-[48px] bg-[radial-gradient(closest-side,rgba(242,135,31,0.5),transparent)] blur-xl" aria-hidden />
              {/* little dishes floating round it */}
              {(
                [
                  ["☕", "-top-6 -left-5", "0s"],
                  ["🍛", "-top-7 -right-4", "-1.2s"],
                  ["🍪", "-bottom-5 -left-6", "-2.1s"],
                  ["🥗", "-right-6 -bottom-6", "-0.6s"],
                ] as const
              ).map(([e, at, d]) => (
                <span
                  key={e}
                  aria-hidden
                  className={cx("anim-float pointer-events-none absolute z-[2] grid size-11 place-items-center rounded-2xl bg-surface text-[22px] shadow-[0_8px_18px_-10px_rgb(var(--shadow-ink)/0.7)]", at)}
                  style={{ "--d": d } as React.CSSProperties}
                >
                  {e}
                </span>
              ))}
              {/* the light running round the edge */}
              <div className="ring-spin relative rounded-[32px] p-[3px] shadow-[0_22px_46px_-16px_rgb(var(--shadow-ink)/0.6)]">
                <div className="relative overflow-hidden rounded-[29px] bg-white p-6">
                  <Corner className="left-2.5 top-2.5" />
                  <Corner className="right-2.5 top-2.5 rotate-90" />
                  <Corner className="bottom-2.5 left-2.5 -rotate-90" />
                  <Corner className="bottom-2.5 right-2.5 rotate-180" />
                  {svg ? (
                    <div
                      className="h-[240px] w-[240px] [&_svg]:h-full [&_svg]:w-full"
                      // qrcode returns a self-contained SVG; it carries no script.
                      dangerouslySetInnerHTML={{ __html: svg }}
                      aria-label="Cafeteria QR code"
                    />
                  ) : (
                    <div className="h-[240px] w-[240px] animate-pulse rounded-2xl bg-black/5" />
                  )}
                </div>
              </div>
            </div>
            <p className="mt-6 flex items-center gap-2 rounded-full bg-safe-soft px-3.5 py-1.5 text-[12.5px] font-bold text-safe">
              <span className="anim-pulse size-2 rounded-full bg-safe" /> Ready to scan · {fmtDayLong(today)}
            </p>
            {!caf?.qr && (
              <button
                onClick={() => setQrSheet(true)}
                className="mt-6 text-[12.5px] font-semibold text-mess underline-offset-2 active:underline"
              >
                Change pass
              </button>
            )}
          </div>
        ) : (
          <div className="lift w-full max-w-xs rounded-3xl bg-surface px-5 py-8 text-center">
            <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-mess-soft text-mess">
              <ScanLine size={26} />
            </span>
            <p className="mt-4 font-bold">No pass yet</p>
            <p className="mt-1 text-[13px] text-muted">
              Link Camu in Settings and your pass shows up here on its own, next to your attendance.
            </p>
            <button
              onClick={() => setQrSheet(true)}
              className="btn-paper mt-5 inline-flex h-11 items-center rounded-2xl px-5 text-[13.5px] font-bold text-muted"
            >
              Paste it yourself
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
