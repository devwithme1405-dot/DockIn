"use client";

import { useCallback, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { ArrowLeft, LogOut, Menu, Moon, Search, ShieldX, Sun } from "lucide-react";
import { adminRole, overview2, shell } from "@/lib/adminApi";
import { signInWithUsername, signOutCloud, useAuth } from "@/lib/auth";
import { AdminMark } from "./AdminMark";
import { ToastProvider, cx } from "../ui";
import { Control } from "./Control";
import { forget, useAuto, useData } from "./data";
import { Growth } from "./Growth";
import { Health } from "./Health";
import { Home } from "./Home";
import { Live } from "./Live";
import { ALL, NAV, THUMB, type NavItem } from "./nav";
import { Notify } from "./Notify";
import { Palette } from "./Palette";
import { Drawer, Failed } from "./parts";
import { go, useRoute } from "./route";
import { Safety } from "./Safety";
import { StudentPanel } from "./StudentPanel";
import { Students } from "./Students";
import { Usage } from "./Usage";

// ------------------------------------------------------------------ light and dark

const THEME = "dockin-admin-theme";
const subs = new Set<() => void>();
const theme = () => document.documentElement.dataset.theme === "dark";
function flip() {
  const dark = !theme();
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  try {
    localStorage.setItem(THEME, dark ? "dark" : "light");
  } catch {
    /* for this visit only */
  }
  subs.forEach((f) => f());
}
const useDark = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => void subs.delete(f);
    },
    theme,
    () => false,
  );

/**
 * DockIn Admin, at /admin on the web and inside the DockIn Admin app. Only
 * accounts in public.admins get past the door, and the database checks that
 * again for every number and every action.
 */
export function AdminApp() {
  const dark = useDark();
  // The head script marks the page before its first paint; this is for coming here from inside the app.
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-admin", "");
    delete root.dataset.ui;
    root.style.zoom = "";
  }, []);
  useEffect(() => {
    shell()?.theme?.(dark);
    document.querySelectorAll("meta[name=theme-color]").forEach((m) => m.setAttribute("content", dark ? "#0e1012" : "#f5f6f3"));
  }, [dark]);
  return (
    <ToastProvider>
      <Gate />
    </ToastProvider>
  );
}

function Gate() {
  const { session, loading } = useAuth();
  const id = session?.user.id ?? null;
  const role = useData(`role ${id}`, async () => (id ? { is: (await adminRole()) ?? null } : { is: null }));
  const shown = !loading && (!id || !!role.data || !!role.error);
  // The Android app plays its opening over the page until this.
  useEffect(() => {
    if (shown) shell()?.ready?.();
  }, [shown]);
  if (loading) return <Wait />;
  if (!id) return <SignIn />;
  if (role.error && !role.data)
    return (
      <Door>
        <section className="ad-panel">
          <Failed error={role.error} retry={() => void role.reload()} />
        </section>
      </Door>
    );
  if (!role.data) return <Wait />;
  if (!role.data.is)
    return (
      <Door>
        <span className="ad-chipicon bad">
          <ShieldX size={19} />
        </span>
        <h1 className="mt-4 text-[26px] leading-tight font-bold">This account is not in the team</h1>
        <p className="mt-2 text-muted">Ask the owner to add you under Control, Team. Or sign in with another account.</p>
        <button type="button" className="ad-btn mt-6 w-full" onClick={() => void signOutCloud()}>
          Use another account
        </button>
      </Door>
    );
  return <Shell owner={role.data.is === "owner"} name={session?.user.email?.split("@")[0] ?? ""} />;
}

const Wait = () => (
  <div className="ad-wait" role="status" aria-label="Opening DockIn Admin">
    <AdminMark size={84} />
  </div>
);

const Door = ({ children }: { children: ReactNode }) => (
  <main className="ad ad-door">
    <div>{children}</div>
  </main>
);

