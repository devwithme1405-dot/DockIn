import { useEffect, useMemo, useSyncExternalStore } from "react";
import { linkNow, refreshLink, setLink } from "@/lib/camu/web";
import { fetchWebCamu } from "@/lib/camu/webSync";
import { importLms } from "@/lib/college/tasks";
import { camuView, mergePeriods, type ViewSession } from "@/lib/college/view";
import { toDateStr } from "@/lib/dates";
import { useAttendanceStats } from "@/lib/hooks";
import { lmsWeb } from "@/lib/lms/web";
import { type CamuPeriod, type CamuState, type CollegeState, DockIn, isNativeApp, type LmsState, onPhone } from "@/lib/native";
import { isOffline } from "@/lib/net";
import type { Subject } from "@/lib/types";

// ---------------------------------------------------------------------------
// The live copy, shared by every screen

const EMPTY: CollegeState = {};
let current: CollegeState = EMPTY;
let loaded = false;
let started = false;
const listeners = new Set<() => void>();
/** A sync is worth starting when the last one is older than this. */
const STALE_MS = 15 * 60 * 1000;
let syncing: Promise<void> | null = null;
/**
 * Backing off when Camu or the LMS will not answer. A failed sync leaves the
 * data untouched, so without this the "data is stale" check below would fire a
 * fresh request on every single app open — exactly the hammering that gets an
 * account rate-limited. Instead each failure in a row pushes the next attempt
 * further out: 30s, 1m, 2m … up to the normal 15-minute cadence. One clean sync
 * resets it. Camu signing you out is handled by a renewal, not counted here.
 */
let lastSyncAttempt = 0;
let syncFails = 0;

function syncHadError(s: CollegeState): boolean {
  const camu = !!(s.camu?.connected && s.camu.error && !s.camu.expired);
  const lms = !!(s.lms?.connected && s.lms.error);
  return camu || lms;
}

/** What MyCamu said instead of attendance, for the admin's list of what is breaking. A dead line is not news. */
let toldWhy = "";
function tellTrouble(s: CollegeState) {
  const why = s.camu?.why ?? "";
  if (!/^(http\d+|shape)$/.test(why) || why === toldWhy) return;
  toldWhy = why;
  window.dispatchEvent(new CustomEvent("dockin:trouble", { detail: `MyCamu attendance: ${why}` }));
}

/** After a failed fetch, once more by itself while DockIn is being looked at: 30 s, 1, 2, 4 minutes. */
let retry = 0;
function retryLater(fetch: () => void) {
  window.clearTimeout(retry);
  if (syncFails < 1 || syncFails > 4) return;
  retry = window.setTimeout(() => {
    if (document.visibilityState === "visible" && !isOffline()) fetch();
  }, syncBackoffMs());
}

function syncBackoffMs(): number {
  return syncFails > 0 ? Math.min(STALE_MS, 30_000 * 2 ** (syncFails - 1)) : 0;
}
/** At most one silent Camu renewal per app open, so a stubborn expiry never loops. */
let renewing = false;
let renewTried = false;

export const ARCHIVE = "dockin-camu-periods";

function withArchive(next: CollegeState): CollegeState {
  const fresh = next?.camu?.periods;
  if (!next?.camu || !Array.isArray(fresh) || typeof window === "undefined") return next;
  let archive: Record<string, CamuPeriod[]> = {};
  try {
    archive = JSON.parse(localStorage.getItem(ARCHIVE) ?? "{}") ?? {};
  } catch {
    archive = {};
  }
  const merged = mergePeriods(archive, fresh, toDateStr());
  try {
    localStorage.setItem(ARCHIVE, JSON.stringify(merged));
  } catch {
    // Storage full or private: still show what we have this time.
  }
  const periods = Object.keys(merged)
    .sort()
    .flatMap((d) => merged[d]);
  return { ...next, camu: { ...next.camu, periods } };
}

export function set(next: CollegeState) {
  current = withArchive(next ?? EMPTY);
  loaded = true;
  listeners.forEach((l) => l());
  void importLms(current);
  maybeRenewCamu();
}

/**
 * Camu ends the session every so often. When the phone reports it expired, try
 * to get it back without bothering him: the renewal rides the sign-in Microsoft
 * already remembers and stays behind a "Reconnecting…" screen, only showing the
 * page if a tap is truly needed. Done once per app open; the phone's own
 * notification covers the case where even that needs him.
 */
function maybeRenewCamu() {
  if (!isNativeApp() || renewing) return;
  // A healthy session clears the latch, so a fresh expiry later can renew again.
  if (current.camu?.connected && !current.camu?.expired) renewTried = false;
  if (renewTried) return;
  if (!(current.camu?.connected && current.camu?.expired)) return;
  renewing = true;
  renewTried = true;
  void DockIn.renewCamu()
    .then(set)
    .catch(() => {})
    .finally(() => {
      renewing = false;
    });
}

export const collegeNow = () => current;

