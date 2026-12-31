package com.dockin.student;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.util.HashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Self-approval, the second MyCamu login the college gives a student to approve
 * their own gate pass.
 *
 * It is the same site as {@link Camu} ({@code student.bennetterp.camu.in}) but a
 * different account, signed in with a username and password (not Microsoft). So
 * its session is a separate cookie, kept apart from the student's: the student's
 * stays in {@link Vault} under Camu's key and is used for attendance and for
 * making passes; this one is used only to approve.
 *
 * Nothing here is guessed: the sign-in and the approve were both captured from
 * MyCamu's own page (28 Nov 2026) and are the same for every student. So the
 * student types that login once, in DockIn, and DockIn does the rest: signs in,
 * approves, and signs in again when MyCamu ends the session.
 *
 * The password lives encrypted in {@link Vault}, on this phone only. Opening
 * MyCamu's page ({@link CamuLoginActivity}) is left for the day MyCamu changes
 * its sign-in: what the page then sends is learned the way it first was.
 */
final class Approver {

    static final String PREFS = "dockin-approver";
    /** Display name of the approver login, so Profile can say who is connected. */
    static final String K_USER = "approver.user";
    static final String K_IDS = "approver.ids";
    static final String K_UA = "approver.ua";
    /** Every change-y request the approval page sent, kept as a setup helper. */
    static final String K_WRITES = "approver.writes";
    /** The approval login's own id (loggedInId), learned from one approve by hand. */
    static final String K_LOGIN = "approver.loginId";
    /**
     * The student's own MyCamu id (StuID) as the approval (parents) login sees it:
     * logindetails.Student[0].StuID in that login's sign-in answer. Approving needs
     * it as PerId; keeping it from the parents login means approval never depends
     * on the student's main MyCamu connection having it.
     */
    static final String K_STU = "approver.stuId";
    /** The username the student typed, kept to pre-fill the sign-in next time. */
    static final String K_TYPED = "approver.typedUser";
    /** The password the student typed, kept (encrypted) to pre-fill the sign-in. */
    static final String V_PASS = "approver.typedPass";
    /** The approver session cookie (Vault). */
    static final String V_COOKIE = "approver.cookie";
    /** MyCamu said no to the saved password. Not tried again until it is typed anew: guessing could lock the login. */
    static final String K_REFUSED = "approver.refused";
    /** The sign-in request the approver page sent, replayed to renew the session (Vault; holds the password). */
    static final String V_LOGIN = "approver.login";

    /** MyCamu's own "Approve" button sends this (captured 28 Nov 2026). */
    static final String APPROVE_API = "/api/gatepasses/change-gatepasses-status";

    private static final Pattern OBJECT_ID = Pattern.compile("[a-f0-9]{24}");
    private static final Pattern LOGGED_IN = Pattern.compile("\"loggedInId\"\\s*:\\s*\"([a-f0-9]{24})\"");
    /** The logged-in user's own id in a sign-in response — the approval login's id. */
    private static final Pattern USER_ID = Pattern.compile("\"(?:loggedInId|userId|UserId|usrId|UsrId|user_id|_id)\"\\s*:\\s*\"([a-f0-9]{24})\"");
    /** What the sign-in request looks like among the page's requests. */
    private static final Pattern LOGIN_URL = Pattern.compile("(?i)login|signin|sign-in|authenticate|/token|/auth\\b|validateuser|verifyuser|checkuser");
    /** logindetails._id in a login response — the authoritative loggedInId. */
    private static final Pattern LOGINDETAILS_ID = Pattern.compile("\"logindetails\"\\s*:\\s*\\{\\s*\"_id\"\\s*:\\s*\"([a-f0-9]{24})\"");
    /** A StuID anywhere in a sign-in answer (fallback when the JSON is cut short). */
    private static final Pattern STU_ID = Pattern.compile("\"StuID\"\\s*:\\s*\"([a-f0-9]{24})\"");

    static final class Expired extends Exception {}
    static final class NeedsTeaching extends Exception {}

    private Approver() {}

