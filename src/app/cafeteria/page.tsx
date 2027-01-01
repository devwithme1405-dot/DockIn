"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Pencil } from "lucide-react";
import QRCode from "qrcode";
import { ConnectCamu } from "@/components/College";
import { HeroHeader } from "@/components/PageHeader";
import { CampusMess, type MessMeal } from "@/components/campus/Mess";
import { camuLine, mealLine } from "@/components/mess/MealCard";
import { MenuSheet } from "@/components/mess/MenuSheet";
import { QrSheet } from "@/components/mess/QrSheet";
import { useCampus } from "@/lib/campus/flag";
import { syncCollege, useCollege } from "@/lib/college";
import { fmtDay, fmtTime, toDateStr } from "@/lib/dates";
import { dishesOf, foodLines, mealWindow, menuDay, tidyTime } from "@/lib/meals";
import { currentMeal, dayHasFood, MEALS, menuForDay } from "@/lib/mess";
import { passRequested, SHOW_PASS, takePassRequest } from "@/lib/messPass";
import { isOffline } from "@/lib/net";
import { getProfile } from "@/lib/repo";
import { TAB_SHOWN } from "@/lib/tabs";
import { MessPassCard } from "@/components/mess/MessPassCard";
import { MenuEditor } from "@/components/mess/MenuEditor";

/** The lid, drawn rather than shipped as an image so it stays crisp on any screen. */
function Cloche() {
  return (
    <svg
      viewBox="0 0 64 64"
      className="anim-float h-14 w-14 shrink-0 text-on-ink drop-shadow-[0_3px_5px_rgba(40,15,0,0.45)]"
      aria-hidden
    >
      <circle cx="32" cy="11" r="3.4" fill="currentColor" />
      <path d="M32 14 v4.5" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      <path d="M9 45 a23 21 0 0 1 46 0 z" fill="currentColor" />
      <rect x="5" y="45" width="54" height="5" rx="2.5" fill="currentColor" />
      <path d="M19 41 a15 13 0 0 1 17 -7" stroke="#8f4a22" strokeWidth="2.6" fill="none" strokeLinecap="round" opacity="0.35" />
    </svg>
  );
}

const PASS_KEY = "dockin-mess-pass-svg";
let passCache: { value: string; svg: string } | null = null;
const onPassCache = () => () => {};
function cachedPass(): { value: string; svg: string } | null {
  if (passCache) return passCache;
  try {
    const raw = localStorage.getItem(PASS_KEY);
    passCache = raw ? (JSON.parse(raw) as { value: string; svg: string }) : null;
  } catch {
    passCache = null;
  }
  return passCache;
}