/**
 * A new semester has begun but Camu is still answering with the last one: the
 * semester is part of what the phone saved at sign-in. Reading the sign-in
 * again picks up the new one, and nothing has to be typed.
 */
export async function refreshSemester(): Promise<void> {
  if (!isNativeApp()) return syncWebCamu(true);
  if (renewing) return;
  renewing = true;
  try {
    set(await DockIn.renewCamu());
  } finally {
    renewing = false;
  }
  await syncCollege(true);
}

/** Fetch now unless a fetch is already running. `full` also re-reads every class. */
export function syncCollege(full = false): Promise<void> {
  if (!isNativeApp()) return Promise.all([linkNow()?.linked ? syncWebCamu(full) : null, current.lms?.connected ? syncWebLms() : null]).then(() => {});
  if (syncing) return syncing;
  lastSyncAttempt = Date.now();
  syncing = DockIn.syncCollege({ full })
    .then((s) => {
      set(s);
      syncFails = syncHadError(s) ? syncFails + 1 : 0;
      tellTrouble(s);
    })
    .catch(() => {
      syncFails += 1;
    })
    .finally(() => {
      syncing = null;
      retryLater(() => void syncCollege());
    });
  return syncing;
}

// ---------------------------------------------------------------------------
// The web / iPhone twin: no native plugin, so MyCamu is read through DockIn's
// server (see camu/webSync). The mapped CamuState goes into the very same store,
// so Today, Attendance, Timetable and Cafeteria fill from MyCamu on the web
// exactly as they do in the app.

const WEB_CACHE = "dockin-web-camu";
let webStarted = false;
let webSignedIn = false;
let webSyncing: Promise<void> | null = null;

function cachedWebCamu(): CamuState | null {
  try {
    const raw = localStorage.getItem(WEB_CACHE);
    if (!raw) return null;
    const c = JSON.parse(raw) as CamuState;
    return c && c.connected ? c : null;
  } catch {
    return null;
  }
}

/**
 * Fetch MyCamu now (web only). `full` also re-reads every class (the per-subject
 * history), the way a full native sync does — done on first connect and manual
 * refresh, not on every quiet background check.
 */
export function syncWebCamu(full = false): Promise<void> {
  if (isNativeApp() || typeof window === "undefined") return Promise.resolve();
  if (webSyncing) return webSyncing;
  lastSyncAttempt = Date.now();
  webSyncing = fetchWebCamu(current.camu, full)
    .then((camu) => {
      setLink({ ...linkNow(), linked: !!camu.connected });
      set({ ...current, camu, syncedAt: camu.syncedAt ?? Date.now() });
      try {
        if (camu.connected && !camu.expired) localStorage.setItem(WEB_CACHE, JSON.stringify(camu));
        else if (!camu.connected) localStorage.removeItem(WEB_CACHE);
      } catch {
        /* private mode */
      }
      syncFails = camu.error ? syncFails + 1 : 0;
    })
    .catch(() => {
      syncFails += 1;
      // Connected, but the first figures did not come: say that, or every screen asks to connect all over again.
      if (linkNow()?.linked && !current.camu?.connected) set({ ...current, camu: { connected: true, error: "MyCamu is slow right now. DockIn will try again." } });
    })
    .finally(() => {
      webSyncing = null;
      retryLater(() => void syncWebCamu());
    });
  return webSyncing;
}

/** MyCamu again if it is connected and what is here is old. */
async function kickWebCamu() {
  // Known to be connected: straight to the figures. The sync itself notices if that ended.
  if (!linkNow()?.linked) await refreshLink();
  if (!linkNow()?.linked) return;
  const stale = Date.now() - (current.camu?.syncedAt ?? 0) > STALE_MS;
  const cooled = Date.now() - lastSyncAttempt >= syncBackoffMs();
  if (stale && cooled) void syncWebCamu();
}

/** Web: forget the MyCamu link locally (after the server unlink) and empty the screens. */
export function clearWebCamu() {
  if (isNativeApp()) return;
  try {
    localStorage.removeItem(WEB_CACHE);
    localStorage.removeItem(ARCHIVE);
  } catch {
    /* nothing kept */
  }
  setLink({ linked: false });
  set({ ...current, camu: { connected: false } });
}

// ---------------------------------------------------------------------------
// The web / iPhone LMS twin: no native plugin, so the LMS to-do list is read
// through DockIn's server (see lms/web). The mapped LmsState goes into the same
// store, so set() imports the deadlines into Tasks exactly as the app does.

const WEB_LMS_CACHE = "dockin-web-lms";
let webLmsSyncing: Promise<void> | null = null;

function cachedWebLms(): LmsState | null {
  try {
    const raw = localStorage.getItem(WEB_LMS_CACHE);
    if (!raw) return null;
    const l = JSON.parse(raw) as LmsState;
    return l && l.connected ? l : null;
  } catch {
    return null;
  }
}