    static SharedPreferences prefs(Context c) {
        return c.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /** The student has connected a self-approval login (even if the session has since ended). */
    static boolean saved(Context c) {
        return prefs(c).getString(K_IDS, null) != null || Vault.get(c, V_COOKIE) != null;
    }

    /**
     * DockIn can approve on its own: it knows the approval login's id, or it can
     * sign that login in again by itself (saved username + password, or the
     * captured sign-in) and read the ids from it. So a connected student is never
     * asked to approve one pass by hand first.
     */
    static boolean taught(Context c) {
        return saved(c) && (!prefs(c).getString(K_LOGIN, "").isEmpty() || hasCreds(c) || canRenew(c));
    }

    static String user(Context c) {
        String name = prefs(c).getString(K_USER, "");
        return name.isEmpty() ? prefs(c).getString(K_TYPED, "") : name;
    }

    /** The student has typed a username and password to pre-fill the sign-in. */
    static boolean hasCreds(Context c) {
        return !prefs(c).getString(K_TYPED, "").isEmpty();
    }

    static String typedUser(Context c) {
        return prefs(c).getString(K_TYPED, "");
    }

    static String typedPass(Context c) {
        String p = Vault.get(c, V_PASS);
        return p == null ? "" : p;
    }

    /** Saves the username and password the student typed (password encrypted). */
    static void saveCreds(Context c, String user, String pass) {
        prefs(c).edit().putString(K_TYPED, user == null ? "" : user.trim()).apply();
        Vault.put(c, V_PASS, pass == null ? "" : pass);
        prefs(c).edit().remove(K_REFUSED).apply();
    }

    /** DockIn can sign in again on its own (so the session never just "ends"). */
    static boolean canRenew(Context c) {
        return Vault.get(c, V_LOGIN) != null;
    }

    static void forget(Context c) {
        Vault.remove(c, V_COOKIE, V_LOGIN, V_PASS);
        prefs(c).edit().remove(K_USER).remove(K_IDS).remove(K_UA).remove(K_LOGIN).remove(K_STU).remove(K_WRITES).remove(K_TYPED).remove(K_REFUSED).apply();
    }

    /** Saves the session the approver sign-in just set (cookie + the login's ids). */
    static void saveSession(Context c, String cookie, JSONObject ids, String ua) {
        Vault.put(c, V_COOKIE, cookie);
        SharedPreferences.Editor e = prefs(c).edit();
        if (ids != null) {
            e.putString(K_IDS, ids.toString());
            String name = ids.optString("name", "");
            if (!name.isEmpty()) e.putString(K_USER, name);
            // The approval login's own id, read straight from its signed-in state
            // (persist:root → loggedInId). This is the whole reason a student used
            // to have to approve one pass by hand: with it known from the sign-in,
            // approval works on its own from the very first pass — no "teach" step.
            String uid = ids.optString("loggedInId", "");
            if (OBJECT_ID.matcher(uid).matches()) e.putString(K_LOGIN, uid);
            String sid = ids.optString("StuID", "");
            if (OBJECT_ID.matcher(sid).matches()) e.putString(K_STU, sid);
        }
        if (ua != null) e.putString(K_UA, ua);
        e.apply();
    }

    static JSONObject ids(Context c) {
        try {
            String raw = prefs(c).getString(K_IDS, null);
            return raw == null ? null : new JSONObject(raw);
        } catch (JSONException e) {
            return null;
        }
    }

    /** The approval login's own id from a login response: output.data.logindetails._id. */
    private static String loginIdFromResponse(String answer) {
        if (answer == null || answer.isEmpty()) return "";
        try {
            JSONObject out = new JSONObject(answer).optJSONObject("output");
            JSONObject data = out == null ? null : out.optJSONObject("data");
            JSONObject ld = data == null ? null : data.optJSONObject("logindetails");
            String id = ld == null ? "" : ld.optString("_id", "");
            if (OBJECT_ID.matcher(id).matches()) return id;
        } catch (JSONException ignore) {
            // truncated or odd JSON — fall through to the targeted regex
        }
        Matcher mm = LOGINDETAILS_ID.matcher(answer);
        return mm.find() ? mm.group(1) : "";
    }

    /**
     * The student's StuID from the approval login's sign-in answer:
     * output.data.logindetails.Student[0].StuID, else progressionData[0].StuID
     * (the same two places the web client reads it from).
     */
    private static String stuIdFromResponse(String answer) {
        if (answer == null || answer.isEmpty()) return "";
        try {
            JSONObject out = new JSONObject(answer).optJSONObject("output");
            JSONObject data = out == null ? null : out.optJSONObject("data");
            if (data != null) {
                JSONObject ld = data.optJSONObject("logindetails");
                org.json.JSONArray st = ld == null ? null : ld.optJSONArray("Student");
                JSONObject s0 = st == null ? null : st.optJSONObject(0);
                String id = s0 == null ? "" : s0.optString("StuID", "");
                if (OBJECT_ID.matcher(id).matches()) return id;
                org.json.JSONArray pd = data.optJSONArray("progressionData");
                JSONObject p0 = pd == null ? null : pd.optJSONObject(0);
                id = p0 == null ? "" : p0.optString("StuID", "");
                if (OBJECT_ID.matcher(id).matches()) return id;
            }
        } catch (JSONException ignore) {
            // truncated or odd JSON — fall through to the regex
        }
        Matcher mm = STU_ID.matcher(answer);
        return mm.find() ? mm.group(1) : "";
    }

    /** Keeps both ids a sign-in answer carries (approval login id + student StuID). */
    private static void keepIds(Context c, String answer) {
        String id = loginIdFromResponse(answer);
        String stu = stuIdFromResponse(answer);
        SharedPreferences.Editor e = prefs(c).edit();
        if (!id.isEmpty()) e.putString(K_LOGIN, id);
        if (!stu.isEmpty()) e.putString(K_STU, stu);
        e.apply();
    }

    /**
     * Learns from one request MyCamu's approval page sent. The one approve the
     * student does by hand carries {@code loggedInId} — the approval login's own
     * id — which is all DockIn needs to approve on its own after that.
     */
    static void learn(Context c, String capturedJson) {
        JSONObject r;
        try {
            r = new JSONObject(capturedJson);
        } catch (JSONException e) {
            return;
        }
        String url = r.optString("url", "");
        String body = r.optString("body", "");
        if (url.isEmpty() || CamuLoginActivity.ANALYTICS.matcher(url).find()) return;

        // The approval login's own id. A real approve sends it as loggedInId and is
        // the ground truth — always keep that. So the student never has to approve
        // one by hand first, also read it from the sign-in response (the logged-in
        // user's id) at connect, as long as nothing truer is known yet.
        Matcher m = LOGGED_IN.matcher(body);
        if (m.find()) prefs(c).edit().putString(K_LOGIN, m.group(1)).apply();

        String method = r.optString("method", "").toUpperCase();
        String low = body.toLowerCase();
        boolean isLogin = "POST".equals(method)
                && (LOGIN_URL.matcher(url).find() || LOGIN_URL.matcher(low).find())
                && (low.contains("pass") || low.contains("pwd"))
                && (low.contains("user") || low.contains("email") || low.contains("login"));
        if (isLogin) {
            // The sign-in request — kept (encrypted) so DockIn renews the session itself.
            Vault.put(c, V_LOGIN, r.toString());
            // The approval login's own id is logindetails._id in the login response —
            // exactly what an Approve sends as loggedInId. Read it precisely (not the
            // first _id in the blob, which belongs to another record), so approval
            // works from the very first pass, with no "teach".
            String answer = r.optString("answer", "");
            String stu = stuIdFromResponse(answer);
            if (!stu.isEmpty()) prefs(c).edit().putString(K_STU, stu).apply();
            String trueId = loginIdFromResponse(answer);
            if (!trueId.isEmpty()) {
                prefs(c).edit().putString(K_LOGIN, trueId).apply();
            } else if (prefs(c).getString(K_LOGIN, "").isEmpty()) {
                Matcher um = USER_ID.matcher(answer);
                if (um.find()) prefs(c).edit().putString(K_LOGIN, um.group(1)).apply();
            }
        }

        // Keep the change-y pass requests raw too, as a setup helper / for tweaks.
        boolean changey = !"GET".equals(method) || url.toLowerCase().contains("status");
        if (changey && Pattern.compile("(?i)leave|gate|pass").matcher(url).find() && OBJECT_ID.matcher(url + " " + body).find()) {
            keepWrite(c, r.toString());
        }
    }

    /** Appends one request to the capped raw-writes list. */
    private static void keepWrite(Context c, String json) {
        SharedPreferences p = prefs(c);
        org.json.JSONArray had;
        try {
            had = new org.json.JSONArray(p.getString(K_WRITES, "[]"));
        } catch (JSONException e) {
            had = new org.json.JSONArray();
        }
        try {
            had.put(new JSONObject(json));
        } catch (JSONException e) {
            return;
        }
        org.json.JSONArray keep = new org.json.JSONArray();
        for (int i = Math.max(0, had.length() - 15); i < had.length(); i++) keep.put(had.opt(i));
        p.edit().putString(K_WRITES, keep.toString()).apply();
    }

    /** The raw change-y requests the approver page sent (for pinning down the real approve). */
    static String captured(Context c) {
        return prefs(c).getString(K_WRITES, "[]");
    }

    private static Map<String, String> headers(Context c) {
        Map<String, String> h = new HashMap<>();
        h.put("Cookie", Vault.get(c, V_COOKIE));
        h.put("Origin", Camu.BASE);
        h.put("Referer", Camu.BASE + "/v2/");
        String ua = prefs(c).getString(K_UA, null);
        if (ua != null) h.put("User-Agent", ua);
        return h;
    }

    /**
     * Approves one pass the way MyCamu's own "Approve" button does (captured
     * 28 Nov 2026):
     *
     *   POST /api/gatepasses/change-gatepasses-status
     *   {"id":<pass>,"roll":"parent","action":"Approve","PerId":<student>,"loggedInId":<approver>}
     *   → {"output":{"data":{"code":"STATUS_UPDTD_SUCC"}}}
     *
     * PerId is the student whose pass it is — this phone's own MyCamu id, so the
     * student stays signed in for it, or the StuID the approval login reports.
     * loggedInId is the approval login's own id, read from its sign-in answer.
     * A missing id is fetched by signing that login in again on its own. Throws
     * {@link Expired} when the approval session has ended and can't be renewed,
     * {@link NeedsTeaching} only when nothing is saved to sign in from.
     */
    static String approve(Context c, String passId) throws IOException, Expired, NeedsTeaching {
        if (passId == null || !OBJECT_ID.matcher(passId).matches())
            throw new IllegalArgumentException("That pass can't be approved from here.");
        String loggedInId = prefs(c).getString(K_LOGIN, "");
        String perId = studentId(c);
        if (loggedInId.isEmpty() || perId.isEmpty()) {
            // An id is missing (the sign-in capture missed it, or the main MyCamu
            // connection has no StuID): sign the approval login in again on its own
            // — saved username + password first, then the captured sign-in — which
            // brings back both ids. So a connected student never hits a "teach" step.
            if (!reloginFromCreds(c)) {
                String raw = Vault.get(c, V_LOGIN);
                if (raw != null) reloginFromCaptured(c, raw);
            }
            loggedInId = prefs(c).getString(K_LOGIN, "");
            perId = studentId(c);
        }
        if (loggedInId.isEmpty() || perId.isEmpty()) throw new NeedsTeaching();
        if (Vault.get(c, V_COOKIE) == null) relogin(c); // session gone — sign in again, quietly
        String body;
        try {
            body = new JSONObject()
                    .put("id", passId)
                    .put("roll", "parent")
                    .put("action", "Approve")
                    .put("PerId", perId)
                    .put("loggedInId", loggedInId)
                    .toString();
        } catch (JSONException e) {
            throw new IOException("Couldn't build the approval.");
        }
        Net.Res res = Net.postJson(Camu.BASE + APPROVE_API, body, headers(c));
        // Session ended mid-use: sign in again on our own and try once more, so the
        // student never sees an "expired" — the session renews itself.
        if (ended(res)) {
            relogin(c);
            res = Net.postJson(Camu.BASE + APPROVE_API, body, headers(c));
        }
        if (ended(res)) throw new Expired();
        if (!res.ok()) throw new IOException("MyCamu answered " + res.code);
        return codeOf(res.body);
    }

    /** The session is over: MyCamu says so, or sends its login page instead of an answer. */
    private static boolean ended(Net.Res res) {
        return res.code == 401 || res.code == 403 || res.redirect() || res.body.trim().startsWith("<");
    }

    /**
     * The student whose pass it is (PerId): this phone's main MyCamu StuID, else the
     * StuID the approval (parents) login itself reported.
     */
    private static String studentId(Context c) {
        JSONObject stu = Camu.ids(c);
        String id = stu == null ? "" : stu.optString("StuID", "");
        if (OBJECT_ID.matcher(id).matches()) return id;
        id = prefs(c).getString(K_STU, "");
        return OBJECT_ID.matcher(id).matches() ? id : "";
    }

    /**
     * Signs the approver in again from the captured sign-in request, so the
     * session renews itself without the student doing anything. Throws
     * {@link Expired} only when there's nothing to renew from or it's refused.
     */
    private static void relogin(Context c) throws IOException, Expired {
        // The saved username and password, the way MyCamu's own page sends them.
        if (reloginFromCreds(c)) return;
        // From before DockIn signed in by itself: the sign-in it saw on MyCamu's page.
        String raw = Vault.get(c, V_LOGIN);
        if (raw != null && reloginFromCaptured(c, raw)) return;
        throw new Expired();
    }

    /** Re-signs-in by replaying the captured sign-in request. True on success. */
    private static boolean reloginFromCaptured(Context c, String raw) {
        try {
            JSONObject req = new JSONObject(raw);
            String url = req.optString("url", "");
            if (!url.startsWith("http")) url = Camu.BASE + (url.startsWith("/") ? url : "/" + url);
            String body = req.optString("body", "");
            Map<String, String> h = headers(c);
            h.remove("Cookie"); // a sign-in starts a fresh session
            Net.Res res = body.trim().startsWith("{") || body.trim().startsWith("[")
                    ? Net.postJson(url, body, h)
                    : Net.postForm(url, formOf(body), h);
            String cookie = cookieFrom(res);
            if (cookie == null || cookie.isEmpty() || !res.ok()) return false;
            Vault.put(c, V_COOKIE, cookie);
            keepIds(c, res.body);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    /** MyCamu answered, and it is not this username and password. */
    static final class Wrong extends Exception {}

    /**
     * Signs the approval login in with MyCamu's own /login/validate (dtype M,
     * base64 email + pwd), and remembers it once MyCamu has taken it. The request
     * is the same for every student and every college account, so nobody picks an
     * institution, opens MyCamu's page or approves a pass by hand first.
     */
    static JSONObject signIn(Context c, String user, String pass) throws IOException, Wrong {
        String name = user == null ? "" : user.trim();
        if (name.isEmpty() || pass == null || pass.isEmpty()) throw new Wrong();
        Net.Res res = validate(c, name, pass);
        if (res.code == 401 || res.code == 403) throw new Wrong();
        if (!res.ok()) throw new IOException("MyCamu answered " + res.code);
        String cookie = cookieFrom(res);
        // A wrong password is a 200 too, with no one signed in inside it.
        if (loginIdFromResponse(res.body).isEmpty()) {
            if (res.body.trim().startsWith("{")) throw new Wrong();
            throw new IOException("MyCamu sent something unexpected");
        }
        if (cookie == null || !cookie.contains("connect.sid")) throw new IOException("MyCamu started no session");
        // Nothing of the login that was here before.
        Vault.remove(c, V_LOGIN);
        prefs(c).edit().remove(K_USER).remove(K_IDS).remove(K_STU).apply();
        Vault.put(c, V_COOKIE, cookie);
        keepIds(c, res.body);
        saveCreds(c, name, pass);
        return idsIn(res.body);
    }

    /**
     * Signs in with the saved login and says who the student is and which semester it is
     * now. Null when nothing is saved or MyCamu refused it. Throws when it cannot be reached.
     */
    static synchronized JSONObject signInAgain(Context c) throws IOException {
        if (typedUser(c).isEmpty() || typedPass(c).isEmpty() || prefs(c).getBoolean(K_REFUSED, false)) return null;
        try {
            return signIn(c, typedUser(c), typedPass(c));
        } catch (Wrong e) {
            prefs(c).edit().putBoolean(K_REFUSED, true).apply();
            return null;
        }
    }

    private static final Pattern ENROLLMENT = Pattern.compile("([A-Za-z]{1,2}\\d{2}[A-Za-z]{2,6}\\d{2,6})(?:@[A-Za-z0-9.-]+)?");
    private static final String[] ENROLLMENT_FIELDS = {"EnrollmentNo", "EnrNo", "EnrlNo", "RollNo", "RegNo", "AdmNo", "StudentId",
            "Email", "EmailID", "EmailId", "email", "UserName", "LoginID", "LoginId"};

    /**
     * The student in a sign-in's answer, in the words {@link Camu} keeps them in. The same
     * reading as the server's (src/server/camu/client.ts login). Null when it is not one.
     */
    static JSONObject idsIn(String answer) {
        try {
            JSONObject out = new JSONObject(answer).optJSONObject("output");
            JSONObject data = out == null ? null : out.optJSONObject("data");
            JSONObject ld = data == null ? null : data.optJSONObject("logindetails");
            if (ld == null) return null;
            org.json.JSONArray list = ld.optJSONArray("Student");
            JSONObject st = list == null ? null : list.optJSONObject(0);
            org.json.JSONArray terms = data.optJSONArray("progressionData");
            // Between two semesters there can be no progression; who the student is still stands.
            JSONObject p = terms == null ? null : terms.optJSONObject(0);
            if (st == null) st = new JSONObject();
            if (p == null) p = new JSONObject();
            JSONObject id = new JSONObject();
            id.put("StuID", st.optString("StuID", p.optString("StuID", "")));
            id.put("InId", p.optString("InId", ld.optString("InId", "")));
            id.put("CmProgID", p.optString("CmProgID", p.optString("_id", "")));
            for (String k : new String[] {"PrID", "CrID", "DeptID", "SemID", "AcYr"}) id.put(k, p.optString(k, ""));
            id.put("isFE", p.optBoolean("isFE", false));
            id.put("sem", p.optString("SemName", ""));
            id.put("name", (p.optString("FNa", st.optString("FNa", "")) + " " + p.optString("LNa", st.optString("LNa", ""))).trim());
            id.put("loggedInId", ld.optString("_id", ""));
            String en = "";
            for (String k : ENROLLMENT_FIELDS)
                for (JSONObject who : new JSONObject[] {st, p, ld}) {
                    Matcher m = ENROLLMENT.matcher(who.optString(k, "").trim());
                    if (en.isEmpty() && m.matches()) en = m.group(1).toUpperCase();
                }
            if (en.isEmpty()) {
                // The only value anywhere in it that is one.
                java.util.Set<String> seen = new java.util.HashSet<>();
                Matcher m = Pattern.compile("\"" + ENROLLMENT.pattern() + "\"").matcher(answer);
                while (m.find()) seen.add(m.group(1).toUpperCase());
                if (seen.size() == 1) en = seen.iterator().next();
            }
            id.put("enr", en);
            return id;
        } catch (JSONException e) {
            return null;
        }
    }

    private static Net.Res validate(Context c, String user, String pass) throws IOException {
        String body;
        try {
            body = new JSONObject().put("dtype", "M").put("Email", b64(user)).put("pwd", b64(pass)).put("isEncr", true).toString();
        } catch (JSONException e) {
            throw new IOException("Couldn't build the sign-in.");
        }
        Map<String, String> h = new HashMap<>();
        h.put("Content-Type", "application/json");
        h.put("Accept", "application/json, text/plain, */*");
        h.put("appVersion", "v2");
        h.put("clientTzOfst", "330");
        h.put("Origin", Camu.BASE);
        h.put("Referer", Camu.BASE + "/v2/");
        h.put("Cookie", "X-App-Type=student");
        String ua = prefs(c).getString(K_UA, null);
        if (ua != null) h.put("User-Agent", ua);
        return Net.postJson(Camu.BASE + "/login/validate", body, h);
    }

    private static String b64(String s) {
        return android.util.Base64.encodeToString(s.getBytes(java.nio.charset.StandardCharsets.UTF_8), android.util.Base64.NO_WRAP);
    }

    /** Signs in again with the saved username and password. False when there are none, or MyCamu won't have them. */
    private static boolean reloginFromCreds(Context c) throws IOException {
        return signInAgain(c) != null;
    }

    /** The one Cookie header built from a response's Set-Cookie values. */
    private static String cookieFrom(Net.Res res) {
        java.util.List<String> set = res.all("Set-Cookie");
        StringBuilder b = new StringBuilder();
        for (String s : set) {
            if (s == null) continue;
            int semi = s.indexOf(';');
            String pair = (semi >= 0 ? s.substring(0, semi) : s).trim();
            if (pair.isEmpty() || pair.indexOf('=') <= 0) continue;
            if (b.length() > 0) b.append("; ");
            b.append(pair);
        }
        return b.length() == 0 ? null : b.toString();
    }

    private static Map<String, String> formOf(String body) {
        Map<String, String> m = new HashMap<>();
        for (String part : body.split("&")) {
            int eq = part.indexOf('=');
            if (eq <= 0) continue;
            try {
                m.put(java.net.URLDecoder.decode(part.substring(0, eq), "UTF-8"),
                        java.net.URLDecoder.decode(part.substring(eq + 1), "UTF-8"));
            } catch (Exception e) {
                // skip a part that won't decode
            }
        }
        return m;
    }

    /** MyCamu's answer code ("STATUS_UPDTD_SUCC" on success), else "approved". */
    private static String codeOf(String responseBody) {
        if (responseBody == null || responseBody.isEmpty()) return "approved";
        try {
            JSONObject out = new JSONObject(responseBody).optJSONObject("output");
            JSONObject data = out == null ? null : out.optJSONObject("data");
            String code = data == null ? "" : data.optString("code", "");
            return code.isEmpty() ? "approved" : code;
        } catch (JSONException e) {
            return "approved";
        }
    }
}
