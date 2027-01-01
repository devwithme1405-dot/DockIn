"use client";

import { type ReactNode, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { usePathname, useRouter } from "next/navigation";
import { BannedScreen } from "@/components/AccountNotices";
import { AppUpdate } from "@/components/AppUpdate";
import { InstallPrompt } from "@/components/InstallPrompt";
import { NotifyAsk } from "@/components/NotifyAsk";
import { OfflineLayer } from "@/components/Offline";
import { CropHost } from "@/components/PhotoCropper";
import { RemindersSync } from "@/components/RemindersSync";
import { ShareInbox } from "@/components/ShareInbox";
import { SocialSync } from "@/components/SocialSync";
import { StatsPublisher } from "@/components/StatsPublisher";
import { TabHost } from "@/components/TabHost";
import { WidgetsSync } from "@/components/WidgetsSync";
import { CampusLayer } from "@/components/campus/Layer";
import { Mark } from "@/components/campus/Mark";
import { WebCamu } from "@/components/camu/WebCamu";
import { Sidebar } from "@/components/desktop/Sidebar";
import { TopBar } from "@/components/desktop/TopBar";
import { DesktopNav } from "@/components/shell/DesktopNav";
import { useCampus } from "@/lib/campus/flag";
import { useWide } from "@/lib/campus/wide";
import { TabBar } from "@/components/shell/TabBar";
import { cx, ToastProvider } from "@/components/ui";
import { IdentityGate, NicknameAsk } from "@/components/v3/Identity";
import { V3Host } from "@/components/v3/V3Host";
import { signOutCloud, useAuth } from "@/lib/auth";
import { installBackHandler, leaveLayers } from "@/lib/backClose";
import { PullToRefresh } from "@/components/shell/PullToRefresh";
import { startWebApp } from "@/lib/webApp";
import { Logo } from "@/components/Logo";
import { approverIsFor } from "@/lib/approver";
import { startWeb } from "@/lib/college";
import { FRIENDS } from "@/lib/features";
import { useIdentityStatus } from "@/lib/identity";
import { showMessPass } from "@/lib/messPass";
import { appReady, DockIn, isNativeApp, onPhone } from "@/lib/native";
import { startNet } from "@/lib/net";
import { installErrorReports, startPresence, useBan } from "@/lib/presence";
import { forgetPushToken } from "@/lib/push";
import { applyTextScale, applyTheme, getProfile } from "@/lib/repo";
import { setupSeen } from "@/lib/setup";
import { getSupabase } from "@/lib/supabase";
import { getSyncStatus, startSync, subscribeSync } from "@/lib/sync";
import { goTab, tabOf } from "@/lib/tabs";
import { startTelemetry, takeBroadcastOpen } from "@/lib/telemetry";
import { usePreview } from "@/lib/v3/flags";
import { syncWebPush } from "@/lib/webpush";

/**
 * Pages that stand on their own, outside the app's tabs and its sign-in gate:
 * the privacy page Google Play needs, and the password-reset link, which a
 * phone that has never run DockIn must be able to open.
 */
const BARE = new Set(["/privacy", "/reset", "/admin"]);

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const campus = useCampus();
  const wide = useWide();
  const bare = BARE.has(pathname);
  // undefined = still loading, null = no profile yet
  const profile = useLiveQuery(() => getProfile(), []);

  // The welcome, sign-in and setup screens are designed in light: they never
  // follow a dark phone (and nothing flashes dark while logging out).
  // DockIn Admin keeps its own theme and size: none of the student app's appearance applies.
  const admin = pathname === "/admin";
  const firstRun = !admin && (pathname === "/onboarding" || pathname === "/setup" || profile === null);
  useEffect(() => {
    if (!firstRun) return;
    applyTheme("light", false);
  }, [firstRun]);

  useEffect(() => {
    if (!profile || firstRun || admin) return;
    applyTheme(profile.theme);
    applyTextScale(profile.textScale);
    if (profile.theme !== "system") return;
    // "System" follows the phone live, e.g. when it switches to dark at sunset.
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => applyTheme("system");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [profile, firstRun, admin]);

  // Cloud sync runs in the background for signed-in students.
  const { session, loading: authLoading } = useAuth();
  const userId = session?.user.id ?? null;
  const sync = useSyncExternalStore(subscribeSync, getSyncStatus, getSyncStatus);
  const [gaveUp, setGaveUp] = useState(false);
  useEffect(() => {
    const sb = getSupabase();
    if (!sb || !userId || admin) return;
    return startSync(sb, userId);
  }, [userId, admin]);
  useEffect(() => {
    // Never keep someone waiting on a slow network: open the app regardless
    // after a few seconds.
    if (!userId) return;
    const t = setTimeout(() => setGaveUp(true), 5000);
    return () => clearTimeout(t);
  }, [userId]);

  /**
   * Hold the launch screen only when there is genuinely nothing to show.
   *
   * Waiting for the first sync makes sense on a phone that has just signed in
   * and has no data of its own — showing an empty app and filling it in a
   * second later would look like everything had been lost. On every other
   * launch the data is already here, and waiting on the network to confirm what
   * is already on the screen is how an app on a bad signal feels broken. That
   * goes for the sign-in too: it is renewed over the network every hour, so
   * nearly every opening on an iPhone waited for it.
   */
  const restoring = (authLoading && !profile) || (!!userId && profile === null && !sync.ready && !gaveUp);

  useEffect(() => {
    if (bare) return;
    if (profile === undefined) return;
    if (profile === null && (authLoading || (userId && !sync.ready && !gaveUp))) return;
    const onboarded = !!profile?.onboarded;
    if (!onboarded && pathname !== "/onboarding") router.replace("/onboarding");
    if (onboarded && pathname === "/onboarding") router.replace("/");
    // In the app, the one-time setup (Camu, LMS, permissions) comes straight
    // after onboarding — and once for anyone who had the app before it existed.
    if (onboarded && pathname !== "/setup" && isNativeApp() && !setupSeen()) router.replace("/setup");
  }, [bare, profile, pathname, router, authLoading, userId, sync.ready, gaveUp]);

  // DockIn Admin: that this student opened the app (version, setup health) and any crash.
  useEffect(() => {
    if (bare || !userId) return;
    const stop = startPresence();
    const stopErrors = installErrorReports();
    return () => {
      stop();
      stopErrors();
    };
  }, [bare, userId]);
  const ban = useBan(bare ? null : userId);

  // Offline mode: watch the network from the start (see lib/net).
  useEffect(() => {
    if (!bare) startNet();
  }, [bare]);

  // Android's Back goes through the page, so it always lands one screen back.
  useEffect(() => {
    installBackHandler();
  }, []);

  /**
   * The entrance animations (the stagger that rises each card in) are a first
   * impression, not something to replay on every tab tap — that replay was what
   * made moving between pages feel like the whole app reloading. Once the first
   * screen has settled, a flag on <html> turns the stagger off, so from then on
   * switching tabs is instant, the way a native app's tabs are.
   */
  useEffect(() => {
    const t = setTimeout(() => {
      document.documentElement.dataset.navved = "1";
    }, 650);
    return () => clearTimeout(t);
  }, []);

  // A long press is for our own actions (select, delete, react) — never the
  // phone's copy / share menu. Text fields keep theirs, for paste.
  useEffect(() => {
    // DockIn Admin is read and copied from: names, enrollments, errors.
    if (window.location.pathname === "/admin") return;
    const block = (e: Event) => {
      const t = e.target instanceof Element ? e.target : e.target instanceof Node ? e.target.parentElement : null;
      if (t?.closest("input, textarea, [contenteditable='true']")) return;
      e.preventDefault();
    };
    document.addEventListener("contextmenu", block);
    document.addEventListener("selectstart", block);
    return () => {
      document.removeEventListener("contextmenu", block);
      document.removeEventListener("selectstart", block);
    };
  }, []);

  // Budget phones: watch ~1.5 s of frames once the first screen has settled.
  // If the phone can't keep up, switch on lite mode (no looping or blurred
  // effects) now and on every later launch.
  useEffect(() => {
    const root = document.documentElement;
    if (root.classList.contains("lite")) return;
    // A phone with 6 GB+ is never budget; a busy first sync must not mislabel it.
    const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
    if (mem && mem >= 6) return;
    let raf = 0;
    let last = 0;
    let slow = 0;
    let frames = 0;
    const start = window.setTimeout(() => {
      const tick = (t: number) => {
        if (document.visibilityState !== "visible") return;
        if (last) {
          frames++;
          if (t - last > 34) slow++; // a dropped frame or worse
        }
        last = t;
        if (frames < 90) raf = requestAnimationFrame(tick);
        else if (slow / frames > 0.35) {
          root.classList.add("lite");
          try {
            localStorage.setItem("dockin-lite", "1");
          } catch {}
        }
      };
      raf = requestAnimationFrame(tick);
    }, 2500);
    return () => {
      window.clearTimeout(start);
      cancelAnimationFrame(raf);
    };
  }, []);

  // The moment there is a real screen to show, tell the phone to drop the launch
  // splash it has been holding — so the cap animation hands straight over to the
  // app with no blank brown gap in between. This mirrors the `ready` gate below
  // that actually renders the screen, so the splash lifts exactly as it appears.
  const onboardingRoute = pathname === "/onboarding" || pathname === "/setup";
  const screenReady = !bare && !restoring && profile !== undefined && (onboardingRoute || !!profile?.onboarded);
  useEffect(() => {
    if (screenReady) appReady();
  }, [screenReady]);
  // The app's code is running: the boot watchdog in the layout can stand down.
  useEffect(() => {
    (window as unknown as { __dockinReady?: boolean }).__dockinReady = true;
  }, []);
  // Anonymous product events (which features work, which fail) for DockIn Admin.
  useEffect(() => startTelemetry(), []);
  // Web / iPhone: a tapped Web Push lands on a normal URL with ?n=<id> — count
  // the open and tidy the address bar. Also re-sync an existing push subscription.
  useEffect(() => {
    if (isNativeApp()) return;
    try {
      const u = new URL(window.location.href);
      if (u.searchParams.get("n")) {
        const clean = takeBroadcastOpen(u.pathname + u.search);
        window.history.replaceState(null, "", clean + u.hash);
      }
    } catch {
      /* fine */
    }
    void syncWebPush();
    startWebApp();
  }, []);
  // Web / iPhone: read MyCamu and the LMS through DockIn's server so Today,
  // Attendance, Timetable and Cafeteria fill themselves, the same as the Android app.
  useEffect(() => startWeb(!!userId), [userId]);
  // Android: the approval login belongs to one student, whoever else signs in here.
  useEffect(() => {
    if (userId) void approverIsFor(userId);
  }, [userId]);

  /**
   * DockIn's own notifications say which screen to open ("Spent ₹250 at
   * Zomato" opens Money). The phone holds on to the request until this
   * listener exists, so it works from a cold start as well as from the
   * background.
   */
  useEffect(
    () =>
      onPhone("open", ({ path: raw }) => {
        // A tapped announcement counts as opened (and the ?n= tag is dropped).
        const path = takeBroadcastOpen(raw);
        const to = new URL(path, window.location.href);
        // The Mess pass widget: Cafeteria with the pass up.
        if (to.pathname === "/cafeteria" && to.searchParams.get("pass")) {
          showMessPass();
          return;
        }
        if (tabOf(to.pathname)) goTab(to.pathname + to.search);
        else router.push(path);
        window.dispatchEvent(new CustomEvent("dockin-open", { detail: path }));
      }),
    [router],
  );

  /**
   * Every internal link to a tab — the tab bar, Today's cards, a back arrow — is
   * caught here, before Next's router sees it, and becomes an instant switch
   * (see lib/tabs). Links to other screens still go through Next, with a safety
   * net: if one has not opened within a few seconds, which only a stalled
   * network causes, it is loaded directly and the service worker answers from
   * the cache. Nothing waits on a dead socket any more.
   */
  const navTimer = useRef<number | null>(null);
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]");
      if (!(a instanceof HTMLAnchorElement) || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin || BARE.has(window.location.pathname)) return;
      if (url.hash && url.pathname === window.location.pathname) return;
      if (tabOf(url.pathname)) {
        e.preventDefault();
        e.stopPropagation();
        const go = () => goTab(url.pathname + url.search);
        if (document.querySelector(".cd-rail")) leaveLayers(go);
        else go();
        return;
      }
      if (navTimer.current) window.clearTimeout(navTimer.current);
      const dest = url.pathname + url.search;
      navTimer.current = window.setTimeout(() => {
        navTimer.current = null;
        if (window.location.pathname !== url.pathname) window.location.assign(dest);
      }, 4000);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
  useEffect(() => {
    // Arrived: the safety net is no longer needed.
    if (navTimer.current) {
      window.clearTimeout(navTimer.current);
      navTimer.current = null;
    }
  }, [pathname]);


  useEffect(() => {
    if (
      process.env.NODE_ENV === "production" &&
      "serviceWorker" in navigator
    ) {
      // The stamp lives inside the script now, not in this address: the page
      // asking for it is usually served from the cache, where its own stamp is
      // out of date, so a stamp here would pin the worker to whatever build the
      // cached page came from.
      navigator.serviceWorker.register("/sw.js").catch(() => {});
      // In the app: once the live site's worker (which only takes over with a
      // complete copy) is in charge, let it open screens from now on instead
      // of the copy inside the APK — that is how web updates keep arriving.
      if (isNativeApp()) {
        const live = () => {
          if (navigator.serviceWorker.controller) void DockIn.setLive({ on: true }).catch(() => {});
        };
        live();
        navigator.serviceWorker.addEventListener("controllerchange", live);
      }
    } else if ("serviceWorker" in navigator) {
      // Dev mode: a worker left over from an earlier production run on this
      // address would keep serving old pages, so remove it and its caches.
      navigator.serviceWorker
        .getRegistrations()
        .then((rs) => rs.forEach((r) => r.unregister()))
        .catch(() => {});
      if ("caches" in window) caches.keys().then((ks) => ks.forEach((k) => caches.delete(k))).catch(() => {});
    }
  }, []);

  // Just long enough not to flash. It used to be 900ms, which on a phone that
  // was ready in 200 was two thirds of a second of staring at a logo for no
  // reason — and the first thing anybody notices about an app is how long it
  // takes to show them something.
  const [minShown, setMinShown] = useState(false);
  // The launch screen is a one-time thing. Once content has shown, a slow Dexie
  // read or an auth flicker while moving between tabs must never bring it back —
  // that looked like the whole app reopening on every navigation. It is also
  // kept in sessionStorage, so if a script-recovery reload fires mid-session
  // (see the heal script in layout) the cover does not play a second time; a
  // real fresh launch clears sessionStorage and shows it again.
  const [bootedOnce, setBootedOnce] = useState(() => {
    try {
      return sessionStorage.getItem("dockin-booted") === "1";
    } catch {
      return false;
    }
  });
  useEffect(() => {
    const t = setTimeout(() => setMinShown(true), Math.max(0, 260 - performance.now()));
    return () => clearTimeout(t);
  }, []);
  // Remember, for this app session, that the cover has already played.
  useEffect(() => {
    if (!bootedOnce) return;
    try {
      sessionStorage.setItem("dockin-booted", "1");
    } catch {}
  }, [bootedOnce]);

  // A bare page (privacy, password reset) draws on its own, with no tabs, no
  // launch screen and no sign-in gate — it may be the first DockIn page a phone
  // ever opens.
  // DockIn Admin draws its own full-width layout (sidebar on a laptop).
  if (pathname === "/admin") return <>{children}</>;
  if (bare) {
    return (
      <ToastProvider>
        {/* With no profile (just logged out, or a fresh install) the next screen is
          the welcome: paint its cream at once, never an empty dark page. */}
      <div className={cx(profile === null && pathname !== "/onboarding" ? "intro-paper" : "paper-page", "mx-auto min-h-dvh w-full max-w-md")}>{children}</div>
      </ToastProvider>
    );
  }

  const onboarding = pathname === "/onboarding" || pathname === "/setup";
  // Signing in on the welcome screens starts a restore from the cloud: keep the
  // screen up meanwhile (it used to blank out and come back — a flicker).
  const ready = (!restoring || (onboarding && bootedOnce)) && profile !== undefined && (onboarding || !!profile?.onboarded);
  if (ready && minShown && !bootedOnce) setBootedOnce(true);
  const showBoot = (!ready || !minShown) && !bootedOnce;
  const activeTab = tabOf(pathname);

  return (
    <ToastProvider>
      {/* With no profile (just logged out, or a fresh install) the next screen is
          the welcome: paint its cream at once, never an empty dark page. */}
      <div className={cx(profile === null && pathname !== "/onboarding" ? "intro-paper" : "paper-page", "mx-auto min-h-dvh w-full max-w-md", !onboarding && "lg:flex lg:max-w-none")}>
        {ready && !onboarding && (wide ? <><Sidebar pathname={pathname} /><TopBar pathname={pathname} /></> : !campus && <DesktopNav pathname={pathname} />)}
        <div className={cx("w-full min-w-0", !onboarding && "lg:flex-1")}>
        {ready && (
          <main
            className={cx(!onboarding && "pb-[calc(6.5rem+var(--sab))] lg:px-6 xl:px-10 lg:pb-12")}
          >
            {/* The tabs stay mounted underneath every other screen, so coming
                back from Profile or a subject is as instant as switching tabs. */}
            {!onboarding && <TabHost active={activeTab} />}
            {(onboarding || !activeTab) && children}
          </main>
        )}
        {ready && !onboarding && <TabBar pathname={pathname} />}
        {ready && !onboarding && <OfflineLayer />}
        {ready && !onboarding && isNativeApp() && <RemindersSync />}
        {ready && isNativeApp() && pathname !== "/onboarding" && <NotifyAsk />}
        {ready && !onboarding && FRIENDS && <SocialSync />}
        {ready && !onboarding && FRIENDS && session && <StatsPublisher />}
        {isNativeApp() && <AppUpdate />}
        {isNativeApp() && ready && !onboarding && FRIENDS && <ShareInbox />}
        {isNativeApp() && ready && !onboarding && <WidgetsSync />}
        {ready && !onboarding && <V3Host />}
        {ready && !onboarding && <CampusLayer onTab={!!activeTab} />}
        {ready && !onboarding && !ban && !isNativeApp() && <InstallPrompt />}
        {ready && !onboarding && !isNativeApp() && <WebCamu />}
        {ready && !onboarding && !isNativeApp() && <PullToRefresh userId={userId} />}
        {ready && !onboarding && !ban && <IdentityLayer userId={userId} email={session?.user.email} name={profile?.name} />}
        {ban && (
          <BannedScreen
            ban={ban}
            onSignOut={() => {
              void (async () => {
                await forgetPushToken().catch(() => {});
                await signOutCloud().catch(() => {});
                window.location.replace("/settings");
              })();
            }}
          />
        )}
        <CropHost />
        </div>
      </div>
      {/* In the app the phone's own launch splash covers the load, so a second
          brown web overlay would only bring back the very gap it holds through.
          The web overlay is for the browser/PWA, where there is no native splash. */}
      <BrandHold show={showBoot && !isNativeApp()} />
    </ToastProvider>
  );
}

