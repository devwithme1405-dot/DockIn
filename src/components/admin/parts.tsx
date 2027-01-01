"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ArrowDownRight, ArrowUpRight, RefreshCw, TriangleAlert, X } from "lucide-react";
import { useBackClose } from "@/lib/backClose";
import { change } from "@/lib/adminApi";
import { cx } from "../ui";
import { useTick } from "./data";

/** Thousands the Indian way: 1,23,456. */
export const fmt = (n: number | null | undefined) => (n === null || n === undefined ? "–" : n.toLocaleString("en-IN"));
export const many = (n: number, one: string, more = `${one}s`) => `${fmt(n)} ${n === 1 ? one : more}`;
export type Tone = "good" | "warn" | "bad" | "accent";

// ------------------------------------------------------------------ panels

export function Panel({ title, sub, action, children, className, flush }: { title?: ReactNode; sub?: ReactNode; action?: ReactNode; children?: ReactNode; className?: string; flush?: boolean }) {
  return (
    <section className={cx("ad-panel", className)} aria-label={typeof title === "string" ? title : undefined}>
      {title && (
        <header className="ad-phead">
          <div>
            <h2>{title}</h2>
            {sub && <p>{sub}</p>}
          </div>
          {action}
        </header>
      )}
      {flush ? <div className={cx(title ? "pt-2.5" : "")}>{children}</div> : <div className="ad-pbody">{children}</div>}
    </section>
  );
}

/** One line of a list. With `onClick` the whole line is the button. */
export function Row({ icon, tone, title, sub, right, onClick, label }: { icon?: ReactNode; tone?: Tone; title: ReactNode; sub?: ReactNode; right?: ReactNode; onClick?: () => void; label?: string }) {
  const inside = (
    <>
      {icon && <span className={cx("ad-chipicon", tone)}>{icon}</span>}
      <span className="grow">
        <b className="block">{title}</b>
        {sub && <small>{sub}</small>}
      </span>
      {right}
    </>
  );
  return onClick ? (
    <button type="button" className="ad-row" onClick={onClick} aria-label={label}>
      {inside}
    </button>
  ) : (
    <div className="ad-row">{inside}</div>
  );
}

// ------------------------------------------------------------------ numbers

/** How much a number moved ("7% since yesterday"): up is good, unless it counts something bad. */
export function Delta({ now, was, bad, than }: { now: number; was: number; bad?: boolean; than: string }) {
  const pct = change(now, was);
  if (pct === null) return <>{now ? `none ${than}` : `none ${than} either`}</>;
  if (pct === 0) return <>no change {than}</>;
  const up = pct > 0;
  return (
    <>
      <span className={cx("inline-flex items-center gap-0.5 align-[-0.15em]", up !== !!bad ? "ad-up" : "ad-down")}>
        {up ? <ArrowUpRight size={15} strokeWidth={2.6} /> : <ArrowDownRight size={15} strokeWidth={2.6} />}
        {Math.abs(pct)}%
      </span>{" "}
      {than}
    </>
  );
}

export function Metric({ label, value, note, spark, onClick, tone }: { label: string; value: ReactNode; note?: ReactNode; spark?: ReactNode; onClick?: () => void; tone?: Tone }) {
  const inside = (
    <>
      <span>{label}</span>
      <strong style={tone ? { color: `var(--${tone === "good" ? "safe" : tone === "bad" ? "danger" : tone})` } : undefined}>{value}</strong>
      {note && <em>{note}</em>}
      {spark}
    </>
  );
  return onClick ? (
    <button type="button" className="ad-metric" onClick={onClick}>
      {inside}
    </button>
  ) : (
    <div className="ad-metric">{inside}</div>
  );
}

export const Metrics = ({ children, n = 4 }: { children: ReactNode; n?: number }) => (
  <section className="ad-panel ad-metrics" style={{ ["--n" as string]: n }}>
    {children}
  </section>
);

/** A share of a whole, with the numbers said in full. */
export function Meter({ label, n, of, bad, note }: { label: ReactNode; n: number; of: number; bad?: boolean; note?: ReactNode }) {
  const pct = of > 0 ? Math.round((n / of) * 100) : 0;
  return (
    <div className="ad-meter">
      <span>{label}</span>
      <b>
        {of > 0 ? `${pct}%` : "–"} <small>{note ?? `${fmt(n)} of ${fmt(of)}`}</small>
      </b>
      <div className="ad-bar">
        <i className={bad ? "bad" : undefined} style={{ width: `${Math.min(100, pct)}%` }} />
      </div>
    </div>
  );
}

export const Tag = ({ children, tone, title }: { children: ReactNode; tone?: Tone; title?: string }) => (
  <span className={cx("ad-tag", tone)} title={title}>
    {children}
  </span>
);

export const LiveDot = ({ on = true }: { on?: boolean }) => <span className={cx("ad-live", on && "on")} aria-hidden />;

// ------------------------------------------------------------------ waiting, nothing, trouble

export function Bones({ heights = [96, 260, 180] }: { heights?: number[] }) {
  return (
    <div className="ad-stack" role="status" aria-label="Loading">
      {heights.map((h, i) => (
        <div key={i} className="ad-bone" style={{ height: h }} />
      ))}
    </div>
  );
}

export function Failed({ error, retry }: { error: string; retry: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-10 text-center" role="alert">
      <span className="ad-chipicon bad">
        <TriangleAlert size={19} />
      </span>
      <p className="max-w-sm text-muted">{error}</p>
      <button type="button" onClick={retry} className="ad-btn small">
        Try again
      </button>
    </div>
  );
}

