package com.dockin.student;

import android.Manifest;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.webkit.CookieManager;
import android.webkit.WebStorage;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;

import androidx.core.app.NotificationManagerCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.io.IOException;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.lang.ref.WeakReference;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Everything the web app can ask of the phone, as `DockIn` in JavaScript.
 *
 * Kept deliberately small: whether payment detection is on, the switches to
 * turn it on, and the payments waiting to be placed. Each method answers in
 * plain values the web side can show as they are.
 */
@CapacitorPlugin(
        name = "DockIn",
        permissions = {
                @Permission(alias = "notifications", strings = {Manifest.permission.POST_NOTIFICATIONS}),
                @Permission(alias = "microphone", strings = {Manifest.permission.RECORD_AUDIO})
        }
)
public class DockInPlugin extends Plugin {

    /** The running copy, so the listener can hand over a payment the moment it sees one. */
    private static WeakReference<DockInPlugin> live = new WeakReference<>(null);

    /** The "Connect Camu" call, answered once the sign-in screen closes. */
    private PluginCall pendingCamu;

    /** The self-approval call (connect or approve-in-page), answered when its screen closes. */
    private PluginCall pendingApprover;

    @Override
    public void load() {
        live = new WeakReference<>(this);
        // An update or a reboot can drop the hourly check; putting it back is free.
        CollegeJob.schedule(getContext());
        UpdateJob.schedule(getContext());
        // Delivery receipts that couldn't go out when their pushes arrived.
        final Context c = getContext();
        new Thread(() -> {
            Notes.flushAcks(c);
            Notes.flushAnswers(c);
        }, "dockin-acks").start();
    }

    /** Where an in-app update is (downloading, confirm, done, failed), for the open app. */
    static void updateState(String state, String message) {
        DockInPlugin p = live.get();
        if (p == null) return;
        JSObject o = new JSObject();
        o.put("state", state);
        if (message != null) o.put("message", message);
        p.notifyListeners("updateState", o);
    }

    /** Called by the listener. Does nothing when the app is closed; the inbox has it. */
    static void deliver(JSONObject notice) {
        DockInPlugin p = live.get();
        if (p == null) return;
        try {
            p.notifyListeners("notice", JSObject.fromJSONObject(notice));
        } catch (JSONException ignored) {
            // The app will still find it in the inbox.
        }
    }

    /** Called after every college sync, so open screens update by themselves. */
    static void deliverCollege(JSONObject state) {
        DockInPlugin p = live.get();
        if (p == null) return;
        try {
            p.notifyListeners("college", JSObject.fromJSONObject(state));
        } catch (JSONException ignored) {
            // The next college() call returns the same thing.
        }
    }

    /** The Camu sign-in screen closed: signed in, or not. */
    static void camuFinished(final boolean ok, String why) {
        final DockInPlugin p = live.get();
        if (p == null || p.pendingCamu == null) return;
        final PluginCall call = p.pendingCamu;
        p.pendingCamu = null;
        if (!ok) {
            call.reject("Camu was not connected.", why == null ? "closed" : why);
            return;
        }
        // Connected is connected: the screens fill in as the figures come (deliverCollege).
        p.resolveState(call, College.state(p.getContext()));
        p.fillCamu();
    }

    /** Everything from MyCamu, behind the screens. */
    private void fillCamu() {
        final Context c = getContext();
        CollegeJob.schedule(c);
        new Thread(() -> College.sync(c, true), "dockin-camu-first").start();
    }

    /** The self-approval screen closed: whether a login is now saved and taught. */
    static void approverFinished(final boolean saved) {
        final DockInPlugin p = live.get();
        if (p == null || p.pendingApprover == null) return;
        final PluginCall call = p.pendingApprover;
        p.pendingApprover = null;
        JSObject o = new JSObject();
        o.put("saved", saved);
        o.put("taught", Approver.taught(p.getContext()));
        o.put("hasCreds", Approver.hasCreds(p.getContext()));
        o.put("user", Approver.user(p.getContext()));
        call.resolve(o);
    }

    // -------------------------------------------------------------------------
    // State

    @PluginMethod
    public void status(PluginCall call) {
        Context c = getContext();
        JSObject r = new JSObject();
        r.put("notifications", notificationState());
        r.put("battery", unrestricted(c));
        r.put("sdk", Build.VERSION.SDK_INT);
        r.put("maker", Build.MANUFACTURER == null ? "" : Build.MANUFACTURER);
        try {
            PackageInfo info = c.getPackageManager().getPackageInfo(c.getPackageName(), 0);
            r.put("version", info.versionName == null ? "" : info.versionName);
            r.put("build", Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : (long) info.versionCode);
        } catch (PackageManager.NameNotFoundException e) {
            r.put("version", "");
            r.put("build", 0);
        }
        call.resolve(r);
    }

    private String notificationState() {
        if (NotificationManagerCompat.from(getContext()).areNotificationsEnabled()) return "granted";
        if (Build.VERSION.SDK_INT >= 33) {
            PermissionState s = getPermissionState("notifications");
            if (s == PermissionState.PROMPT || s == PermissionState.PROMPT_WITH_RATIONALE) return "prompt";
        }
        return "denied";
    }

    // -------------------------------------------------------------------------
    // Switches