function SignIn() {
  const [u, setU] = useState("");
  const [p, setP] = useState("");
  const [wrong, setWrong] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Door>
      <AdminMark size={60} />
      <h1 className="mt-5 text-[30px] leading-tight font-bold">DockIn Admin</h1>
      <p className="mt-1 text-muted">Sign in with your DockIn account. It opens only for the team.</p>
      <form
        className="mt-7 grid gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setWrong(await signInWithUsername(u.trim(), p));
          setBusy(false);
        }}
      >
        <label>
          <span className="ad-label">Username</span>
          <input value={u} onChange={(e) => setU(e.target.value)} autoCapitalize="none" autoComplete="username" className="ad-input" />
        </label>
        <label>
          <span className="ad-label">Password</span>
          <input value={p} onChange={(e) => setP(e.target.value)} type="password" autoComplete="current-password" className="ad-input" />
        </label>
        {wrong && (
          <p role="alert" className="font-semibold text-danger">
            {wrong}
          </p>
        )}
        <button type="submit" disabled={busy || !u || !p} className="ad-btn main">
          {busy ? "Signing in" : "Sign in"}
        </button>
      </form>
    </Door>
  );
}

// ------------------------------------------------------------------ the frame

function Shell({ owner, name }: { owner: boolean; name: string }) {
  const route = useRoute();
  const dark = useDark();
  const [finding, setFinding] = useState(false);
  const [more, setMore] = useState(false);
  const [target, setTarget] = useState<{ id: string; name: string } | null>(null);
  const o = useData("overview", overview2);
  useAuto(o.reload, 60_000);
  const open = o.data?.reports_open ?? 0;
  const here = ALL.find((n) => n.page === route.page)!;

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setFinding((f) => !f);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const out = () => {
    forget();
    void signOutCloud();
  };
  const notifyOne = useCallback((u: { id: string; name: string }) => {
    setTarget(u);
    go("notify");
  }, []);
  // Someone picked in a student's panel is for that one message, not for the next visit.
  const [was, setWas] = useState(route.page);
  if (was !== route.page) {
    if (was === "notify") setTarget(null);
    setWas(route.page);
  }

  // "More" steps back out of history when it closes; only then on to the page.
  const leave = (then: () => void) => {
    setMore(false);
    window.setTimeout(then, 60);
  };

  const item = (n: NavItem) => (
    <button key={n.page} type="button" className="ad-nav" aria-current={route.page === n.page ? "page" : undefined} onClick={() => go(n.page)}>
      <n.icon size={18} strokeWidth={2.2} /> {n.label}
      {n.page === "safety" && open > 0 && <span className="ad-dot">{open}</span>}
    </button>
  );

  return (
    <div className="ad">
      <aside className="ad-side">
        <div className="ad-brand">
          <AdminMark size={34} /> DockIn <small>Admin</small>
        </div>
        <button type="button" className="ad-find" onClick={() => setFinding(true)}>
          <Search size={17} /> Search <kbd>Ctrl K</kbd>
        </button>
        <nav className="ad-navs" aria-label="Admin">
          {NAV.map(([group, items]) => (
            <div key={group}>
              {group && <p>{group}</p>}
              {items.map(item)}
            </div>
          ))}
        </nav>
        <div className="flex items-center gap-1 border-t border-line pt-3 pl-2">
          <span className="min-w-0 flex-1">
            <b className="block truncate text-[14.5px] leading-tight">{name}</b>
            <span className="text-[13px] text-muted">{owner ? "Owner" : "Moderator"}</span>
          </span>
          <button type="button" className="ad-icon" onClick={flip} aria-label={dark ? "Light" : "Dark"}>
            {dark ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <button type="button" className="ad-icon" onClick={out} aria-label="Sign out">
            <LogOut size={18} />
          </button>
        </div>
      </aside>

      <main className="ad-main">
        <div className="ad-wrap">
          <header className="ad-top">
            {!THUMB.includes(route.page) && (
              <button type="button" className="ad-icon ad-phone -ml-2.5" aria-label="Back to Home" onClick={() => go("home")}>
                <ArrowLeft size={22} />
              </button>
            )}
            <h1>{route.page === "home" ? <Hello name={name} /> : here.label}</h1>
            <button type="button" className="ad-icon ad-phone -mr-2" onClick={() => setFinding(true)} aria-label="Search">
              <Search size={21} />
            </button>
          </header>
          {route.page === "home" ? (
            <Home />
          ) : route.page === "live" ? (
            <Live />
          ) : route.page === "students" ? (
            <Students filter={route.tab} owner={owner} />
          ) : route.page === "safety" ? (
            <Safety tab={route.tab} open={open} onChanged={() => void o.reload()} />
          ) : route.page === "notify" ? (
            <Notify tab={route.tab} target={target} owner={owner} />
          ) : route.page === "growth" ? (
            <Growth />
          ) : route.page === "usage" ? (
            <Usage />
          ) : route.page === "health" ? (
            <Health />
          ) : (
            <Control tab={route.tab} owner={owner} />
          )}
        </div>
      </main>

      <nav className="ad-tabs" aria-label="Main pages">
        {THUMB.map((p) => ALL.find((n) => n.page === p)!).map((n) => (
          <button key={n.page} type="button" className="ad-tab" aria-current={route.page === n.page ? "page" : undefined} onClick={() => go(n.page)}>
            <i>
              <n.icon size={22} strokeWidth={2.1} />
            </i>
            {n.label}
            {n.page === "safety" && open > 0 && <span className="ad-dot">{open}</span>}
          </button>
        ))}
        <button type="button" className="ad-tab" aria-current={!THUMB.includes(route.page) ? "page" : undefined} onClick={() => setMore(true)}>
          <i>
            <Menu size={22} strokeWidth={2.1} />
          </i>
          More
        </button>
      </nav>

      {more && (
        <Drawer title="More" onClose={() => setMore(false)}>
          <section className="ad-panel ad-list">
            {ALL.filter((n) => !THUMB.includes(n.page)).map((n) => (
              <button key={n.page} type="button" className="ad-row" aria-current={route.page === n.page ? "page" : undefined} onClick={() => leave(() => go(n.page))}>
                <span className={cx("ad-chipicon", route.page === n.page && "accent")}>
                  <n.icon size={19} />
                </span>
                <b className="grow">{n.label}</b>
              </button>
            ))}
          </section>
          <section className="ad-panel ad-list mt-3.5">
            <button type="button" className="ad-row" onClick={flip}>
              <span className="ad-chipicon">{dark ? <Sun size={19} /> : <Moon size={19} />}</span>
              <b className="grow">{dark ? "Light" : "Dark"}</b>
            </button>
            <button type="button" className="ad-row" onClick={out}>
              <span className="ad-chipicon">
                <LogOut size={19} />
              </span>
              <span className="grow">
                <b>Sign out</b>
                <small>
                  {name}, {owner ? "owner" : "moderator"}
                </small>
              </span>
            </button>
          </section>
        </Drawer>
      )}
      {route.student && <StudentPanel key={route.student} id={route.student} owner={owner} onNotify={notifyOne} onChanged={() => void o.reload()} />}
      {finding && <Palette onClose={() => setFinding(false)} onTheme={flip} />}
    </div>
  );
}

function Hello({ name }: { name: string }) {
  const h = Number(new Date().toLocaleTimeString("en-GB", { hour: "2-digit", timeZone: "Asia/Kolkata" }));
  const first = /^[a-z]+$/i.test(name) ? `, ${name[0].toUpperCase()}${name.slice(1)}` : "";
  return <>{`Good ${h < 5 ? "night" : h < 12 ? "morning" : h < 17 ? "afternoon" : "evening"}${first}`}</>;
}
