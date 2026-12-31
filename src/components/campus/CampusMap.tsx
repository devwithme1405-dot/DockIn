"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, LocateFixed, Maximize, MessageCircle, Minus, Moon, Play, Plus, Search, Sun, X } from "lucide-react";
import { useLiveQuery } from "dexie-react-hooks";
import { Avatar, cx, useToast } from "@/components/ui";
import { gradientOf, parseAvatar } from "@/lib/avatars";
import { classesOn, useCollege } from "@/lib/college";
import { toDateStr } from "@/lib/dates";
import { classesFor } from "@/lib/freeNow";
import { useFriendStats } from "@/lib/friendStats";
import { isNativeApp } from "@/lib/native";
import { isIOSWeb } from "@/lib/webApp";
import { getProfile } from "@/lib/repo";
import { skyAt } from "@/lib/campus/sky";
import { CampusMap as Engine } from "@/lib/campus/map/engine";
import { icon, KIND_COLOR, Pins, type Face } from "@/lib/campus/map/pins";
import { hideMe, pullMap, putMe, useMap } from "@/lib/campus/map/people";
import { CREDIT, NORTH, placeAt, placeById, PLACES, searchPlaces, type Kind, type Place } from "@/lib/campus/map/places";
import { lasts, placeName, publicPlace, readFix, whereIs, type Spot } from "@/lib/campus/map/where";
import type { Friend } from "@/lib/types";
import { takePlace } from "@/lib/campus/map/open";
import { useWide } from "@/lib/campus/wide";
import { headArt, lookFrom, personArt } from "./art";
import { GUIDE, MapTour } from "./MapTour";
import { useMinute } from "./Scene";

const FILTERS: [Kind | null, string][] = [
  [null, "All"],
  ["food", "Food"],
  ["study", "Classes"],
  ["sport", "Sports"],
  ["hostel", "Hostels"],
  ["spot", "Hangouts"],
  ["service", "Services"],
];
const TINT = ["#ffd9bd", "#cfe5f7", "#cdeadb", "#ffd3da", "#ffe9a8"];

/** The character someone picked, as "hair-skin-shirt". */
function lookOf(s: string | null | undefined) {
  if (!s) return null;
  const [hair, skin, shirt] = s.split("-").map(Number);
  return { art: headArt(lookFrom({ hair, skin, shirt })), tint: TINT[shirt] ?? TINT[0] };
}

interface Person {
  id: string;
  name: string;
  avatar?: string;
  look: string | null;
  spot: Spot | null;
  me?: boolean;
}

function faceOf(p: Person): Face {
  const base = { id: p.id, name: p.name, place: p.spot?.place ?? undefined, at: p.spot?.at, me: p.me };
  const a = parseAvatar(p.avatar, p.name);
  if (a.kind === "photo" && a.url) return { ...base, art: null, photo: a.url, tint: "#dfe4da" };
  const l = lookOf(p.look);
  if (l) return { ...base, ...l };
  return { ...base, art: null, letter: a.emoji ?? (p.name.trim()[0] ?? "?").toUpperCase(), tint: gradientOf(a.palette) };
}

function Head({ p, size }: { p: Person; size: number }) {
  const l = parseAvatar(p.avatar, p.name).kind === "photo" ? null : lookOf(p.look);
  if (!l) return <Avatar name={p.name} avatar={p.avatar} size={size} />;
  return (
    <span aria-hidden className="block shrink-0 overflow-hidden rounded-full" style={{ width: size, height: size, background: l.tint }}>
      <svg viewBox="-17 -20 34 34" width={size} height={size} dangerouslySetInnerHTML={{ __html: l.art }} />
    </span>
  );
}

/**
 * The campus, and the friends who chose to be seen on it. Nothing is shared
 * until the person switches it on here; then it is a place's name, for two hours.
 */