export function Nothing({ icon, title, sub }: { icon: ReactNode; title: string; sub?: string }) {
  return (
    <div className="flex flex-col items-center px-6 py-11 text-center">
      <span className="ad-chipicon good mb-3">{icon}</span>
      <p className="text-[16px] font-bold">{title}</p>
      {sub && <p className="mt-0.5 max-w-xs text-[14.5px] text-muted">{sub}</p>}
    </div>
  );
}

/** What a question shows while it has no answer: its bones, or what went wrong. */
export function Waiting({ of, heights }: { of: { error: string | null; reload: () => unknown }; heights?: number[] }) {
  return of.error ? (
    <section className="ad-panel">
      <Failed error={of.error} retry={() => void of.reload()} />
    </section>
  ) : (
    <Bones heights={heights} />
  );
}

/** "Updated 12 s ago", and the button to ask again. */
export function Fresh({ at, loading, reload, error }: { at: number | null; loading: boolean; reload: () => unknown; error?: string | null }) {
  useTick(5000);
  // eslint-disable-next-line react-hooks/purity -- a relative time, drawn again by useTick
  const s = at ? Math.round((Date.now() - at) / 1000) : null;
  const said = error ? "Could not refresh" : s === null ? "Loading" : s < 8 ? "Updated just now" : s < 60 ? `Updated ${s} s ago` : `Updated ${Math.floor(s / 60)} min ago`;
  return (
    <button type="button" onClick={() => void reload()} className="inline-flex items-center gap-1.5 rounded-lg hover:text-text" aria-label={`${said}. Refresh`}>
      <RefreshCw size={14} className={loading ? "animate-spin" : undefined} /> {said}
    </button>
  );
}

// ------------------------------------------------------------------ controls

type Options<T extends string> = readonly (readonly [T, string, (number | undefined)?])[];

/** A few views of one thing. */
export function Seg<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: Options<T>; label: string }) {
  return (
    <div className="ad-seg" role="tablist" aria-label={label}>
      {options.map(([k, name, n]) => (
        <button key={k} type="button" role="tab" aria-selected={value === k} onClick={() => onChange(k)}>
          {name}
          {!!n && <span className="ad-dot">{n > 99 ? "99+" : n}</span>}
        </button>
      ))}
    </div>
  );
}

/** A filter with many choices; on a phone it slides. */
export function Chips<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: Options<T>; label: string }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, []);
  return (
    <div ref={box} className="ad-chips" role="group" aria-label={label}>
      {options.map(([k, name, n]) => (
        <button key={k} type="button" className="ad-chip" aria-pressed={value === k} onClick={() => onChange(k)}>
          {name}
          {!!n && <b>{fmt(n)}</b>}
        </button>
      ))}
    </div>
  );
}

export function Switch({ on, onChange, disabled, label }: { on: boolean; onChange: (v: boolean) => void; disabled?: boolean; label: string }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)} className="ad-switch" />;
}

// ------------------------------------------------------------------ on top

const Top = ({ children }: { children: ReactNode }) => (typeof document === "undefined" ? null : createPortal(<div className="ad" style={{ display: "contents" }}>{children}</div>, document.body));

function useEscape(open: boolean, close: () => void) {
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      e.preventDefault();
      close();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open, close]);
}
/** The page behind stays where it is. */
function useStill(open: boolean) {
  useEffect(() => {
    if (!open) return;
    const was = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => void (document.body.style.overflow = was);
  }, [open]);
}

/** A panel from the right; the whole screen on a phone. */
export function Drawer({ onClose, title, children, inAddress = false }: { onClose: () => void; title: string; children: ReactNode; /** It has an address of its own, so Back closes it already. */ inAddress?: boolean }) {
  useBackClose(!inAddress, onClose);
  useEscape(true, onClose);
  useStill(true);
  return (
    <Top>
      <div className="ad-shade" onClick={onClose} />
      <aside className="ad-drawer" role="dialog" aria-label={title}>
        <header className="ad-dhead">
          <button type="button" onClick={onClose} aria-label="Close" className="ad-icon">
            <X size={21} />
          </button>
          <h2>{title}</h2>
        </header>
        <div className="ad-dbody">{children}</div>
      </aside>
    </Top>
  );
}

/** Something small to fill in or to agree to. */
export function Dialog({ onClose, title, children }: { onClose: () => void; title: string; children: ReactNode }) {
  useEscape(true, onClose);
  useBackClose(true, onClose);
  useStill(true);
  return (
    <Top>
      <div className="ad-shade" style={{ zIndex: 90 }} onClick={onClose} />
      <div className="ad-dialog" role="alertdialog" aria-label={title}>
        <h2 className="text-[20px] leading-tight font-bold">{title}</h2>
        {children}
      </div>
    </Top>
  );
}

/** Asks before something that cannot be taken back. */
export function useConfirm() {
  const [ask, setAsk] = useState<{ title: string; body: string; yes: string; danger: boolean; answer: (v: boolean) => void } | null>(null);
  const confirm = useCallback((title: string, body: string, yes: string, danger = true) => new Promise<boolean>((answer) => setAsk({ title, body, yes, danger, answer })), []);
  const end = (v: boolean) => {
    ask?.answer(v);
    setAsk(null);
  };
  const node = ask && (
    <Dialog title={ask.title} onClose={() => end(false)}>
      <p className="mt-2 text-muted">{ask.body}</p>
      <div className="mt-5 flex gap-2.5">
        <button type="button" onClick={() => end(false)} className="ad-btn flex-1">
          Cancel
        </button>
        <button type="button" autoFocus onClick={() => end(true)} className={cx("ad-btn flex-1", ask.danger ? "danger" : "main")}>
          {ask.yes}
        </button>
      </div>
    </Dialog>
  );
  return { confirm, node };
}