    /**
     * App info. On Android 13 and later a sideloaded app has to be allowed
     * "restricted settings" from here (the ⋮ menu) before notification access
     * can be switched on for it.
     */
    @PluginMethod
    public void openAppSettings(PluginCall call) {
        Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                Uri.fromParts("package", getContext().getPackageName(), null));
        launch(call, i, null);
    }

    /** Not held back by battery saving, so the listener and alarms keep running. */
    static boolean unrestricted(Context c) {
        if (Build.VERSION.SDK_INT < 23) return true;
        PowerManager pm = (PowerManager) c.getSystemService(Context.POWER_SERVICE);
        return pm != null && pm.isIgnoringBatteryOptimizations(c.getPackageName());
    }


    /** Asks Android to stop putting DockIn to sleep. */
    @PluginMethod
    public void openBatterySettings(PluginCall call) {
        Intent i = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                Uri.parse("package:" + getContext().getPackageName()));
        Intent fallback = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
        launch(call, i, fallback);
    }

    /**
     * The phone maker's own "let it run in the background" screens, which
     * Android's settings do not cover. Each maker hides them somewhere else and
     * renames them between versions, so this tries the known ones in turn and
     * falls back to App info.
     */
    @PluginMethod
    public void openOemSettings(PluginCall call) {
        String which = call.getString("which", "autostart");
        Context c = getContext();
        String maker = Build.MANUFACTURER == null ? "" : Build.MANUFACTURER.toLowerCase(java.util.Locale.ROOT);
        java.util.List<Intent> tries = new java.util.ArrayList<>();
        if (maker.contains("xiaomi") || maker.contains("redmi") || maker.contains("poco")) {
            if ("battery".equals(which)) {
                tries.add(cmp("com.miui.powerkeeper", "com.miui.powerkeeper.ui.HiddenAppsConfigActivity")
                        .putExtra("package_name", c.getPackageName())
                        .putExtra("package_label", "DockIn"));
            } else {
                tries.add(cmp("com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity"));
            }
        } else if (maker.contains("samsung")) {
            tries.add(cmp("com.samsung.android.lool", "com.samsung.android.sm.battery.ui.BatteryActivity"));
            tries.add(cmp("com.samsung.android.lool", "com.samsung.android.sm.ui.battery.BatteryActivity"));
            tries.add(cmp("com.samsung.android.sm", "com.samsung.android.sm.ui.battery.BatteryActivity"));
        } else if (maker.contains("oneplus") || maker.contains("oppo") || maker.contains("realme")) {
            tries.add(cmp("com.oplus.safecenter", "com.oplus.safecenter.startupapp.view.StartupAppListActivity"));
            tries.add(cmp("com.coloros.safecenter", "com.coloros.safecenter.permission.startup.StartupAppListActivity"));
            tries.add(cmp("com.coloros.safecenter", "com.coloros.safecenter.startupapp.StartupAppListActivity"));
            tries.add(cmp("com.oneplus.security", "com.oneplus.security.chainlaunch.view.ChainLaunchAppListActivity"));
        } else if (maker.contains("vivo") || maker.contains("iqoo")) {
            if ("battery".equals(which)) {
                tries.add(cmp("com.vivo.abe", "com.vivo.applicationbehaviorengine.ui.ExcessivePowerManagerActivity"));
                tries.add(cmp("com.iqoo.powersaving", "com.iqoo.powersaving.PowerSavingManagerActivity"));
            }
            tries.add(cmp("com.vivo.permissionmanager", "com.vivo.permissionmanager.activity.BgStartUpManagerActivity"));
            tries.add(cmp("com.iqoo.secure", "com.iqoo.secure.ui.phoneoptimize.BgStartUpManager"));
            tries.add(cmp("com.iqoo.secure", "com.iqoo.secure.ui.phoneoptimize.AddWhiteListActivity"));
        }
        for (Intent i : tries) {
            try {
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getActivity().startActivity(i);
                call.resolve();
                return;
            } catch (ActivityNotFoundException | SecurityException e) {
                // renamed or hidden on this version; try the next
            }
        }
        launch(call, null, new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                Uri.fromParts("package", c.getPackageName(), null)));
    }

    private static Intent cmp(String pkg, String cls) {
        return new Intent().setComponent(new ComponentName(pkg, cls));
    }

    /**
     * The screen that lets DockIn install an update: on Samsung, Auto Blocker /
     * Security & privacy (Auto Blocker silently blocks sideloaded installs);
     * everywhere, the per-app "Install unknown apps" toggle. Falls back to App info.
     */
    @PluginMethod
    public void openInstallSettings(PluginCall call) {
        Context c = getContext();
        String maker = Build.MANUFACTURER == null ? "" : Build.MANUFACTURER.toLowerCase(java.util.Locale.ROOT);
        java.util.List<Intent> tries = new java.util.ArrayList<>();
        if (maker.contains("samsung")) {
            tries.add(new Intent("com.samsung.android.sm.ACTION_AUTO_BLOCKER"));
            tries.add(new Intent(Settings.ACTION_SECURITY_SETTINGS));
        }
        if (Build.VERSION.SDK_INT >= 26) {
            tries.add(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + c.getPackageName())));
        }
        for (Intent i : tries) {
            try {
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getActivity().startActivity(i);
                call.resolve();
                return;
            } catch (ActivityNotFoundException | SecurityException e) {
                // not on this build — try the next
            }
        }
        launch(call, null, new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                Uri.fromParts("package", c.getPackageName(), null)));
    }

    @PluginMethod
    public void openNotificationSettings(PluginCall call) {
        Intent i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                .putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName());
        Intent fallback = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                Uri.fromParts("package", getContext().getPackageName(), null));
        launch(call, i, fallback);
    }

    /**
     * The web app has drawn its first real screen. Until this, the launch splash
     * is held on screen, so the cap animation hands straight over to the app with
     * no blank screen in between.
     */
    @PluginMethod
    public void appReady(PluginCall call) {
        android.app.Activity a = getActivity();
        if (a instanceof MainActivity) {
            ((MainActivity) a).markContentReady();
        }
        call.resolve();
        // Opened cold from a link (QR seen by Google Lens, a shared invite) or a
        // notification: now that the screens are up, go where it pointed.
        if (a != null) handleOnNewIntent(a.getIntent());
    }

    private void launch(PluginCall call, Intent first, Intent fallback) {
        try {
            if (first != null) {
                getActivity().startActivity(first);
                call.resolve();
                return;
            }
        } catch (ActivityNotFoundException | SecurityException e) {
            // Some phones rename or hide these screens; the fallback is the general one.
        }
        if (fallback == null) {
            call.reject("This phone does not have that settings screen.");
            return;
        }
        try {
            getActivity().startActivity(fallback);
            call.resolve();
        } catch (ActivityNotFoundException | SecurityException e) {
            call.reject("This phone does not have that settings screen.");
        }
    }

    /** Android 13+ asks; older phones have notifications on unless switched off. */
    @PluginMethod
    public void requestNotifications(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "notificationsAnswered");
            return;
        }
        notificationsAnswered(call);
    }

    @PermissionCallback
    private void notificationsAnswered(PluginCall call) {
        JSObject r = new JSObject();
        r.put("notifications", notificationState());
        call.resolve(r);
    }

    // -------------------------------------------------------------------------
    // College: Camu and the LMS

    @PluginMethod
    public void college(PluginCall call) {
        resolveState(call, College.state(getContext()));
    }

    /** Opens Camu's sign-in inside the app; answers with the first sync once signed in. */
    @PluginMethod
    public void connectCamu(PluginCall call) {
        openCamuSignIn(call, false);
    }

    /**
     * Quietly renews an expired Camu session. With the parents' login saved nothing is
     * seen at all. Without it a "Reconnecting…" screen rides the sign-in Microsoft
     * already remembers, and only if that needs a tap does the page appear. Does
     * nothing (and is cheap to call) when Camu is not set up.
     */
    @PluginMethod
    public void renewCamu(final PluginCall call) {
        final Context c = getContext();
        if (!Camu.connected(c)) {
            call.reject("Camu is not connected.");
            return;
        }
        new Thread(() -> {
            try {
                if (Camu.renew(c, null)) {
                    resolveState(call, College.sync(c, false));
                    return;
                }
            } catch (IOException e) {
                call.reject("Couldn't reach MyCamu.", "network"); // its page would not open either
                return;
            }
            getActivity().runOnUiThread(() -> openCamuSignIn(call, true));
        }, "dockin-camu-renew").start();
    }

    private void openCamuSignIn(PluginCall call, boolean silent) {
        if (pendingCamu != null) pendingCamu.reject("Started again.");
        pendingCamu = call;
        Intent i = new Intent(getContext(), CamuLoginActivity.class)
                .putExtra(CamuLoginActivity.EXTRA_SILENT, silent);
        try {
            getActivity().startActivity(i);
        } catch (ActivityNotFoundException e) {
            pendingCamu = null;
            call.reject("Could not open the Camu sign-in.");
        }
    }

    /** An earlier semester's attendance was just learned: open screens read it with camuSemesters(). */
    static void semsFound() {
        DockInPlugin p = live.get();
        if (p != null) p.notifyListeners("semesters", new JSObject());
    }

    /** Attendance of earlier semesters, as learned from MyCamu's own page (JSON text). */
    @PluginMethod
    public void camuSemesters(PluginCall call) {
        JSObject o = new JSObject();
        o.put("items", CamuSems.items(getContext()).toString());
        call.resolve(o);
    }

    /** Opens Camu, signed in, at a path (the leave / gate-pass form), with a note on top. */
    @PluginMethod
    public void openCamu(PluginCall call) {
        if (!Camu.connected(getContext())) {
            call.reject("Connect Camu first.");
            return;
        }
        Intent i = new Intent(getContext(), CamuLoginActivity.class)
                .putExtra(CamuLoginActivity.EXTRA_BROWSE, true)
                .putExtra(CamuLoginActivity.EXTRA_PATH, call.getString("path", "/"))
                .putExtra(CamuLoginActivity.EXTRA_NOTE, call.getString("note", ""));
        Integer sem = call.getInt("sem");
        if (sem != null) i.putExtra(CamuLoginActivity.EXTRA_SEM, sem.intValue());
        // The leave's parent-approval screenshot: kept ready so Camu's own upload
        // button can be handed this exact image with one tap.
        String proof = call.getString("proofData");
        java.io.File dir = new java.io.File(getContext().getCacheDir(), "camu-proof");
        java.io.File[] old = dir.listFiles();
        if (old != null) for (java.io.File f : old) f.delete();
        if (proof != null && !proof.isEmpty()) {
            try {
                dir.mkdirs();
                String safe = call.getString("proofName", "mail-screenshot.jpg").replaceAll("[^A-Za-z0-9._-]", "_");
                java.io.File out = new java.io.File(dir, safe.isEmpty() ? "mail-screenshot.jpg" : safe);
                try (java.io.FileOutputStream f = new java.io.FileOutputStream(out)) {
                    f.write(android.util.Base64.decode(proof, android.util.Base64.DEFAULT));
                }
                i.putExtra(CamuLoginActivity.EXTRA_PROOF, out.getAbsolutePath());
            } catch (Exception e) {
                // Without it the student simply picks the screenshot in Camu as usual.
            }
        }
        try {
            getActivity().startActivity(i);
            call.resolve();
        } catch (ActivityNotFoundException e) {
            call.reject("Could not open Camu.");
        }
    }

    /**
     * Opens the self-approval login inside DockIn: a fresh MyCamu sign-in for the
     * college's approval account, landing on the page given (the student's passes
     * for approving). The student signs in once and approves; DockIn learns both
     * so it can do it on its own next time. Answered when the screen closes.
     */
    @PluginMethod
    public void openApprover(PluginCall call) {
        if (pendingApprover != null) pendingApprover.reject("Started again.");
        pendingApprover = call;
        Context c = getContext();
        Intent i = new Intent(c, CamuLoginActivity.class)
                .putExtra(CamuLoginActivity.EXTRA_APPROVER, true)
                .putExtra(CamuLoginActivity.EXTRA_PATH, call.getString("path", "/"))
                .putExtra(CamuLoginActivity.EXTRA_NOTE, call.getString("note", ""))
                // Pre-fill the sign-in with the typed username/password, if saved.
                .putExtra(CamuLoginActivity.EXTRA_FILL_USER, Approver.typedUser(c))
                .putExtra(CamuLoginActivity.EXTRA_FILL_PASS, Approver.typedPass(c));
        try {
            getActivity().startActivity(i);
        } catch (ActivityNotFoundException e) {
            pendingApprover = null;
            call.reject("Could not open the approval sign-in.");
        }
    }

    /** Saves the approval username/password the student typed (for pre-fill + renewal). */
    @PluginMethod
    public void saveApproverCreds(PluginCall call) {
        Approver.saveCreds(getContext(), call.getString("user", ""), call.getString("pass", ""));
        call.resolve();
    }

    /**
     * Signs the approval login in, straight from the username and password typed in
     * DockIn. Rejects "wrong" when MyCamu won't have them, "network" when it can't be asked.
     */
    @PluginMethod
    public void signInApprover(final PluginCall call) {
        final Context c = getContext();
        final String user = call.getString("user", "");
        final String pass = call.getString("pass", "");
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    JSONObject who = Approver.signIn(c, user, pass);
                    // The same login reads attendance, timetable and mess: if MyCamu is not
                    // connected here, or was signed out, it is now.
                    boolean needed = !Camu.connected(c) || College.signedOut(c);
                    call.resolve();
                    if (needed && who != null && Camu.adopt(c, who)) fillCamu();
                } catch (Approver.Wrong e) {
                    call.reject("MyCamu didn't accept that username or password.", "wrong");
                } catch (Exception e) {
                    call.reject("Couldn't reach MyCamu.", "network");
                }
            }
        }, "dockin-approver-in").start();
    }

    /** Whether a self-approval login is saved, taught (DockIn can approve on its own), and who. */
    @PluginMethod
    public void approverState(PluginCall call) {
        Context c = getContext();
        JSObject o = new JSObject();
        o.put("saved", Approver.saved(c));
        o.put("taught", Approver.taught(c));
        o.put("hasCreds", Approver.hasCreds(c));
        o.put("user", Approver.user(c));
        call.resolve(o);
    }

    /** Forgets the self-approval login (its session, sign-in and learned approve). */
    @PluginMethod
    public void forgetApprover(PluginCall call) {
        Approver.forget(getContext());
        call.resolve();
    }

    /** The raw change-y requests the approval page sent — to pin down MyCamu's real approve. */
    @PluginMethod
    public void approverCaptured(PluginCall call) {
        JSObject o = new JSObject();
        o.put("items", Approver.captured(getContext()));
        call.resolve(o);
    }

    /**
     * Approves one pass on its own, with the saved approval login — no screen, no
     * second app. Rejects "teach" when DockIn hasn't learned the approve yet (open
     * the approval screen once), "expired"/"network" when it couldn't be done.
     */
    @PluginMethod
    public void approveSelf(final PluginCall call) {
        final Context c = getContext();
        final String id = call.getString("id", "");
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    String status = Approver.approve(c, id);
                    JSObject o = new JSObject();
                    o.put("approved", true);
                    o.put("status", status);
                    call.resolve(o);
                } catch (Approver.NeedsTeaching e) {
                    call.reject("Approve one pass in DockIn first.", "teach");
                } catch (Approver.Expired e) {
                    call.reject("Your approval sign-in has ended.", "expired");
                } catch (IllegalArgumentException e) {
                    call.reject(e.getMessage(), "invalid");
                } catch (Exception e) {
                    call.reject("Couldn't reach MyCamu.", "network");
                }
            }
        }, "dockin-approve").start();
    }

    /**
     * Who this phone's MyCamu sign-in says the student is: enrollment number,
     * MyCamu's student id and name (for the DockIn username). Empty enrollment
     * when MyCamu was connected before DockIn read it — sign in to MyCamu again.
     */
    @PluginMethod
    public void camuIdentity(PluginCall call) {
        Context c = getContext();
        JSObject o = new JSObject();
        boolean on = Camu.connected(c);
        o.put("connected", on);
        JSONObject id = on ? Camu.ids(c) : null;
        o.put("enrollment", id == null ? "" : id.optString("enr", ""));
        o.put("stuId", id == null ? "" : id.optString("StuID", ""));
        o.put("name", id == null ? "" : id.optString("name", ""));
        call.resolve(o);
    }

    /** Can DockIn send a pass to MyCamu itself (signed in, and the login id learned)? */
    @PluginMethod
    public void camuCanMakePass(PluginCall call) {
        JSObject o = new JSObject();
        boolean ok = Camu.canMakePass(getContext());
        o.put("ok", ok);
        o.put("connected", Camu.connected(getContext()));
        o.put("taught", ok || Camu.taught(getContext()));
        call.resolve(o);
    }

    /** One kind of pass DockIn can send: how to find it in MyCamu's list, and how to send it. */
    private interface PassJob {
        JSONObject find(JSONArray list);

        JSONObject send() throws Exception;
    }

    /**
     * The same careful path for every pass: not again if MyCamu already has it;
     * send; then MyCamu's list decides (it can answer "duplicate" for a pass it
     * has just made). Resolves {made, already?, code?, message?, record?}.
     */
    private void runPass(final PluginCall call, final PassJob job) {
        final Context c = getContext();
        new Thread(new Runnable() {
            @Override
            public void run() {
                JSObject out = new JSObject();
                try {
                    JSONObject had = job.find(Camu.passes(c));
                    if (had != null) {
                        out.put("made", true);
                        out.put("already", true);
                        out.put("record", had.toString());
                        call.resolve(out);
                        return;
                    }
                    String code = "";
                    String message = "";
                    Exception sendFailed = null;
                    try {
                        JSONObject res = job.send();
                        Object data = res.opt("data");
                        code = data instanceof JSONObject ? ((JSONObject) data).optString("code", "") : "";
                        Object errors = res.opt("errors");
                        if (errors instanceof JSONObject) {
                            message = ((JSONObject) errors).optString("message", "");
                            if (code.isEmpty()) code = "ERRORS";
                        } else if (code.isEmpty() && errors != null && errors != JSONObject.NULL) code = "ERRORS";
                    } catch (IOException e) {
                        // It may still have reached MyCamu: the list decides.
                        sendFailed = e;
                    }
                    JSONObject found = null;
                    for (int i = 0; i < 4 && found == null; i++) {
                        if (i > 0) Thread.sleep(1200);
                        try {
                            found = job.find(Camu.passes(c));
                        } catch (IOException e) {
                            if (i == 3 && sendFailed == null) sendFailed = e;
                        }
                    }
                    if (found != null) {
                        out.put("made", true);
                        out.put("record", found.toString());
                        if (!code.isEmpty()) out.put("code", code);
                        call.resolve(out);
                        return;
                    }
                    if (sendFailed != null && code.isEmpty()) throw sendFailed;
                    out.put("made", false);
                    out.put("code", code.isEmpty() ? "NOT_IN_LIST" : code);
                    if (!message.isEmpty()) out.put("message", message);
                    call.resolve(out);
                } catch (Camu.Expired e) {
                    call.reject("MyCamu sign-in has ended.", "expired");
                } catch (Camu.NeedsTeaching e) {
                    call.reject("Make one pass in MyCamu through DockIn first.", "teach");
                } catch (IllegalArgumentException e) {
                    call.reject(e.getMessage(), "invalid");
                } catch (Exception e) {
                    call.reject("Couldn't reach MyCamu.", "network");
                }
            }
        }, "dockin-camu-pass").start();
    }

    /** Sends a Day Out Pass to MyCamu, then makes sure MyCamu lists it. */
    @PluginMethod
    public void camuDayOut(final PluginCall call) {
        final Context c = getContext();
        final String day = call.getString("date", "");
        final String from = call.getString("from", "");
        final String to = call.getString("to", "");
        final String reason = call.getString("reason", "");
        runPass(call, new PassJob() {
            @Override
            public JSONObject find(JSONArray list) {
                return Camu.findDayOut(list, day, from, to);
            }

            @Override
            public JSONObject send() throws Exception {
                return Camu.makeDayOut(c, day, from, to, reason);
            }
        });
    }

    /**
     * Sends a Leave Out Pass with the parent-approval mail screenshot, the way
     * MyCamu's form does: the file twice (two ids), then the leave.
     */
    @PluginMethod
    public void camuLeaveOut(final PluginCall call) {
        final Context c = getContext();
        final String fromDay = call.getString("fromDate", "");
        final String from = call.getString("fromTime", "");
        final String toDay = call.getString("toDate", "");
        final String to = call.getString("toTime", "");
        final String reason = call.getString("reason", "");
        final String proof = call.getString("proofData", "");
        final String name = call.getString("proofName", "mail-screenshot.jpg").replaceAll("[^A-Za-z0-9._-]", "_");
        final String mime = call.getString("proofType", "image/jpeg");
        runPass(call, new PassJob() {
            @Override
            public JSONObject find(JSONArray list) {
                return Camu.findLeaveOut(list, fromDay, from, toDay, to);
            }

            @Override
            public JSONObject send() throws Exception {
                // Everything is checked before the screenshot leaves the phone.
                Camu.checkLeave(fromDay, from, toDay, to, reason);
                if (proof == null || proof.isEmpty()) throw new IllegalArgumentException("A leave needs the mail screenshot.");
                byte[] bytes = android.util.Base64.decode(proof, android.util.Base64.DEFAULT);
                if (bytes.length == 0 || bytes.length > 8 * 1024 * 1024) throw new IllegalArgumentException("That screenshot can't be sent — pick it again.");
                String attId = Camu.uploadFile(c, bytes, name, mime);
                String atchId = Camu.uploadFile(c, bytes, name, mime);
                return Camu.makeLeaveOut(c, fromDay, from, toDay, to, reason, name, attId, atchId);
            }
        });
    }

    /**
     * Cancels one of the student's passes in MyCamu, then reads MyCamu's list
     * to be sure it now shows cancelled. Only a pass in this student's own list
     * can be cancelled. Resolves {cancelled, code?}.
     */
    @PluginMethod
    public void camuCancel(final PluginCall call) {
        final Context c = getContext();
        final String id = call.getString("id", "");
        new Thread(new Runnable() {
            @Override
            public void run() {
                JSObject out = new JSObject();
                try {
                    JSONObject p = Camu.byId(Camu.passes(c), id);
                    if (p == null) throw new IllegalArgumentException("That pass isn't in your MyCamu list.");
                    if (Camu.isCancelled(p)) {
                        out.put("cancelled", true);
                        out.put("already", true);
                        call.resolve(out);
                        return;
                    }
                    String code = "";
                    Exception sendFailed = null;
                    try {
                        code = Camu.cancelPass(c, id);
                    } catch (IOException e) {
                        sendFailed = e;
                    }
                    boolean done = false;
                    for (int i = 0; i < 4 && !done; i++) {
                        if (i > 0) Thread.sleep(1000);
                        try {
                            JSONObject now = Camu.byId(Camu.passes(c), id);
                            done = now == null || Camu.isCancelled(now);
                        } catch (IOException e) {
                            if (i == 3 && sendFailed == null) sendFailed = e;
                        }
                    }
                    if (!done && sendFailed != null) throw sendFailed;
                    out.put("cancelled", done);
                    if (!code.isEmpty()) out.put("code", code);
                    call.resolve(out);
                } catch (Camu.Expired e) {
                    call.reject("MyCamu sign-in has ended.", "expired");
                } catch (IllegalArgumentException e) {
                    call.reject(e.getMessage(), "invalid");
                } catch (Exception e) {
                    call.reject("Couldn't reach MyCamu.", "network");
                }
            }
        }, "dockin-camu-cancel").start();
    }

    /** MyCamu's own list of the student's passes (to bring statuses up to date). */
    @PluginMethod
    public void camuPasses(final PluginCall call) {
        final Context c = getContext();
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    JSObject out = new JSObject();
                    out.put("items", Camu.passes(c).toString());
                    call.resolve(out);
                } catch (Camu.Expired e) {
                    call.reject("MyCamu sign-in has ended.", "expired");
                } catch (Exception e) {
                    call.reject("Couldn't reach MyCamu.", "network");
                }
            }
        }, "dockin-camu-passes").start();
    }

    /** Shares a line of text through the phone's share sheet (WhatsApp, SMS…). */
    @PluginMethod
    public void shareText(PluginCall call) {
        String text = call.getString("text", "");
        if (text == null || text.isEmpty()) {
            call.reject("Nothing to share.");
            return;
        }
        Intent send = new Intent(Intent.ACTION_SEND);
        send.setType("text/plain");
        send.putExtra(Intent.EXTRA_TEXT, text);
        try {
            getActivity().startActivity(Intent.createChooser(send, call.getString("title", "Share")));
            call.resolve();
        } catch (ActivityNotFoundException e) {
            call.reject("No app on this phone can share text.");
        }
    }

    /** Forgets what the Camu page sent (after it has been shared with the DockIn team). */
    @PluginMethod
    public void clearCamuCaptured(PluginCall call) {
        getContext().getSharedPreferences(CamuLoginActivity.PREFS_CAPTURE, Context.MODE_PRIVATE)
                .edit().remove("items").remove("picked").remove("writes").apply();
        call.resolve();
    }

    /** What the Camu page sent while open in DockIn (see CamuLoginActivity.CAPTURE). */
    @PluginMethod
    public void camuCaptured(PluginCall call) {
        android.content.SharedPreferences p = getContext()
                .getSharedPreferences(CamuLoginActivity.PREFS_CAPTURE, Context.MODE_PRIVATE);
        JSObject out = new JSObject();
        out.put("items", p.getString("items", "[]"));
        out.put("picked", p.getString("picked", "[]"));
        out.put("writes", p.getString("writes", "[]"));
        call.resolve(out);
    }

    @PluginMethod
    public void connectLms(final PluginCall call) {
        final String user = call.getString("username");
        final String pass = call.getString("password");
        if (user == null || user.trim().isEmpty() || pass == null || pass.isEmpty()) {
            call.reject("Enter your LMS username and password.");
            return;
        }
        final Context c = getContext();
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    College.lmsJustRead(c, Lms.connect(c, user, pass));
                } catch (Lms.Refused e) {
                    call.reject(e.getMessage());
                    return;
                } catch (Exception e) {
                    call.reject("Could not reach the LMS. Check the internet and try again.");
                    return;
                }
                // Signed in and the list is here: say so now. The full sync, Camu included, follows on its own.
                resolveState(call, College.state(c));
                CollegeJob.schedule(c);
                College.sync(c, false);
            }
        }, "dockin-lms-connect").start();
    }

    /**
     * Opens a document in whichever app the phone has for it (PDF viewer, Word…).
     * The WebView cannot download a file the page made, so the page hands the
     * bytes here; they go to the app's cache and out through the FileProvider.
     */
    @PluginMethod
    public void openFile(PluginCall call) {
        String name = call.getString("name", "document");
        String mime = call.getString("mime", "application/octet-stream");
        String b64 = call.getString("data");
        if (b64 == null) {
            call.reject("No file.");
            return;
        }
        try {
            java.io.File dir = new java.io.File(getContext().getCacheDir(), "shared");
            dir.mkdirs();
            String safe = name.replaceAll("[^A-Za-z0-9._ -]", "_");
            java.io.File out = new java.io.File(dir, safe.isEmpty() ? "document" : safe);
            try (java.io.FileOutputStream f = new java.io.FileOutputStream(out)) {
                f.write(android.util.Base64.decode(b64, android.util.Base64.DEFAULT));
            }
            Uri uri = androidx.core.content.FileProvider.getUriForFile(
                    getContext(), getContext().getPackageName() + ".fileprovider", out);
            Intent view = new Intent(Intent.ACTION_VIEW);
            view.setDataAndType(uri, mime);
            view.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            Intent chooser = Intent.createChooser(view, "Open " + name);
            chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getActivity().startActivity(chooser);
            call.resolve();
        } catch (ActivityNotFoundException e) {
            call.reject("No app on this phone opens this kind of file.");
        } catch (Exception e) {
            call.reject("Could not open the file.");
        }
    }

    /** The web says whether the live site (its service worker) or the APK's copy should open screens. */
    @PluginMethod
    public void setLive(PluginCall call) {
        Bundled.setLive(getContext(), Boolean.TRUE.equals(call.getBoolean("on", false)));
        call.resolve();
    }

    /** Is there a newer APK on GitHub? {current, latest, name} */
    @PluginMethod
    public void checkUpdate(final PluginCall call) {
        final Context c = getContext();
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    Updater.Release r = Updater.latest();
                    JSObject out = new JSObject();
                    out.put("current", Updater.current(c));
                    out.put("latest", r.code);
                    out.put("name", r.name);
                    out.put("ready", r.code > Updater.current(c) && Updater.ready(c, r));
                    out.put("canInstall", Updater.canInstall(c));
                    call.resolve(out);
                } catch (Exception e) {
                    call.reject("Could not check for updates.");
                }
            }
        }, "dockin-update-check").start();
    }

    /** What this build's updater can do, so the web knows it is talking to it (older builds lack this). */
    @PluginMethod
    public void updateInfo(PluginCall call) {
        JSObject out = new JSObject();
        out.put("v", 2);
        out.put("canInstall", Updater.canInstall(getContext()));
        call.resolve(out);
    }

    private static final java.util.concurrent.atomic.AtomicBoolean updating = new java.util.concurrent.atomic.AtomicBoolean(false);
    private static final java.util.concurrent.atomic.AtomicBoolean prefetching = new java.util.concurrent.atomic.AtomicBoolean(false);

    /** An update was offered: on Wi-Fi, start downloading it now, quietly. Answers at once. */
    @PluginMethod
    public void prefetchUpdate(PluginCall call) {
        call.resolve();
        final Context c = getContext();
        if (!prefetching.compareAndSet(false, true)) return;
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    Updater.prefetch(c, new Updater.Progress() {
                        @Override
                        public void at(int percent) {
                            JSObject p = new JSObject();
                            p.put("percent", percent);
                            notifyListeners("updateProgress", p);
                        }
                    });
                } finally {
                    prefetching.set(false);
                }
            }
        }, "dockin-update-prefetch").start();
    }

    /**
     * Downloads the newest APK (resuming, checked end to end) and hands it to
     * Android's installer. Reports "updateProgress" {percent} and "updateState"
     * {state: downloading | verifying | installing | confirm | done | failed}.
     * Rejects "ALLOW_INSTALL" (after opening the setting) when DockIn may not
     * install apps yet.
     */
    @PluginMethod
    public void installUpdate(final PluginCall call) {
        final Context c = getContext();
        if (!Updater.canInstall(c)) {
            try {
                Intent i = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + c.getPackageName()));
                getActivity().startActivity(i);
            } catch (Exception ignored) {
                // Some phones hide it; the message tells them where to look.
            }
            call.reject("ALLOW_INSTALL");
            return;
        }
        if (!updating.compareAndSet(false, true)) {
            call.reject("BUSY");
            return;
        }
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    Updater.Release r = Updater.latest();
                    if (r.code <= Updater.current(c)) {
                        call.reject("You already have the newest DockIn.");
                        return;
                    }
                    updateState("downloading", null);
                    java.io.File apk = Updater.download(Updater.dir(c), r, Updater.BASE + "DockIn.apk", new Updater.Progress() {
                        @Override
                        public void at(int percent) {
                            JSObject p = new JSObject();
                            p.put("percent", percent);
                            notifyListeners("updateProgress", p);
                        }
                    });
                    updateState("verifying", null);
                    Updater.verify(c, apk);
                    updateState("installing", null);
                    Updater.install(c, apk);
                    call.resolve();
                } catch (Exception e) {
                    String m = e.getMessage();
                    call.reject(m != null && !m.isEmpty() && !m.startsWith("GitHub") ? m : "The download did not finish. Try again on a better connection.");
                } finally {
                    updating.set(false);
                }
            }
        }, "dockin-update").start();
    }

    /** Submits a file to this student's own LMS assignment, with their saved login. */
    @PluginMethod
    public void lmsSubmit(final PluginCall call) {
        // Not call.getLong: a small number arrives from JavaScript as an Integer,
        // and Capacitor's getLong only accepts a Long — every hand-in failed with
        // "Missing the assignment" because of it.
        final Long instance = longArg(call, "instance", null);
        final String name = call.getString("name");
        final String mime = call.getString("mime", "application/octet-stream");
        final String b64 = call.getString("data");
        // The assignment page's id (from its link) and its title: to find the right assignment for sure.
        final Long cmid = longArg(call, "cmid", null);
        final String title = call.getString("title");
        if (instance == null || name == null || b64 == null) {
            call.reject("Missing the assignment or the file.");
            return;
        }
        final Context c = getContext();
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    byte[] data = android.util.Base64.decode(b64, android.util.Base64.DEFAULT);
                    JSObject res = new JSObject();
                    res.put("status", Lms.submitAssignment(c, instance, cmid == null ? 0 : cmid, title, name, mime, data));
                    call.resolve(res);
                } catch (Lms.WebOnly e) {
                    call.reject("WEB_ONLY");
                } catch (Lms.Refused e) {
                    call.reject(e.getMessage());
                } catch (Exception e) {
                    call.reject(e.getMessage() == null ? "Could not reach the LMS." : e.getMessage());
                }
            }
        }, "dockin-lms-submit").start();
    }

    /** Kept alive while it prints; a WebView nobody holds can be collected mid-way. */
    private android.webkit.WebView printing;

    /**
     * Turns a page of HTML (a Word file drawn by the web app) into an A4 PDF,
     * the way "Print → Save as PDF" would, without showing any dialog.
     */
    @PluginMethod
    public void htmlToPdf(final PluginCall call) {
        final String html = call.getString("html");
        if (html == null || html.isEmpty()) {
            call.reject("Nothing to convert.");
            return;
        }
        if (getActivity() == null) {
            call.reject("Open DockIn and try again.");
            return;
        }
        final Context c = getContext();
        final boolean[] finished = {false};
        getActivity().runOnUiThread(new Runnable() {
            @Override
            public void run() {
                final android.webkit.WebView w = new android.webkit.WebView(c);
                printing = w;
                final android.os.Handler ui = new android.os.Handler(android.os.Looper.getMainLooper());
                ui.postDelayed(new Runnable() {
                    @Override
                    public void run() {
                        if (finished[0]) return;
                        finished[0] = true;
                        printing = null;
                        w.destroy();
                        call.reject("Converting took too long.");
                    }
                }, 45000);
                w.setWebViewClient(new android.webkit.WebViewClient() {
                    private boolean started = false;

                    @Override
                    public void onPageFinished(android.webkit.WebView view, String url) {
                        if (started) return;
                        started = true;
                        android.print.PrintAttributes attrs = new android.print.PrintAttributes.Builder()
                                .setMediaSize(android.print.PrintAttributes.MediaSize.ISO_A4)
                                .setResolution(new android.print.PrintAttributes.Resolution("pdf", "pdf", 300, 300))
                                .setMinMargins(android.print.PrintAttributes.Margins.NO_MARGINS)
                                .build();
                        final java.io.File out = new java.io.File(c.getCacheDir(), "dockin-print.pdf");
                        android.print.DockInPdfPrinter.print(view.createPrintDocumentAdapter("DockIn"), attrs, out,
                                new android.print.DockInPdfPrinter.Done() {
                                    @Override
                                    public void ok(final java.io.File f) {
                                        new Thread(new Runnable() {
                                            @Override
                                            public void run() {
                                                try {
                                                    byte[] bytes = readAll(f);
                                                    //noinspection ResultOfMethodCallIgnored
                                                    f.delete();
                                                    JSObject res = new JSObject();
                                                    res.put("data", android.util.Base64.encodeToString(bytes, android.util.Base64.NO_WRAP));
                                                    done(true);
                                                    call.resolve(res);
                                                } catch (Exception e) {
                                                    done(true);
                                                    call.reject("Could not read the PDF.");
                                                }
                                            }
                                        }, "dockin-print").start();
                                    }

                                    @Override
                                    public void fail(String message) {
                                        done(true);
                                        call.reject(message);
                                    }

                                    private void done(boolean b) {
                                        ui.post(new Runnable() {
                                            @Override
                                            public void run() {
                                                finished[0] = true;
                                                printing = null;
                                                w.destroy();
                                            }
                                        });
                                    }
                                });
                    }
                });
                w.loadDataWithBaseURL("https://dockin.app/print/", html, "text/html", "utf-8", null);
            }
        });
    }

    private static byte[] readAll(java.io.File f) throws java.io.IOException {
        java.io.FileInputStream in = new java.io.FileInputStream(f);
        try {
            java.io.ByteArrayOutputStream buf = new java.io.ByteArrayOutputStream();
            byte[] chunk = new byte[16384];
            int n;
            while ((n = in.read(chunk)) > 0) buf.write(chunk, 0, n);
            return buf.toByteArray();
        } finally {
            in.close();
        }
    }

    @PluginMethod
    public void disconnectCollege(PluginCall call) {
        String which = call.getString("which");
        Context c = getContext();
        if ("camu".equals(which)) {
            Camu.forget(c);
            College.clear(c, "camu");
            // Forget who was signed in, too (Microsoft + Camu cookies and Camu's saved
            // state), so the next person on this phone is asked to sign in.
            CookieManager.getInstance().removeAllCookies(null);
            CookieManager.getInstance().flush();
            WebStorage.getInstance().deleteOrigin(Camu.BASE);
        } else if ("lms".equals(which)) {
            Lms.forget(c);
            College.clear(c, "lms");
        } else {
            call.reject("Say which: camu or lms.");
            return;
        }
        CollegeJob.schedule(c);
        resolveState(call, College.state(c));
    }

    /** Fetches now. `full` also re-reads every class of every subject. */
    @PluginMethod
    public void syncCollege(final PluginCall call) {
        final boolean full = Boolean.TRUE.equals(call.getBoolean("full", false));
        final Context c = getContext();
        new Thread(new Runnable() {
            @Override
            public void run() {
                resolveState(call, College.sync(c, full));
            }
        }, "dockin-college-now").start();
    }

    private void resolveState(PluginCall call, JSONObject state) {
        try {
            call.resolve(JSObject.fromJSONObject(state));
        } catch (JSONException e) {
            call.reject("Could not read what was saved.");
        }
    }

    /** What this build's push handling can do: 'data1' = shows chat pushes itself and sends ✓✓ receipts, 'act1' = can answer from them, 'mic1' = voice messages. */
    @PluginMethod
    public void pushCaps(PluginCall call) {
        JSObject o = new JSObject();
        o.put("caps", "data1,act1,mic1");
        call.resolve(o);
    }

    /** The chat on screen (null when none): it isn't notified, and its notification is cleared. */
    @PluginMethod
    public void setOpenChat(PluginCall call) {
        String thread = call.getString("thread");
        Notes.openChat = thread;
        if (thread != null) Notes.clear(getContext(), thread);
        call.resolve();
    }

    /** Signed out: this account's chats leave the notification shade, and nothing can answer them any more. */
    @PluginMethod
    public void forgetChats(PluginCall call) {
        Notes.forgetAll(getContext());
        call.resolve();
    }

    /** The summary home-screen widgets draw from (JSON text); they redraw at once. */
    @PluginMethod
    public void setWidgets(PluginCall call) {
        String data = call.getString("data");
        if (data != null && data.length() < 400_000) Widgets.save(getContext(), data);
        call.resolve();
    }

    /** A whole number from JavaScript, however the bridge typed it (Integer, Long, Double or text). */
    static Long longArg(PluginCall call, String name, Long fallback) {
        Object v = call.getData() == null ? null : call.getData().opt(name);
        if (v instanceof Number) return ((Number) v).longValue();
        if (v instanceof String) {
            try {
                return Long.parseLong(((String) v).trim());
            } catch (NumberFormatException ignored) {
                // fall through
            }
        }
        return fallback;
    }

    /** What was shared into DockIn (text, subject, files copied into the cache), once. */
    @PluginMethod
    public void takeShare(PluginCall call) {
        org.json.JSONObject w = ShareIn.take();
        JSObject o = new JSObject();
        if (w != null) {
            try {
                o = JSObject.fromJSONObject(w);
            } catch (JSONException ignored) {
                // Empty answer: nothing to share.
            }
        }
        call.resolve(o);
    }

    /** A piece of a shared file (base64), so big files cross the bridge in parts. */
    @PluginMethod
    public void readShared(final PluginCall call) {
        final String path = call.getString("path");
        final long offset = longArg(call, "offset", 0L);
        final int length = Math.max(1, Math.min(call.getInt("length", 1 << 20), 4 << 20));
        if (path == null) {
            call.reject("No file.");
            return;
        }
        final Context c = getContext();
        new Thread(() -> {
            try {
                JSObject o = new JSObject();
                o.put("data", ShareIn.chunk(c, path, offset, length));
                call.resolve(o);
            } catch (Exception e) {
                call.reject("Could not read the shared file.");
            }
        }, "dockin-share-read").start();
    }

    /** Done with shared files: delete the copies. */
    @PluginMethod
    public void clearShared(PluginCall call) {
        ShareIn.clear(getContext());
        call.resolve();
    }

    /** The app hands over the upcoming reminders (class, task, attendance); the
     * phone sets the alarms. The whole list replaces the last one. */
    @PluginMethod
    public void scheduleReminders(PluginCall call) {
        JSArray items = call.getArray("items");
        try {
            Reminders.schedule(getContext(), items != null ? items : new org.json.JSONArray());
        } catch (RuntimeException ignored) {
        }
        call.resolve();
    }

    // -------------------------------------------------------------------------
    // Lifecycle

    /** A tap on one of DockIn's own notifications says which screen to open. */
    @Override
    protected void handleOnNewIntent(Intent intent) {
        if (intent == null) return;
        // Shared from another app (text, a link, documents): copy it in, then tell
        // the web app, which opens Friends to pick who gets it.
        if (ShareIn.isShare(intent)) {
            final Intent shared = new Intent(intent);
            intent.setAction(Intent.ACTION_MAIN); // taken: reopening from recents doesn't share again
            intent.replaceExtras(new android.os.Bundle());
            final Context c = getContext();
            new Thread(() -> {
                try {
                    ShareIn.put(ShareIn.read(c, shared));
                    notifyListeners("share", new JSObject(), true);
                } catch (Exception ignored) {
                    // Nothing readable was shared.
                }
            }, "dockin-share-in").start();
            return;
        }
        String path = intent.getStringExtra(MainActivity.EXTRA_OPEN);
        // A DockIn link: https://dock-in.vercel.app/circle?join=… or dockin://open/circle?add=…
        Uri link = intent.getData();
        if (path == null && link != null) {
            String host = link.getHost();
            if ("dock-in.vercel.app".equals(host) || "dockin".equals(link.getScheme())) {
                String p = link.getPath() == null || link.getPath().isEmpty() ? "/" : link.getPath();
                if ("dockin".equals(link.getScheme()) && "open".equals(host)) p = p.isEmpty() ? "/" : p;
                String q = link.getQuery();
                path = q == null ? p : p + "?" + q;
                intent.setData(null);
            }
        }
        // A screen of DockIn's own, never another site ("//somewhere"): any app may send this.
        if (path == null || !path.startsWith("/") || path.startsWith("//") || path.startsWith("/\\") || path.length() > 600) return;
        // Taken, so reopening the app from recents does not jump there again.
        intent.removeExtra(MainActivity.EXTRA_OPEN);
        JSObject d = new JSObject();
        d.put("path", path);
        notifyListeners("open", d, true);
    }

    // ---- DockIn 3: which build this is, and the assistant's ears and voice ----

    /** "preview" for the DockIn 3 test APK, "stable" for everyone else's. */
    @PluginMethod
    public void channel(PluginCall call) {
        JSObject o = new JSObject();
        o.put("channel", BuildConfig.DOCKIN_CHANNEL);
        o.put("speech", Voice.canListen(getContext()));
        call.resolve(o);
    }

    /** While a snap is open the screen cannot be captured or shown in the recents list. */
    @PluginMethod
    public void secure(PluginCall call) {
        final boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        final android.app.Activity a = getActivity();
        if (a != null) a.runOnUiThread(() -> {
            if (on) a.getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE);
            else a.getWindow().clearFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE);
        });
        call.resolve();
    }

    /** A picture the student asked to keep, into Pictures/DockIn. Needs no permission from Android 10 on. */
    @PluginMethod
    public void saveImage(PluginCall call) {
        final String data = call.getString("data", "");
        final String type = "image/webp".equals(call.getString("type", "")) ? "image/webp" : "image/jpeg";
        if (Build.VERSION.SDK_INT < 29 || data == null || data.isEmpty()) {
            call.reject("not here");
            return;
        }
        new Thread(() -> {
            android.content.ContentResolver box = getContext().getContentResolver();
            Uri at = null;
            try {
                byte[] bytes = android.util.Base64.decode(data, android.util.Base64.DEFAULT);
                android.content.ContentValues v = new android.content.ContentValues();
                v.put("_display_name", "DockIn-" + System.currentTimeMillis() + (type.endsWith("webp") ? ".webp" : ".jpg"));
                v.put("mime_type", type);
                v.put("relative_path", "Pictures/DockIn");
                at = box.insert(android.provider.MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
                if (at == null) throw new IOException("no place for it");
                try (java.io.OutputStream out = box.openOutputStream(at)) {
                    if (out == null) throw new IOException("no way in");
                    out.write(bytes);
                }
                call.resolve();
            } catch (Exception e) {
                if (at != null) try { box.delete(at, null, null); } catch (Exception ignored) { /* an empty row at worst */ }
                call.reject("could not save");
            }
        }).start();
    }

    private Voice voice;

    private Voice voice() {
        if (voice == null) voice = new Voice(getContext(), (event, data) -> notifyListeners(event, data));
        return voice;
    }

    /** Listen once (results arrive as "speech" events). Asks for the microphone the first time. */
    @PluginMethod
    public void listen(PluginCall call) {
        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            requestPermissionForAlias("microphone", call, "microphoneAnswered");
            return;
        }
        startListening(call);
    }

    @PermissionCallback
    private void microphoneAnswered(PluginCall call) {
        if (getPermissionState("microphone") == PermissionState.GRANTED) startListening(call);
        else call.reject("Allow the microphone to talk to DockIn.", "MIC_DENIED");
    }

    private void startListening(PluginCall call) {
        final String lang = call.getString("lang", "en-IN");
        final java.util.ArrayList<String> hints = new java.util.ArrayList<>();
        JSArray words = call.getArray("hints");
        for (int i = 0; words != null && i < words.length() && i < 200; i++) hints.add(words.optString(i));
        getActivity().runOnUiThread(() -> {
            if (!Voice.canListen(getContext())) {
                call.reject("This phone has no speech recognition (Google app missing or off).", "NO_SPEECH");
                return;
            }
            try {
                voice().listen(lang, hints);
                call.resolve();
            } catch (RuntimeException e) {
                call.reject("Couldn't start listening.", "ERROR");
            }
        });
    }

    /** Done talking: keep what was heard. */
    @PluginMethod
    public void finishListening(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (voice != null) voice.finish();
            call.resolve();
        });
    }

    /** Cancel listening, throw it away. */
    @PluginMethod
    public void stopListening(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (voice != null) voice.stopListening();
            call.resolve();
        });
    }

    /** Read text aloud ("speak" events: start / done / error). */
    @PluginMethod
    public void speak(PluginCall call) {
        final String text = call.getString("text", "");
        final String lang = call.getString("lang", "en-IN");
        getActivity().runOnUiThread(() -> {
            voice().speak(text, lang);
            call.resolve();
        });
    }

    @PluginMethod
    public void stopSpeaking(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (voice != null) voice.stopSpeaking();
            call.resolve();
        });
    }

    /** Back from Settings: the web side re-reads the switches. */
    @Override
    protected void handleOnResume() {
        notifyListeners("resume", new JSObject());
    }
}