export function CampusMap({ friends, me, shown, onDrawn, onClose, onChat }: {
  friends: Friend[];
  me: string;
  /** Nothing covers it any more: time for the camera to come down. */
  shown: boolean;
  /** The campus is on the screen, or never will be. */
  onDrawn: () => void;
  onClose: () => void;
  onChat: (id: string) => void;
}) {
  const toast = useToast();
  const minute = useMinute();
  const map = useMap();
  const stats = useFriendStats();
  const { state } = useCollege();
  const profile = useLiveQuery(() => getProfile(), []);
  const canvas = useRef<HTMLCanvasElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLElement>(null);
  const needle = useRef<SVGSVGElement>(null);
  const engine = useRef<Engine | null>(null);
  const pins = useRef<Pins | null>(null);
  const [ready, setReady] = useState<"" | "yes" | "no">("");
  const [open, setOpen] = useState<Place | null>(null);
  const [only, setOnly] = useState<Kind | null>(null);
  const [q, setQ] = useState("");
  const wide = useWide();
  /** A laptop's sheet stands on the left: this much of the map is behind it. */
  const coveredRef = useRef(0);
  useEffect(() => {
    coveredRef.current = wide ? 400 : 0;
  }, [wide]);
  /** Leaning down for the view with height in it. */
  const [tall, setTall] = useState(false);
  /** The engine and the ground it listens on, while the tour runs. */
  const [tour, setTour] = useState<{ engine: Engine; world: HTMLElement } | null>(null);
  const [night, setNight] = useState(() => skyAt(new Date().getHours() * 60 + new Date().getMinutes()).night);
  const dark = useRef(night);
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState(false);
  const [dot, setDot] = useState<[number, number] | null>(null);
  /** Exactly where I tapped "I'm here" (a hostel wing): shown to me, never sent. */
  const [exact, setExact] = useState<string | null>(null);

  const mine = map.mine;
  const on = !!mine;

  // ---------- who is where ----------
  const people = useMemo(() => {
    const now = new Date();
    const today = toDateStr(now);
    const byId = new Map(friends.map((f) => [f.id, f]));
    const list: Person[] = [];
    for (const r of map.rows) {
      const f = byId.get(r.user_id);
      if (f) list.push({ id: f.id, name: f.name, avatar: f.avatar, look: r.look, spot: whereIs(r, classesFor(stats?.get(f.id) ?? null, today), now) });
    }
    return list.sort((a, b) => Number(!!b.spot) - Number(!!a.spot) || a.name.localeCompare(b.name));
    // `minute` moves the clock on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [friends, map.rows, stats, minute]);

  const self = useMemo((): Person | null => {
    if (!mine) return null;
    const now = new Date();
    const camu = state.camu?.connected ? state.camu : undefined;
    const spot = whereIs(mine, camu ? classesOn(camu, toDateStr(now)) : null, now);
    return { id: me, name: "You", avatar: profile?.avatar, look: mine.look, me: true, spot };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mine, state.camu, profile?.avatar, me, minute]);

  const here = useMemo(() => people.filter((p) => p.spot), [people]);
  const everyone = useMemo(() => (self?.spot ? [self, ...here] : here), [self, here]);

  // ---------- the drawing ----------
  const tapped = useRef<(ids: string[]) => void>(() => {});
  const show = useCallback((p: Place | null) => {
    setOpen(p);
    pins.current?.pick(p?.id ?? null);
    const m = engine.current;
    if (!m) return;
    if (!p) return m.wake();
    const d = Math.min(m.view.dist, p.kind === "study" || p.kind === "hostel" ? 420 : 320);
    const low = d * 0.09;
    m.go(p.at[0] - Math.cos(m.view.yaw) * low, p.at[1] - Math.sin(m.view.yaw) * low, d);
  }, []);

  useEffect(() => {
    let gone = false;
    let m: Engine | null = null;
    // Once the clouds have closed: the heavy part never makes them stutter.
    const id = window.setTimeout(() => {
      if (gone || !canvas.current || !world.current || !layer.current) return;
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      try {
        const pin = new Pins(
          layer.current,
          (p) => show(p),
          (ids) => tapped.current(ids),
        );
        pins.current = pin;
        m = new Engine(canvas.current, {
          touch: world.current,
          alive: !still,
          onFrame: (e) => {
            pin.frame(e);
            if (needle.current) needle.current.style.transform = `rotate(${-90 - (e.view.yaw * 180) / Math.PI + NORTH}deg)`;
          },
          onTap: (x, y) => show(placeAt(x, y) ?? placeAt(x, y, 6)),
          onReady: () => setReady("yes"),
          onFail: () => setReady("no"),
        });
        if (!m.ok) return setReady("no");
        engine.current = m;
        // High above, in the light of this hour, until the clouds part.
        m.set({ x: -60, z: 100, dist: 1500, pitch: 1.4, yaw: -0.6 });
        m.setNight(dark.current, true);
        void document.fonts?.ready.then(() => pin.remeasure());
      } catch {
        setReady("no");
      }
    }, 240);
    return () => {
      gone = true;
      window.clearTimeout(id);
      m?.destroy();
      engine.current = null;
      pins.current = null;
    };
  }, [show]);

  useEffect(() => {
    tapped.current = (ids) => {
      const p = everyone.find((e) => e.id === ids[0]);
      const at = p?.spot?.place ? placeById.get(p.id === me && exact ? exact : p.spot.place) : undefined;
      if (at) show(at);
      else if (p?.spot?.at) engine.current?.go(p.spot.at[0], p.spot.at[1], 230);
    };
  });

  useEffect(() => {
    if (ready !== "yes") return;
    const faces = everyone.map(faceOf).map((f) => (f.me && dot ? { ...f, at: dot } : f.me && f.place === "hostel" && exact ? { ...f, place: exact } : f));
    pins.current?.setFaces(faces);
    engine.current?.wake();
  }, [everyone, ready, dot, exact]);
  useEffect(() => {
    if (ready) onDrawn();
  }, [ready, onDrawn]);
  useEffect(() => {
    if (!shown) return;
    engine.current?.arrive(coveredRef.current);
    const at = placeById.get(takePlace() ?? "");
    if (!at) return;
    const id = window.setTimeout(() => show(at));
    return () => window.clearTimeout(id);
  }, [shown, show]);
  useEffect(() => {
    dark.current = night;
    engine.current?.setNight(night);
  }, [night]);
  useEffect(() => {
    pins.current?.filter(only);
    engine.current?.wake();
  }, [only, ready]);
  // The sheet covers the bottom: names keep clear of it, and the buttons sit on top of it.
  useEffect(() => {
    const el = sheet.current;
    if (!el) return;
    const fit = () => {
      // On a laptop the sheet is a card in the corner and covers no width.
      if (pins.current) pins.current.inset = wide ? { top: 20, bottom: 20 } : { top: 128, bottom: el.offsetHeight };
      el.parentElement?.style.setProperty("--h", `${el.offsetHeight}px`);
      engine.current?.wake();
    };
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    fit();
    return () => ro.disconnect();
  }, [ready, wide]);
  const pickPin = useCallback((id: string | null) => {
    pins.current?.pick(id);
    engine.current?.wake();
  }, []);
  const endTour = useCallback(() => {
    setTour(null);
    setTall(false);
    engine.current?.home(coveredRef.current);
  }, []);
  function startTour() {
    if (!engine.current || !world.current) return;
    show(null);
    setOnly(null);
    setQ("");
    setTour({ engine: engine.current, world: world.current });
  }

  // ---------- keeping it fresh ----------
  useEffect(() => {
    void pullMap(me);
    const id = window.setInterval(() => document.visibilityState === "visible" && void pullMap(me), 20_000);
    const back = () => document.visibilityState === "visible" && void pullMap(me, 5000);
    document.addEventListener("visibilitychange", back);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", back);
    };
  }, [me]);

  const look = profile?.look ? `${profile.look.hair}-${profile.look.skin}-${profile.look.shirt}` : null;
  const save = useCallback(
    async (next: Parameters<typeof putMe>[1]) => {
      const ok = await putMe(me, { look, ...next });
      if (!ok) toast.show("Could not update the map. Try again.");
      return ok;
    },
    [look, me, toast],
  );

  async function turnOn() {
    setBusy(true);
    if (await save({ place: null, x: null, y: null, until: new Date().toISOString() })) toast.show("Friends can see you on the map now");
    setBusy(false);
  }
  async function turnOff() {
    setBusy(true);
    setLive(false);
    setDot(null);
    setExact(null);
    if (await hideMe(me)) toast.show("You are hidden");
    else toast.show("Could not hide you. Check your internet.");
    setBusy(false);
  }
  async function imHere(p: Place) {
    const id = publicPlace(p.id);
    if (!id) return;
    setBusy(true);
    setLive(false);
    setDot(null);
    const was = exact;
    setExact(p.id);
    const now = Date.now();
    if (!(await save({ place: id, x: null, y: null, since: new Date(now).toISOString(), until: new Date(now + lasts(id)).toISOString() }))) setExact(was);
    setBusy(false);
  }
  async function leave() {
    setBusy(true);
    setExact(null);
    await save({ place: null, x: null, y: null, until: new Date().toISOString() });
    setBusy(false);
  }

  /** Switched off: the point is taken back at once, not left to run out. */
  async function stopLive() {
    setLive(false);
    setDot(null);
    if (mine?.x !== null) await save({ place: null, x: null, y: null, until: new Date().toISOString() });
  }

  // ---------- live location, only while this screen is open ----------
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  });
  useEffect(() => {
    if (!live) return;
    let sent = { t: 0, x: 0, y: 0 };
    let told = "";
    const say = (what: string, text: string) => {
      if (told !== what) toast.show(text);
      told = what;
    };
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        const fix = readFix(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy);
        if (fix.kind === "away") {
          setDot(null);
          return say("away", "You are outside the campus, so nothing is shared");
        }
        if (fix.kind === "rough") return say("rough", "Weak signal here. Step outside for a better fix");
        setExact(null);
        setDot(fix.at);
        const t = Date.now();
        const moved = Math.hypot(fix.at[0] - sent.x, fix.at[1] - sent.y);
        if (t - sent.t < 15_000 || (moved < 12 && t - sent.t < 60_000)) return;
        sent = { t, x: fix.at[0], y: fix.at[1] };
        void saveRef.current({ ...fix.share, since: new Date(t).toISOString(), until: new Date(t + 10 * 60_000).toISOString() });
      },
      (e) => {
        // A phone loses the sky for a moment all the time, indoors above all: only a "no" switches it off.
        if (e.code !== 1) return say("rough", "Weak signal here. Step outside for a better fix");
        setLive(false);
        toast.show(isNativeApp() ? "Location is off for DockIn. Update the app, or allow it in your phone's settings" : isIOSWeb() ? "Location is off. Allow it for Safari Websites in Settings, Privacy, Location Services" : "Location is off. Allow it for this site in your browser's settings");
      },
      { enableHighAccuracy: true, maximumAge: 10_000, timeout: 30_000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [live, toast]);

  // ---------- the screen ----------
  const hits = q.trim() ? searchPlaces(q).slice(0, 7) : null;
  const inside = open ? PLACES.filter((p) => p.inside === open.id) : [];
  const at = (p: Person) => (p.me && exact && p.spot?.place === "hostel" ? exact : p.spot?.place);
  const there = open ? everyone.filter((p) => at(p) === open.id || inside.some((r) => r.id === at(p))) : [];
  const iAmHere = !!open && !!self?.spot && at(self) === open.id;
  const status = map.problem === "setup" ? "Sharing starts soon" : !on ? "You are hidden" : self?.spot ? `Friends see you: ${placeName(self.spot.place)}` : "Tap a place, then I'm here";

  function find(p: Person) {
    const id = at(p);
    const place = id ? placeById.get(id) : undefined;
    if (place) show(place);
    else if (p.spot?.at) engine.current?.go(p.spot.at[0], p.spot.at[1], 230);
    else if (!p.me) onChat(p.id);
  }

  return (
    <div className={cx("cm-root", night && "cm-night", ready === "yes" && "cm-drawn", tour && "cm-touring")} role="dialog" aria-label="Campus map">
      <div ref={world} className="cm-world">
        <canvas ref={canvas} aria-label="3D map of the campus. Drag to move, pinch to zoom, twist to turn." />
        <div ref={layer} className="cm-pins" />
      </div>
      {ready === "no" && <p className="cm-wait">This phone cannot draw the 3D map. The list below still works.</p>}

      <div className="cm-top">
        <div className="flex gap-2">
          <button type="button" className="cm-btn" onClick={onClose} aria-label="Back">
            <ArrowLeft size={21} strokeWidth={2.3} />
          </button>
          <label className="cm-find">
            <Search size={18} strokeWidth={2.4} className="shrink-0 text-muted" />
            <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && hits?.[0]) { setQ(""); e.currentTarget.blur(); show(hits[0]); } }} placeholder="Search the campus" aria-label="Search the campus" enterKeyHint="search" autoComplete="off" />
            {q && (
              <button type="button" onClick={() => setQ("")} aria-label="Clear search" className="grid size-10 place-items-center text-muted">
                <X size={17} strokeWidth={2.4} />
              </button>
            )}
          </label>
        </div>
        {hits ? (
          <ul className="cm-hits">
            {hits.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => { setQ(""); show(p); }}>
                  <i style={{ background: KIND_COLOR[p.kind] }} dangerouslySetInnerHTML={{ __html: icon(p.kind, 16) }} />
                  {p.name}
                </button>
              </li>
            ))}
            {!hits.length && <li className="p-3.5 text-muted">No place by that name</li>}
          </ul>
        ) : (
          <div className="cm-chips" role="group" aria-label="Show">
            {FILTERS.map(([k, t]) => (
              <button key={t} type="button" aria-pressed={only === k} onClick={() => setOnly(k)}>
                {k && <span className="contents" dangerouslySetInnerHTML={{ __html: icon(k, 16) }} />}
                {t}
              </button>
            ))}
          </div>
        )}
      </div>

      {tour && <MapTour {...tour} onPick={pickPin} onClose={endTour} />}
      <div className="cm-side">
        <button
          type="button"
          className="cm-btn"
          aria-pressed={tall}
          onClick={() => {
            engine.current?.lean(!tall);
            setTall(!tall);
          }}
          aria-label={tall ? "Look from above" : "3D view"}
        >
          <b>{tall ? "2D" : "3D"}</b>
        </button>
        {wide && (
          <>
            <button type="button" className="cm-btn" onClick={() => engine.current?.zoom(1.5)} aria-label="Zoom in">
              <Plus size={21} strokeWidth={2.5} />
            </button>
            <button type="button" className="cm-btn" onClick={() => engine.current?.zoom(1 / 1.5)} aria-label="Zoom out">
              <Minus size={21} strokeWidth={2.5} />
            </button>
          </>
        )}
        <button type="button" className="cm-btn" onClick={() => setNight((v) => !v)} aria-label={night ? "Show it by day" : "Show it by night"}>
          {night ? <Sun size={20} strokeWidth={2.3} /> : <Moon size={20} strokeWidth={2.3} />}
        </button>
        <button type="button" className="cm-btn" onClick={() => engine.current?.go(...engine.current.plan, engine.current.view.dist, ((NORTH - 90) * Math.PI) / 180)} aria-label="Turn north up">
          <svg ref={needle} width="26" height="26" viewBox="0 0 26 26" aria-hidden>
            <path d="M13 2l5 11H8z" fill="#d9415d" />
            <path d="M13 24l5-11H8z" fill="#aeb6bd" />
          </svg>
        </button>
        <button type="button" className="cm-btn" onClick={() => { show(null); setTall(false); engine.current?.home(coveredRef.current); }} aria-label="Show the whole campus">
          <Maximize size={19} strokeWidth={2.4} />
        </button>
      </div>

      <section ref={sheet} className="cm-sheet" aria-label={open ? open.name : "Friends on campus"}>
        {open ? (
          <>
            <div className="flex items-center gap-3">
              <span className="cm-kind" style={{ background: KIND_COLOR[open.kind] }} dangerouslySetInnerHTML={{ __html: icon(open.kind, 18) }} />
              <div className="min-w-0 flex-1">
                <h2>{open.name}</h2>
                <p>{open.closed ?? (there.length ? `${there.length === 1 && there[0].me ? "You are" : `${there.length} ${there.length === 1 ? "person" : "people"} you know`} here` : open.kind === "hostel" ? "Friends only ever show as in hostel, never which one" : "None of your friends are here right now")}</p>
              </div>
              <button type="button" className="cm-x" onClick={() => show(null)} aria-label="Close">
                <X size={18} strokeWidth={2.4} />
              </button>
            </div>
            {there.length > 0 && (
              <ul className="cm-there">
                {there.map((p) => (
                  <li key={p.id}>
                    <Head p={p} size={40} />
                    <span className="min-w-0 flex-1">
                      <b>{p.name}</b>
                      <small>{p.spot?.note}</small>
                    </span>
                    {!p.me && (
                      <button type="button" onClick={() => onChat(p.id)} aria-label={`Message ${p.name}`}>
                        <MessageCircle size={18} strokeWidth={2.3} /> Message
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {inside.length > 0 && (
              <div className="mt-3 flex gap-2">
                {inside.map((r) => (
                  <button key={r.id} type="button" className="cm-act" onClick={() => show(r)}>
                    {r.name} is inside
                  </button>
                ))}
              </div>
            )}
            {!open.closed && map.problem !== "setup" && (
              <button type="button" disabled={busy} className={cx("cm-act mt-3 w-full", !iAmHere && "cm-main")} onClick={() => void (iAmHere ? leave() : imHere(open))}>
                {iAmHere ? "Leave this place" : on ? "I'm here" : "I'm here, show my friends"}
              </button>
            )}
          </>
        ) : (
          <>
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <h2>{here.length ? `${here.length} ${here.length === 1 ? "friend" : "friends"} on campus` : "Campus map"}</h2>
                <p>{status}</p>
              </div>
              {map.problem !== "setup" && (
                <button type="button" disabled={busy} className={cx("cm-switch", !on && "cm-main")} onClick={() => void (on ? turnOff() : turnOn())}>
                  {on ? "Hide me" : "Turn on"}
                </button>
              )}
            </div>
            {ready === "yes" && (
              <button type="button" className="cm-tourin" onClick={startTour}>
                <svg viewBox="-34 -104 68 108" aria-hidden dangerouslySetInnerHTML={{ __html: personArt(GUIDE, "wave") }} />
                <span className="min-w-0 flex-1">
                  <b>Take a tour</b>
                  <small>Walk the whole campus with a guide</small>
                </span>
                <Play size={20} fill="currentColor" className="shrink-0" />
              </button>
            )}
            {everyone.length > 0 ? (
              <ul className="cm-who">
                {everyone.map((p) => (
                  <li key={p.id}>
                    <button type="button" onClick={() => find(p)}>
                      <Head p={p} size={50} />
                      <b>{p.name.split(" ")[0]}</b>
                      <small>{placeName(p.spot!.place)}</small>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2">{!on ? "Only friends see you, only on campus, and only the place name. Hide any time." : friends.length ? "Your friends show up here when they turn it on." : "Add friends to see them here."}</p>
            )}
            {on && typeof navigator !== "undefined" && "geolocation" in navigator && (
              <button type="button" role="switch" aria-checked={live} className="cm-live" onClick={() => (live ? void stopLive() : setLive(true))}>
                <LocateFixed size={19} strokeWidth={2.3} />
                <span className="min-w-0 flex-1">
                  <b>Live location</b>
                  <small>Only while this map is open</small>
                </span>
                <i aria-hidden />
              </button>
            )}
            <p className="cm-credit">{map.problem === "offline" ? "You are offline, so this may be old. " : ""}{CREDIT}</p>
          </>
        )}
      </section>
    </div>
  );
}
