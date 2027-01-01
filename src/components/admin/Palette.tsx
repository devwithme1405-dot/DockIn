"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Megaphone, Moon, Power, Search, ShieldAlert } from "lucide-react";
import { useBackClose } from "@/lib/backClose";
import { students, type Student } from "@/lib/adminApi";
import { Avatar, cx } from "../ui";
import { ALL } from "./nav";
import { go, openStudent } from "./route";

interface Hit {
  id: string;
  icon: ReactNode;
  name: string;
  what: string;
  run: () => void;
}

/** Ctrl K: any page, any student, and the few things done in a hurry. */
export function Palette({ onClose, onTheme }: { onClose: () => void; onTheme: () => void }) {
  const [q, setQ] = useState("");
  const [at, setAt] = useState(0);
  const [found, setFound] = useState<{ q: string; rows: Student[] }>({ q: "", rows: [] });
  const w = q.trim().toLowerCase();
  useBackClose(true, onClose);
  useEffect(() => {
    if (w.length < 2) return;
    let here = true;
    const id = window.setTimeout(() => {
      students(w, "all", "recent", 6)
        .then((r) => here && setFound({ q: w, rows: r.rows }))
        .catch(() => {});
    }, 180);
    return () => {
      here = false;
      window.clearTimeout(id);
    };
  }, [w]);

  const quick: Hit[] = [
    { id: "q-banner", icon: <Megaphone size={18} />, name: "Put a banner on Today", what: "Notify", run: () => go("notify", "banner") },
    { id: "q-off", icon: <Power size={18} />, name: "Switch a feature off", what: "Control", run: () => go("control") },
    { id: "q-risk", icon: <ShieldAlert size={18} />, name: "Suspicious accounts", what: "Safety", run: () => go("safety", "flagged") },
    { id: "q-theme", icon: <Moon size={18} />, name: "Light or dark", what: "Look", run: onTheme },
  ];
  const fits = (h: { name: string; also?: string }) => !w || h.name.toLowerCase().includes(w) || !!h.also?.includes(w);
  const hits: Hit[] = [
    ...(w.length > 1 && w.startsWith(found.q) ? found.rows.map((u) => ({ id: u.id, icon: <Avatar name={u.name || u.username} avatar={u.avatar ?? undefined} size={30} />, name: u.name || u.username, what: u.enrollment ?? u.username, run: () => openStudent(u.id) })) : []),
    ...ALL.filter((n) => fits({ name: n.label, also: n.also })).map((n) => ({ id: n.page, icon: <n.icon size={18} />, name: n.label, what: "Page", run: () => go(n.page) })),
    ...quick.filter(fits),
  ];
  const pick = (h: Hit | undefined) => {
    if (!h) return;
    onClose();
    // After the palette's own step back in history, so the new place is not undone by it.
    window.setTimeout(h.run, 60);
  };

  return createPortal(
    <div className="ad" style={{ display: "contents" }}>
      <div className="ad-shade" style={{ zIndex: 90 }} onClick={onClose} />
      <div className="ad-palette" role="dialog" aria-label="Search">
        <label>
          <Search size={20} />
          <input
            autoFocus
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setAt(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                setAt((i) => (i + (e.key === "ArrowDown" ? 1 : hits.length - 1)) % Math.max(1, hits.length));
              } else if (e.key === "Enter") pick(hits[at]);
              else if (e.key === "Escape") onClose();
            }}
            placeholder="A student, a page, something to do"
            aria-label="Search everything"
            autoComplete="off"
          />
        </label>
        <div className="ad-hits" role="listbox" aria-label="Results">
          {hits.map((h, i) => (
            <button key={h.id} type="button" role="option" aria-selected={i === at} className={cx("ad-hit", i === at && "on")} onPointerMove={() => setAt(i)} onClick={() => pick(h)}>
              <span className="grid w-8 flex-none place-items-center text-muted">{h.icon}</span>
              <span className="truncate">{h.name}</span>
              <small>{h.what}</small>
            </button>
          ))}
          {!hits.length && <p className="px-4 py-8 text-center text-muted">Nothing found for &ldquo;{q.trim()}&rdquo;</p>}
        </div>
      </div>
    </div>,
    document.body,
  );
}