/** Fetch the LMS to-do list now (web only) and import the deadlines as tasks. */
export function syncWebLms(): Promise<void> {
  if (isNativeApp() || typeof window === "undefined") return Promise.resolve();
  if (webLmsSyncing) return webLmsSyncing;
  webLmsSyncing = lmsWeb
    .todo()
    .then((r) => {
      const lms: LmsState = { connected: !!r.connected, name: r.name, items: r.items, syncedAt: r.syncedAt ?? Date.now() };
      set({ ...current, lms });
      try {
        if (lms.connected) localStorage.setItem(WEB_LMS_CACHE, JSON.stringify(lms));
        else localStorage.removeItem(WEB_LMS_CACHE);
      } catch {
        /* private mode */
      }
    })
    .catch((e: { kind?: string; needsLink?: boolean }) => {
      // Not linked / expired → show disconnected; a transient error leaves the cache.
      if (e && (e.kind === "credentials" || e.kind === "expired" || e.needsLink)) {
        set({ ...current, lms: { connected: false } });
        try {
          localStorage.removeItem(WEB_LMS_CACHE);
        } catch {
          /* ignore */
        }
      }
    })
    .finally(() => {
      webLmsSyncing = null;
    });
  return webLmsSyncing;
}

async function kickWebLms() {
  if (Date.now() - (current.lms?.syncedAt ?? 0) <= STALE_MS) return;
  if (!current.lms?.connected && !(await lmsWeb.status().catch(() => null))?.connected) return;
  void syncWebLms();
}

/**
 * The web's MyCamu and LMS: the last good copy at once, then fresh ones when it
 * is old, whenever the app comes back to the front, and (called again) right
 * after signing in. Nothing is asked while nobody is signed in.
 */
export function startWeb(signedIn?: boolean) {
  if (typeof window === "undefined" || isNativeApp()) return;
  if (!webStarted) {
    webStarted = true;
    const camu = cachedWebCamu();
    const lms = cachedWebLms();
    if (camu || lms) set({ ...current, ...(camu && { camu, syncedAt: camu.syncedAt }), ...(lms && { lms }) });
    loaded = true;
    listeners.forEach((l) => l());
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && webSignedIn) startWeb(true);
    });
  }
  if (signedIn !== undefined) webSignedIn = signedIn;
  if (!signedIn) return;
  void kickWebCamu();
  void kickWebLms();
}

/** Web: forget the LMS link locally (after the server unlink) and empty its tasks. */
export function clearWebLms() {
  if (isNativeApp()) return;
  try {
    localStorage.removeItem(WEB_LMS_CACHE);
  } catch {
    /* nothing kept */
  }
  set({ ...current, lms: { connected: false } });
}

function start() {
  if (started || typeof window === "undefined") return;
  if (!isNativeApp()) {
    started = true;
    startWeb();
    return;
  }
  started = true;
  const refresh = async () => {
    try {
      const s = await DockIn.college();
      set(s);
      const connected = s.camu?.connected || s.lms?.connected;
      const stale = Date.now() - (s.syncedAt ?? 0) > STALE_MS;
      const cooled = Date.now() - lastSyncAttempt >= syncBackoffMs();
      if (connected && stale && cooled) void syncCollege();
    } catch {
      loaded = true;
      listeners.forEach((l) => l());
    }
  };
  void refresh();
  onPhone("college", (s) => set(s));
  onPhone("resume", () => void refresh());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

/** Camu and LMS as last fetched, live. `ready` is false until the phone has answered once. */
export function useCollege(): { state: CollegeState; ready: boolean; native: boolean } {
  const state = useSyncExternalStore(subscribe, () => current, () => EMPTY);
  const ready = useSyncExternalStore(subscribe, () => loaded, () => false);
  useEffect(start, []);
  const native = typeof window !== "undefined" && isNativeApp();
  return { state, ready: ready || !native, native };
}

export type AttendanceData = NonNullable<ReturnType<typeof useAttendanceStats>> & {
  sessions: ViewSession[];
  /** On this semester's timetable, with no attendance yet (from Camu only). */
  coming?: Subject[];
};

/**
 * The attendance every screen draws: Camu's once it is connected, the
 * hand-marked record otherwise. `camu` is Camu's state when it is the source,
 * so a screen can show where the numbers come from and hide the marking.
 */
export function useAttendanceData(target: number): {
  data: AttendanceData | undefined;
  camu: CamuState | null;
  native: boolean;
} {
  const local = useAttendanceStats(target);
  const { state, ready, native } = useCollege();
  const today = toDateStr();
  const view = useMemo(
    () => (state.camu?.connected ? camuView(state.camu, target, today) : null),
    [state.camu, target, today],
  );
  // One object until the figures change: reminders, widgets and what friends see are worked out from it.
  const theirs = useMemo(() => view && { ...view, stats: view.stats.map(({ subject, summary, counts }) => ({ subject, summary, counts })) }, [view]);
  // In the app, wait for the phone's answer rather than flash the old record.
  if (native && !ready) return { data: undefined, camu: null, native };
  if (theirs && state.camu) return { data: theirs, camu: state.camu, native };
  return { data: local, camu: null, native };
}