export default function CafeteriaPage() {
  const profile = useLiveQuery(() => getProfile(), []);
  const { state, native } = useCollege();
  const campus = useCampus();
  const today = toDateStr();
  const weekday = new Date().getDay();
  // The clock, ticking each minute: this tab stays alive in the background, so
  // "Serving now" must follow the real time, not the moment it first opened.
  const [minute, setMinute] = useState(() => Math.floor(Date.now() / 60000));
  /** Counts each time this page comes up again, within one minute too. */
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setMinute(Math.floor(Date.now() / 60000)), 20000);
    const wake = () => {
      setMinute(Math.floor(Date.now() / 60000));
      setShown((n) => n + 1);
    };
    window.addEventListener(TAB_SHOWN, wake);
    document.addEventListener("visibilitychange", wake);
    return () => {
      window.clearInterval(id);
      window.removeEventListener(TAB_SHOWN, wake);
      document.removeEventListener("visibilitychange", wake);
    };
  }, []);
  const nowHm = (() => {
    const d = new Date(minute * 60000);
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  })();
  const nowMin = Number(nowHm.slice(0, 2)) * 60 + Number(nowHm.slice(3));
  const active = currentMeal(nowHm);

  const caf = state.camu?.connected ? state.camu.cafeteria : undefined;
  const camuMeals = caf?.meals ?? [];
  const fromCamu = camuMeals.length > 0;
  // Past midnight the menu we hold is yesterday's: today's is asked for, and until it is here ours says whose it is.
  const day = fromCamu ? menuDay(state.camu) : "";
  const old = !!day && day < today;

  const manualMenu = profile?.messMenu;
  const todayManual = menuForDay(manualMenu, weekday);
  const hasManual = dayHasFood(todayManual);

  const [qrSheet, setQrSheet] = useState(false);
  const [menuSheet, setMenuSheet] = useState(false);

  // Pull the cafeteria the moment it is opened when Camu is connected but the
  // menu has not arrived yet (a fresh install, or a sync older than the feature).
  const pulled = useRef(false);
  const [pulling, setPulling] = useState(false);
  useEffect(() => {
    if (pulled.current) return;
    // Offline there is nothing to fetch: show what's saved, no loading bones.
    if (state.camu?.connected && !caf?.meals?.length && !isOffline()) {
      pulled.current = true;
      void Promise.resolve().then(() => setPulling(true));
      void Promise.resolve(syncCollege())
        .catch(() => {})
        .finally(() => setPulling(false));
    }
  }, [state.camu?.connected, caf?.meals?.length]);

  // A new day, a new menu. Asked for while the page is being looked at, and again every few minutes if it does not come.
  const asked = useRef(0);
  useEffect(() => {
    if (!old || isOffline() || document.visibilityState !== "visible" || window.location.pathname !== "/cafeteria") return;
    if (minute - asked.current < 4) return;
    // Bones the first time only: later tries are quiet.
    if (!asked.current) void Promise.resolve().then(() => setPulling(true));
    asked.current = minute;
    void Promise.resolve(syncCollege())
      .catch(() => {})
      .finally(() => setPulling(false));
  }, [old, minute, shown]);

  // The pass — Camu's live one, else the pasted fallback — drawn once.
  const qrValue = (caf?.qr || profile?.messQr || "").trim();
  // Drawn once and remembered (memory + phone storage), so the pass is there
  // instantly every time — no blank square while it is generated.
  const remembered = useSyncExternalStore(onPassCache, cachedPass, () => null);
  const [fresh, setDrawn] = useState<{ value: string; svg: string } | null>(null);
  const drawn = fresh ?? remembered;
  const svg = drawn && drawn.value === qrValue ? drawn.svg : "";
  useEffect(() => {
    if (!qrValue || (drawn && drawn.value === qrValue)) return;
    let alive = true;
    QRCode.toString(qrValue, { type: "svg", margin: 1, errorCorrectionLevel: "M" })
      .then((s) => {
        if (!alive) return;
        const next = { value: qrValue, svg: s };
        passCache = next;
        try {
          localStorage.setItem(PASS_KEY, JSON.stringify(next));
        } catch {
          /* memory only */
        }
        setDrawn(next);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [qrValue, drawn]);

  // Grows once as it scrolls into view — an IntersectionObserver flips a class
  // and CSS does the rest. No per-scroll-frame rect reads or style writes, so it
  // stays smooth on budget phones (the old per-frame transform made it stutter).
  const qrRef = useRef<HTMLDivElement>(null);
  const [grown, setGrown] = useState(false);
  useEffect(() => {
    const el = qrRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        const e = entries[0];
        if (e) setGrown(e.isIntersecting && e.intersectionRatio >= 0.3);
      },
      { threshold: [0, 0.3, 0.6] },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [svg]);

  // "Show my mess pass" from the offline sheet or Today: bring it into view as
  // soon as this tab is the one on screen.
  useEffect(() => {
    const go = () => {
      const el = document.getElementById("mess-pass");
      if (!el || el.offsetParent === null || !passRequested()) return;
      takePassRequest();
      requestAnimationFrame(() => el.scrollIntoView({ block: "start", behavior: "smooth" }));
    };
    go();
    window.addEventListener(SHOW_PASS, go);
    window.addEventListener(TAB_SHOWN, go);
    return () => {
      window.removeEventListener(SHOW_PASS, go);
      window.removeEventListener(TAB_SHOWN, go);
    };
  }, []);

  if (campus) {
    const meals: MessMeal[] = fromCamu
      ? camuMeals.map((m) => ({
          name: m.meal || m.label,
          window: mealWindow(m.label || ""),
          time: tidyTime((m.label || "").replace(m.meal, "").trim()),
          dishes: dishesOf(foodLines(m.items)),
        }))
      : hasManual
        ? MEALS.filter((m) => todayManual[m.key]).map((m) => {
            const from = Number(m.from.slice(0, 2)) * 60 + Number(m.from.slice(3));
            const long = { breakfast: 210, lunch: 180, snacks: 90, dinner: 180 }[m.key as string] ?? 120;
            return { name: m.label, window: [from, from + long] as [number, number], time: fmtTime(m.from), dishes: dishesOf([todayManual[m.key] as string]) };
          })
        : [];
    return (
      <>
        <CampusMess
          meals={meals}
          facility={fromCamu ? caf?.facility : undefined}
          loading={(!fromCamu || old) && pulling}
          old={old ? fmtDay(day) : undefined}
          linked={!!state.camu?.connected}
          hasQr={!!qrValue}
          svg={svg}
          ownQr={!caf?.qr}
          manual={!fromCamu}
          top={
            native && !fromCamu && !state.camu?.connected ? (
              <div className="px-5">
                <ConnectCamu />
              </div>
            ) : null
          }
          onQr={() => setQrSheet(true)}
          onMenu={() => setMenuSheet(true)}
        />
        <QrSheet open={qrSheet} onClose={() => setQrSheet(false)} value={profile?.messQr ?? ""} />
        <MenuSheet open={menuSheet} onClose={() => setMenuSheet(false)} menu={manualMenu} startDay={weekday} plain />
      </>
    );
  }

  return (
    <div className="page-wash min-h-dvh">
      {/* The leather plate is the title (same place as every tab's); the name
          slides into a slim bar once it has scrolled away. */}
      <HeroHeader
        title="Cafeteria"
        art={<Cloche />}
        subtitle={fromCamu ? camuLine(camuMeals, nowMin) : mealLine(nowHm)}
        right={
          !fromCamu ? (
            <button
              onClick={() => setMenuSheet(true)}
              aria-label="Edit the mess menu"
              className="grid size-10 place-items-center rounded-full bg-black/15 text-on-ink active:scale-95"
            >
              <Pencil size={18} />
            </button>
          ) : undefined
        }
      />

      {native && !fromCamu && !state.camu?.connected && (
        <div className="mt-4 px-5">
          <ConnectCamu />
        </div>
      )}

      {/* today's menu */}
      <MenuEditor active={active} caf={caf} camuMeals={camuMeals} fromCamu={fromCamu} hasManual={hasManual} nowHm={nowHm} nowMin={nowMin} pulling={pulling} setMenuSheet={setMenuSheet} today={today} todayManual={todayManual} />

      {/* mess pass */}
      <MessPassCard caf={caf} grown={grown} qrRef={qrRef} qrValue={qrValue} setQrSheet={setQrSheet} svg={svg} today={today} />

      <QrSheet open={qrSheet} onClose={() => setQrSheet(false)} value={profile?.messQr ?? ""} />
      <MenuSheet open={menuSheet} onClose={() => setMenuSheet(false)} menu={manualMenu} startDay={weekday} />
    </div>
  );
}