/**
 * Android plays the opening — the mark docking onto the brown cover — while the
 * app starts. All this does is hold that same brown for the breath between
 * Android handing over and the first screen being ready, so the two read as one
 * motion with no second splash of its own.
 *
 * On the web there is no opening before it, so the mark is on it. An iPhone shows
 * a picture of this very screen while it starts the app (public/start, made by
 * scripts/start-images.mjs from this component), and the two are one.
 */
function BrandHold({ show }: { show: boolean }) {
  const [mounted, setMounted] = useState(true);
  if (show && !mounted) setMounted(true);
  useEffect(() => {
    if (show) return;
    const t = setTimeout(() => setMounted(false), 360);
    return () => clearTimeout(t);
  }, [show]);
  if (!mounted) return null;
  return (
    <div className={cx("brand-hold grid place-items-center", !show && "brand-hold-out")} aria-hidden>
      <Logo size={104} className="hold-everyday" />
      <Mark size={250} tile={false} className="hold-campus" />
    </div>
  );
}

/**
 * DockIn 3: a signed-in account not yet confirmed with MyCamu is asked to
 * confirm (once per app open — "Remind me later" waits for the next open);
 * a confirmed one without a nickname is asked for one.
 */
function IdentityLayer({ userId, email, name }: { userId: string | null; email: string | undefined; name: string | undefined }) {
  const v3 = usePreview();
  const status = useIdentityStatus(userId, v3);
  const [later, setLater] = useState(false);
  const [named, setNamed] = useState(false);
  if (!v3 || !userId) return null;
  if (status === "needed" && !later) return <IdentityGate email={email} onLater={() => setLater(true)} />;
  if (status === "verified" && name !== undefined && !name.trim() && !named) return <NicknameAsk onDone={() => setNamed(true)} />;
  return null;
}
