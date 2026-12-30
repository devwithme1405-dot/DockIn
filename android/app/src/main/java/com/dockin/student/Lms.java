package com.dockin.student;

import android.content.Context;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.net.URL;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Bennett's LMS (Moodle, lms.bennett.edu.in), read-only: what still has to be
 * handed in, and by when.
 *
 * Moodle has two doors. The app door (a token from /login/token.php) is tried
 * first because it is the cleanest; Bennett keeps it shut, which is why the
 * Moodle app does not work there. So DockIn signs in through the website door
 * instead — the same form a browser fills — and asks the same question the
 * dashboard's Timeline asks, through Moodle's own page API.
 *
 * The username and password are kept encrypted in {@link Vault} so an expired
 * website session can be renewed in the background. They go to the LMS and
 * nowhere else. A wrong password is never retried on its own: Moodle locks
 * accounts after repeated failures, so the saved password is dropped and he is
 * asked to connect again.
 */
final class Lms {

    static final String BASE = "https://lms.bennett.edu.in";
    static final String V_TOKEN = "lms.token";
    static final String V_COOKIE = "lms.cookie";
    static final String V_USER = "lms.user";
    static final String V_PASS = "lms.pass";
    static final String K_NAME = "lms.name";
    /** The app door was shut last time: go straight to the website, it saves a wait. */
    private static final String K_WEB = "lms.webOnly";

    private static final String TODO = "core_calendar_get_action_events_by_timesort";
    private static final Pattern LOGIN_TOKEN = Pattern.compile("name=\"logintoken\"\\s+value=\"([^\"]+)\"");
    private static final Pattern SESSKEY = Pattern.compile("\"sesskey\"\\s*:\\s*\"([A-Za-z0-9]+)\"");
    private static final Pattern SESSKEY_LINK = Pattern.compile("sesskey=([A-Za-z0-9]+)");
    private static final Pattern USER_NAME = Pattern.compile("class=\"usertext[^\"]*\"[^>]*>([^<]{2,80})<");
    private static final Pattern ERROR_BOX = Pattern.compile(
            "(?is)class=\"[^\"]*(?:loginerrors|alert-danger)[^\"]*\"[^>]*>(.{0,400}?)</");

    /** The LMS refused, in words a person can act on. */
    static final class Refused extends Exception {
        /** True when only the app door is shut, so the website door is worth trying. */
        final boolean appDoorShut;

        Refused(String message) {
            this(message, false);
        }

        Refused(String message, boolean appDoorShut) {
            super(message);
            this.appDoorShut = appDoorShut;
        }
    }

    /** The website session ended; signing in again fixes it. */
    private static final class Expired extends Exception {
        Expired() {
            super("LMS session ended");
        }
    }

    private Lms() {}

    /** Connected means he gave a username once; an error says whether it still works. */
    static boolean connected(Context c) {
        return Vault.get(c, V_USER) != null;
    }

    static void forget(Context c) {
        Vault.remove(c, V_TOKEN, V_COOKIE, V_USER, V_PASS);
        Camu.prefs(c).edit().remove(K_NAME).apply();
    }

    /**
     * Signs in, proves the to-do list can be read, and keeps what it needs.
     * Returns that list, so nobody has to ask for it a second time.
     */
    static JSONArray connect(Context c, String user, String pass) throws IOException, Refused, JSONException {
        user = user.trim();
        String name;
        JSONArray events;
        // The sign-in page is fetched while the app door is being tried: when that is shut, it is already here.
        final Jar jar = new Jar();
        java.util.concurrent.FutureTask<Net.Res> page = new java.util.concurrent.FutureTask<>(() -> follow(BASE + "/login/index.php", jar, false));
        new Thread(page, "dockin-lms-page").start();
        try {
            if (Camu.prefs(c).getBoolean(K_WEB, false)) throw new Refused("App sign-in is off", true);
            String token = appToken(user, pass);
            JSONObject me = call(token, "core_webservice_get_site_info", new LinkedHashMap<String, String>());
            name = me.optString("fullname", me.optString("firstname", ""));
            events = call(token, TODO, todoArgs()).optJSONArray("events");
            Vault.put(c, V_TOKEN, token);
            Vault.remove(c, V_COOKIE);
        } catch (Refused e) {
            if (!e.appDoorShut) throw e;
            Camu.prefs(c).edit().putBoolean(K_WEB, true).apply();
            Net.Res ready = null;
            try {
                ready = page.get(25, java.util.concurrent.TimeUnit.SECONDS);
            } catch (Exception late) {
                // Asked for again below, with its own error if there is one.
            }
            Session s = webLogin(user, pass, ready == null ? null : jar, ready);
            try {
                events = webTodo(s.cookie, s.home);
            } catch (Expired x) {
                throw new Refused("The LMS let you in but would not show your assignments. Try again in a minute.");
            }
            name = s.name;
            Vault.put(c, V_COOKIE, s.cookie);
            Vault.remove(c, V_TOKEN);
        }
        Vault.put(c, V_USER, user);
        Vault.put(c, V_PASS, pass);
        Camu.prefs(c).edit().putString(K_NAME, name == null ? "" : name).apply();
        return simplify(events);
    }

    /**
     * Assignments, quizzes and anything else with a deadline that still needs
     * doing, from two weeks back (so a late one is not lost) onwards. Moodle
     * drops an item from this list once it is submitted.
     */
    static JSONArray todo(Context c) throws IOException, Refused, JSONException {
        String user = Vault.get(c, V_USER);
        if (user == null) throw new Refused("Not connected");
        String token = Vault.get(c, V_TOKEN);
        JSONArray events;
        if (token != null) {
            try {
                events = call(token, TODO, todoArgs()).optJSONArray("events");
            } catch (Refused e) {
                token = appToken(user, savedPassword(c));
                Vault.put(c, V_TOKEN, token);
                events = call(token, TODO, todoArgs()).optJSONArray("events");
            }
        } else {
            String cookie = Vault.get(c, V_COOKIE);
            try {
                if (cookie == null) throw new Expired();
                events = webTodo(cookie);
            } catch (Expired e) {
                Session s;
                try {
                    s = webLogin(user, savedPassword(c));
                } catch (Refused r) {
                    // Never try a refused password twice: Moodle locks accounts for that.
                    Vault.remove(c, V_PASS, V_COOKIE);
                    throw new Refused("The LMS no longer accepts your saved password. Connect the LMS again.");
                }
                Vault.put(c, V_COOKIE, s.cookie);
                try {
                    events = webTodo(s.cookie);
                } catch (Expired x) {
                    throw new IOException("The LMS signed in but did not answer");
                }
            }
        }
        return simplify(events);
    }

    /**
     * Puts a file into this student's OWN submission for an assignment and hands
     * it in, with their own saved login. Moodle's app web services: find the
     * assignment for sure, upload the file to a draft area, attach that draft to
     * the submission, then submit for grading (ignored when the assignment has
     * no separate submit step), and finally ask the LMS what it now holds.
     *
     * Only the app door (a token) can do this; on the website door it answers
     * {@link WebOnly} and the app opens the assignment page instead.
     */
    static String submitAssignment(Context c, long assignId, long cmid, String title, String fileName, String mime, byte[] data)
            throws IOException, Refused, JSONException, WebOnly {
        String user = Vault.get(c, V_USER);
        if (user == null) throw new Refused("Connect the LMS first.");
        String token = Vault.get(c, V_TOKEN);
        if (token == null) throw new WebOnly();
        try {
            return handIn(token, assignId, cmid, title, fileName, mime, data);
        } catch (Refused e) {
            // The token ran out: get a fresh one with the saved login, once.
            token = appToken(user, savedPassword(c));
            Vault.put(c, V_TOKEN, token);
            return handIn(token, assignId, cmid, title, fileName, mime, data);
        }
    }

    private static String handIn(final String token, long assignId, long cmid, String title, String fileName, String mime, byte[] data)
            throws IOException, Refused, JSONException {
        Ws ws = new Ws() {
            @Override
            public JSONObject call(String fn, Map<String, String> args) throws IOException, Refused, JSONException {
                return Lms.call(token, fn, args);
            }
        };
        long id = resolveAssign(ws, assignId, cmid, title);
        // Ask before uploading: a file the LMS will refuse is told now, in words.
        String why = cannotTake(ws, id, fileName, data.length);
        if (why != null) throw new IOException(why);
        try {
            return submitWithToken(token, id, fileName, mime, data);
        } catch (java.net.SocketTimeoutException | java.net.UnknownHostException | java.net.ConnectException
                 | javax.net.ssl.SSLException e) {
            // A network wobble half-way. Handing in again is safe: Moodle keeps one
            // submission per student and the new file replaces the draft.
            return submitWithToken(token, id, fileName, mime, data);
        }
    }

    /**
     * Why the LMS would refuse this file for this assignment — closed, already
     * handed in and locked, wrong file type, too big — or null when it should
     * take it (or the LMS won't say). Read from Moodle's own settings for the
     * assignment and this student's submission, before anything is uploaded.
     */
    static String cannotTake(Ws ws, long id, String fileName, long size) throws Refused, JSONException {
        JSONObject a = null;
        try {
            JSONArray courses = ws.call("mod_assign_get_assignments", new LinkedHashMap<String, String>()).optJSONArray("courses");
            for (int i = 0; a == null && courses != null && i < courses.length(); i++) {
                JSONObject c = courses.optJSONObject(i);
                JSONArray list = c == null ? null : c.optJSONArray("assignments");
                for (int k = 0; list != null && k < list.length(); k++) {
                    JSONObject x = list.optJSONObject(k);
                    if (x != null && x.optLong("id", 0) == id) {
                        a = x;
                        break;
                    }
                }
            }
        } catch (IOException ignored) {
            // Settings not readable here: the status below still helps.
        }
        long now = System.currentTimeMillis() / 1000;
        if (a != null) {
            long opens = a.optLong("allowsubmissionsfromdate", 0);
            long cutoff = a.optLong("cutoffdate", 0);
            if (opens > now) return "This assignment isn't open for submissions on the LMS yet.";
            if (cutoff > 0 && cutoff < now) return "The LMS has closed this assignment (the last date to submit has passed). Ask your teacher, or Save file.";

            boolean filesOn = true;
            String types = "";
            long maxBytes = 0;
            JSONArray configs = a.optJSONArray("configs");
            boolean sawFile = false;
            for (int i = 0; configs != null && i < configs.length(); i++) {
                JSONObject cf = configs.optJSONObject(i);
                if (cf == null || !"file".equals(cf.optString("plugin", "")) || !"assignsubmission".equals(cf.optString("subtype", ""))) continue;
                sawFile = true;
                String name = cf.optString("name", "");
                String value = cf.optString("value", "");
                if ("enabled".equals(name)) filesOn = "1".equals(value);
                else if ("filetypeslist".equals(name)) types = value;
                else if ("maxsubmissionsizebytes".equals(name)) maxBytes = parseLong(value);
            }
            if (sawFile && !filesOn) return "This assignment doesn't take a file on the LMS (only typed text). Open the LMS to answer it there.";
            String bad = wrongType(types, fileName);
            if (bad != null) return bad;
            if (maxBytes > 0 && size > maxBytes) {
                return "The LMS takes files up to " + (maxBytes >= 1048576 ? (maxBytes / 1048576) + " MB" : (maxBytes / 1024) + " KB")
                        + " here, and this one is bigger. Save as PDF or make it smaller.";
            }
        }
        try {
            Map<String, String> q = new LinkedHashMap<>();
            q.put("assignid", String.valueOf(id));
            JSONObject st = ws.call("mod_assign_get_submission_status", q);
            JSONObject last = st.optJSONObject("lastattempt");
            if (last != null) {
                JSONObject sub = last.optJSONObject("submission");
                if ((sub == null || sub.optString("status", "").isEmpty())) sub = last.optJSONObject("teamsubmission");
                String status = sub == null ? "" : sub.optString("status", "");
                if (last.optBoolean("locked", false)) return "Your teacher has locked submissions for this assignment on the LMS.";
                if (last.has("canedit") && !last.optBoolean("canedit", true)) {
                    if ("submitted".equals(status)) {
                        return "You've already submitted this on the LMS, and it doesn't allow changing it. Open the LMS to check.";
                    }
                    if ("graded".equals(last.optString("gradingstatus", ""))) return "This assignment is already graded, so the LMS won't take a new file.";
                    return "The LMS isn't taking submissions for this assignment right now (closed or past the due date). Open the LMS to check.";
                }
            }
        } catch (IOException ignored) {
            // Can't ask: try, and show what the LMS answers.
        }
        return null;
    }

    /** "The LMS only takes .pdf here" when the list is plain extensions and this file isn't one. */
    static String wrongType(String types, String fileName) {
        if (types == null || types.trim().isEmpty() || fileName == null) return null;
        String name = fileName.toLowerCase(java.util.Locale.ROOT);
        java.util.List<String> exts = new java.util.ArrayList<>();
        for (String t : types.split("[,;\\s]+")) {
            t = t.trim().toLowerCase(java.util.Locale.ROOT);
            if (t.isEmpty()) continue;
            if (t.equals("*")) return null;
            // A group name ("document", "web_file") or a MIME type: can't judge it here, let the LMS decide.
            if (!t.startsWith(".")) return null;
            exts.add(t);
            if (name.endsWith(t)) return null;
        }
        if (exts.isEmpty()) return null;
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < exts.size(); i++) b.append(i == 0 ? "" : i == exts.size() - 1 ? " or " : ", ").append(exts.get(i));
        boolean pdf = exts.contains(".pdf");
        return "The LMS only takes " + b + " files for this assignment." + (pdf ? " Choose PDF in DockIn and submit again." : "");
    }

    private static long parseLong(String v) {
        try {
            return Long.parseLong(v.trim());
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    /**
     * Moodle's save warnings say "Could not save submission." in `message` and
     * keep the real reason (its own notice) in `item`. Show the reason.
     */
    static String saveRefusal(JSONArray warnings) {
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < warnings.length(); i++) {
            JSONObject w = warnings.optJSONObject(i);
            if (w == null) continue;
            String item = w.optString("item", "").trim();
            String msg = w.optString("message", "").trim();
            String why = item.isEmpty() || "assignment".equalsIgnoreCase(item) || "assign".equalsIgnoreCase(item) ? "" : item;
            // Some versions put the reason in the message instead.
            if (why.isEmpty() && !msg.isEmpty() && !msg.toLowerCase(java.util.Locale.ROOT).startsWith("could not save submission")) why = msg;
            if (why.isEmpty()) continue;
            if (b.indexOf(why) >= 0) continue;
            if (b.length() > 0) b.append(' ');
            b.append(why.endsWith(".") ? why : why + ".");
        }
        String reason = b.toString().replaceAll("<[^>]+>", " ").replaceAll("\\s+", " ").trim();
        if (reason.isEmpty()) {
            JSONObject w = warnings.optJSONObject(0);
            String code = w == null ? "" : w.optString("warningcode", "");
            return "The LMS didn't save it" + (code.isEmpty() ? "" : " (" + code + ")")
                    + ". It may be closed or already submitted — open the LMS to check, or Save file.";
        }
        return "The LMS didn't save it: " + reason;
    }

    /** One Moodle web-service call. Kept apart so the assignment finder can be tested without a network. */
    interface Ws {
        JSONObject call(String fn, Map<String, String> args) throws IOException, Refused, JSONException;
    }

    /** No assignment on the LMS matches: every candidate was checked and refused. */
    static final class NoSuchAssignment extends IOException {
        NoSuchAssignment() {
            super("DockIn could not find this assignment on your LMS. It may have been removed or closed. "
                    + "Open the LMS to hand it in, or Save file.");
        }
    }

    /**
     * The assignment's own id, the one Moodle's submit calls want. The id the
     * to-do list gave is usually it, but a task can carry a page (course-module)
     * id instead, or an old id, and Moodle then answers "Can't find data record
     * in database table assign". So every likely id is collected — from the
     * page link, the student's own assignment list, the title, the to-do list —
     * and each is checked against the LMS before anything is uploaded. The
     * first one the LMS confirms wins.
     */
    static long resolveAssign(Ws ws, long given, long cmid, String title) throws IOException, Refused, JSONException {
        java.util.LinkedHashSet<Long> ids = new java.util.LinkedHashSet<>();
        String want = norm(title);

        // 1. The page link names the course module; Moodle says which assignment it is.
        if (cmid > 0) addCm(ws, cmid, ids);

        // 2. The student's own assignments: match on page id, the given id, then the title.
        long byCmid = 0, byGiven = 0, byGivenAsPage = 0, byName = 0;
        int nameHits = 0;
        try {
            JSONArray courses = ws.call("mod_assign_get_assignments", new LinkedHashMap<String, String>()).optJSONArray("courses");
            for (int i = 0; courses != null && i < courses.length(); i++) {
                JSONObject course = courses.optJSONObject(i);
                JSONArray list = course == null ? null : course.optJSONArray("assignments");
                for (int k = 0; list != null && k < list.length(); k++) {
                    JSONObject a = list.optJSONObject(k);
                    if (a == null) continue;
                    long id = a.optLong("id", 0);
                    long cm = a.optLong("cmid", 0);
                    if (id <= 0) continue;
                    if (cmid > 0 && cm == cmid) byCmid = id;
                    if (id == given) byGiven = id;
                    if (given > 0 && cm == given) byGivenAsPage = id;
                    if (!want.isEmpty() && want.equals(norm(a.optString("name", "")))) {
                        byName = id;
                        nameHits++;
                    }
                }
            }
        } catch (IOException ignored) {
            // This LMS won't list them: the other ways still work.
        }
        if (byCmid > 0) ids.add(byCmid);
        if (byGiven > 0) ids.add(byGiven);
        if (byGivenAsPage > 0) ids.add(byGivenAsPage);
        // A title is only trusted when exactly one assignment has it.
        if (nameHits == 1) ids.add(byName);

        // 3. The to-do list, asked again: the same item's page link, by id or title.
        if (ids.isEmpty()) {
            try {
                Map<String, String> q = new LinkedHashMap<>();
                q.put("timesortfrom", String.valueOf(System.currentTimeMillis() / 1000 - 60L * 24 * 3600));
                q.put("limitnum", "50");
                JSONArray events = ws.call(TODO, q).optJSONArray("events");
                JSONObject byId = null, named = null;
                int namedHits = 0;
                for (int i = 0; events != null && i < events.length(); i++) {
                    JSONObject e = events.optJSONObject(i);
                    if (e == null || !"assign".equals(e.optString("modulename", ""))) continue;
                    if (given > 0 && e.optLong("instance", 0) == given) byId = e;
                    if (!want.isEmpty() && want.equals(norm(e.optString("activityname", e.optString("name", ""))))) {
                        named = e;
                        namedHits++;
                    }
                }
                // Again, a title counts only when it is unique.
                JSONObject e = byId != null ? byId : namedHits == 1 ? named : null;
                if (e != null) {
                    long cm = cmidOf(e.optString("url", ""));
                    if (cm > 0 && cm != cmid) addCm(ws, cm, ids);
                    if (e.optLong("instance", 0) > 0) ids.add(e.optLong("instance", 0));
                }
            } catch (IOException ignored) {
                // Fall through to the given id.
            }
        }

        // 4. Last: the given id as it is, and the given id read as a page id.
        if (given > 0) {
            ids.add(given);
            if (given != cmid) addCm(ws, given, ids);
        }

        // Check each with the LMS before uploading anything.
        long unsure = 0;
        for (long id : ids) {
            Boolean ok = assignExists(ws, id);
            if (Boolean.TRUE.equals(ok)) return id;
            if (ok == null && unsure == 0) unsure = id;
        }
        if (unsure > 0) return unsure;
        throw new NoSuchAssignment();
    }

    /** The assignment a course-module (page) id belongs to, if it is one. */
    private static void addCm(Ws ws, long cm, java.util.Set<Long> ids) throws Refused, JSONException {
        try {
            Map<String, String> q = new LinkedHashMap<>();
            q.put("cmid", String.valueOf(cm));
            JSONObject got = ws.call("core_course_get_course_module", q).optJSONObject("cm");
            if (got != null && "assign".equals(got.optString("modname", "")) && got.optLong("instance", 0) > 0) {
                ids.add(got.optLong("instance", 0));
            }
        } catch (IOException ignored) {
            // Not a page id, or not allowed here.
        }
    }

    /** TRUE when the LMS knows this assignment and lets him see it, FALSE when it doesn't, null when it won't say. */
    private static Boolean assignExists(Ws ws, long id) throws Refused, JSONException {
        try {
            Map<String, String> q = new LinkedHashMap<>();
            q.put("assignid", String.valueOf(id));
            ws.call("mod_assign_get_submission_status", q);
            return Boolean.TRUE;
        } catch (IOException e) {
            String m = e.getMessage() == null ? "" : e.getMessage().toLowerCase(java.util.Locale.ROOT);
            if (m.contains("data record") || m.contains("invalidrecord") || m.contains("course_modules")
                    || m.contains("not enrolled") || m.contains("requireloginerror") || m.contains("nopermission")) {
                return Boolean.FALSE;
            }
            return null;
        }
    }

    /** ".../mod/assign/view.php?id=1234" → 1234; 0 when the link is something else. */
    static long cmidOf(String url) {
        if (url == null) return 0;
        Matcher m = CMID.matcher(url);
        if (!m.find()) return 0;
        try {
            return Long.parseLong(m.group(1));
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    private static final Pattern CMID = Pattern.compile("/mod/assign/view\\.php\\?(?:[^#]*&)?id=(\\d+)");

    private static String norm(String s) {
        return s == null ? "" : s.trim().replaceAll("\\s+", " ").toLowerCase(java.util.Locale.ROOT);
    }

    /** The LMS only lets this login in through the website, where DockIn cannot upload. */
    static final class WebOnly extends Exception {
        WebOnly() {
            super("WEB_ONLY");
        }
    }

    /** @return what the LMS now says about the submission: "submitted", "draft", or "unknown". */
    private static String submitWithToken(String token, long assignId, String fileName, String mime, byte[] data)
            throws IOException, Refused, JSONException {
        Map<String, String> f = new LinkedHashMap<>();
        f.put("token", token);
        f.put("filearea", "draft");
        f.put("itemid", "0");
        Net.Res up = Net.postMultipart(BASE + "/webservice/upload.php", f, "file_1", fileName, mime, data);
        if (!up.ok()) throw new IOException("The LMS answered " + up.code + " to the upload");
        String body = up.body.trim();
        if (!body.startsWith("[")) {
            JSONObject err = new JSONObject(body);
            String code = err.optString("errorcode", "");
            if ("invalidtoken".equals(code)) throw new Refused("Sign in to the LMS again.");
            throw new IOException(err.optString("error", err.optString("message", "The LMS refused the file")));
        }
        JSONObject first = new JSONArray(body).optJSONObject(0);
        long itemId = first == null ? 0 : first.optLong("itemid", 0);
        if (itemId <= 0) throw new IOException("The LMS did not keep the file");

        Map<String, String> save = new LinkedHashMap<>();
        save.put("assignmentid", String.valueOf(assignId));
        save.put("plugindata[files_filemanager]", String.valueOf(itemId));
        JSONArray warnings = call(token, "mod_assign_save_submission", save).optJSONArray("list");
        if (warnings != null && warnings.length() > 0) throw new IOException(saveRefusal(warnings));

        Map<String, String> submit = new LinkedHashMap<>();
        submit.put("assignmentid", String.valueOf(assignId));
        submit.put("acceptsubmissionstatement", "1");
        try {
            call(token, "mod_assign_submit_for_grading", submit);
        } catch (IOException ignored) {
            // No separate "submit" step on this assignment: saving was handing it in.
        }

        // Ask the LMS what it now holds, so the app never says "submitted" on a guess.
        try {
            Map<String, String> q = new LinkedHashMap<>();
            q.put("assignid", String.valueOf(assignId));
            JSONObject st = call(token, "mod_assign_get_submission_status", q);
            JSONObject last = st.optJSONObject("lastattempt");
            JSONObject sub = last == null ? null : last.optJSONObject("submission");
            if ((sub == null || sub.optString("status", "").isEmpty()) && last != null) sub = last.optJSONObject("teamsubmission");
            String status = sub == null ? "" : sub.optString("status", "");
            return status.isEmpty() ? "unknown" : status;
        } catch (IOException e) {
            return "unknown";
        }
    }

    private static String savedPassword(Context c) throws Refused {
        String pass = Vault.get(c, V_PASS);
        if (pass == null) throw new Refused("Connect the LMS again.");
        return pass;
    }

    private static Map<String, String> todoArgs() {
        Map<String, String> args = new LinkedHashMap<>();
        args.put("timesortfrom", String.valueOf(fromSeconds()));
        args.put("limitnum", "50");
        return args;
    }

    private static long fromSeconds() {
        return System.currentTimeMillis() / 1000 - 14 * 24 * 3600;
    }

    private static JSONArray simplify(JSONArray events) throws JSONException {
        JSONArray out = new JSONArray();
        if (events == null) return out;
        for (int i = 0; i < events.length(); i++) {
            JSONObject e = events.optJSONObject(i);
            if (e == null) continue;
            JSONObject course = e.optJSONObject("course");
            JSONObject action = e.optJSONObject("action");
            out.put(new JSONObject()
                    .put("id", e.optLong("id"))
                    .put("instance", e.optLong("instance"))
                    .put("module", e.optString("modulename", ""))
                    .put("name", e.optString("activityname", e.optString("name", "")))
                    .put("course", course == null ? "" : course.optString("fullname", course.optString("shortname", "")))
                    .put("due", e.optLong("timesort", e.optLong("timestart")))
                    .put("url", e.optString("url", ""))
                    .put("overdue", e.optBoolean("overdue", false))
                    .put("action", action == null ? "" : action.optString("name", "")));
        }
        return out;
    }

    // -------------------------------------------------------------------------
    // The app door: a web-service token.

    private static String appToken(String user, String pass) throws IOException, Refused, JSONException {
        Map<String, String> form = new LinkedHashMap<>();
        form.put("username", user);
        form.put("password", pass);
        form.put("service", "moodle_mobile_app");
        // It answers at once or it is not there: no reason to hold a person up for longer.
        Net.Res r;
        try {
            r = Net.postForm(BASE + "/login/token.php", form, null, 9_000);
        } catch (java.net.SocketTimeoutException e) {
            throw new Refused("App sign-in is off", true);
        }
        if (r.code == 404 || r.code == 403 || r.redirect()) throw new Refused("App sign-in is off", true);
        if (!r.ok()) throw new IOException("The LMS answered " + r.code);
        JSONObject j;
        try {
            j = new JSONObject(r.body);
        } catch (JSONException e) {
            // A page instead of JSON: the app door is not there at all.
            throw new Refused("App sign-in is off", true);
        }
        String token = j.optString("token", "");
        if (!token.isEmpty()) return token;
        String code = j.optString("errorcode", "");
        if ("invalidlogin".equals(code)) throw new Refused("Wrong username or password.");
        // Anything else (web services off, the app service off, SSO-only…) shuts only this door.
        throw new Refused("App sign-in is off (" + code + ")", true);
    }

    private static JSONObject call(String token, String fn, Map<String, String> args)
            throws IOException, Refused, JSONException {
        Map<String, String> form = new LinkedHashMap<>();
        form.put("wstoken", token);
        form.put("wsfunction", fn);
        form.put("moodlewsrestformat", "json");
        form.putAll(args);
        Net.Res r = Net.postForm(BASE + "/webservice/rest/server.php", form, null);
        if (!r.ok()) throw new IOException("The LMS answered " + r.code);
        String body = r.body.trim();
        if (body.startsWith("[")) return new JSONObject().put("list", new JSONArray(body));
        JSONObject j = new JSONObject(body);
        if (j.has("exception")) {
            String code = j.optString("errorcode", "");
            // Only a dead token is fixed by signing in again. "accessexception" means this
            // one call is not allowed (or not for this item) — signing in again would not
            // change that, and treating it as a dead token used to turn every such answer
            // into a pointless re-login and "Sign in to the LMS again".
            if ("invalidtoken".equals(code)) throw new Refused("Sign in to the LMS again.");
            String msg = j.optString("message", "");
            throw new IOException(msg.isEmpty() ? code : msg + (code.isEmpty() ? "" : " [" + code + "]"));
        }
        return j;
    }

    // -------------------------------------------------------------------------
    // The website door: the login form, then the page API the dashboard uses.

    private static final class Session {
        final String cookie;
        final String name;
        /** The page it landed on: usually the dashboard, which holds the key the to-do list needs. */
        final String home;

        Session(String cookie, String name, String home) {
            this.cookie = cookie;
            this.name = name;
            this.home = home;
        }
    }

    /** Cookies for one host, kept the way a browser would for a few requests. */
    private static final class Jar {
        private final Map<String, String> cookies = new LinkedHashMap<>();

        Jar() {}

        Jar(String header) {
            if (header == null) return;
            for (String part : header.split(";")) {
                int eq = part.indexOf('=');
                if (eq > 0) cookies.put(part.substring(0, eq).trim(), part.substring(eq + 1).trim());
            }
        }

        void take(Net.Res r) {
            List<String> set = r.all("Set-Cookie");
            for (String line : set) {
                String pair = line.split(";", 2)[0];
                int eq = pair.indexOf('=');
                if (eq <= 0) continue;
                String name = pair.substring(0, eq).trim();
                String value = pair.substring(eq + 1).trim();
                boolean gone = value.isEmpty() || "deleted".equals(value) || line.toLowerCase().contains("max-age=0");
                if (gone) cookies.remove(name);
                else cookies.put(name, value);
            }
        }

        String header() {
            StringBuilder b = new StringBuilder();
            for (Map.Entry<String, String> e : cookies.entrySet()) {
                if (b.length() > 0) b.append("; ");
                b.append(e.getKey()).append('=').append(e.getValue());
            }
            return b.toString();
        }

        Map<String, String> headers() {
            Map<String, String> h = new HashMap<>();
            String v = header();
            if (!v.isEmpty()) h.put("Cookie", v);
            h.put("Accept", "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8");
            h.put("User-Agent", "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36");
            return h;
        }
    }

    private static Session webLogin(String user, String pass) throws IOException, Refused {
        return webLogin(user, pass, null, null);
    }

    /** `page`: the sign-in page with its cookies in `jar`, when it was fetched ahead. */
    private static Session webLogin(String user, String pass, Jar jar, Net.Res page) throws IOException, Refused {
        if (jar == null || page == null) {
            jar = new Jar();
            page = follow(BASE + "/login/index.php", jar, false);
        }
        String loginToken = first(LOGIN_TOKEN, page.body);

        Map<String, String> form = new LinkedHashMap<>();
        form.put("anchor", "");
        if (loginToken != null) form.put("logintoken", loginToken);
        form.put("username", user);
        form.put("password", pass);
        Map<String, String> h = jar.headers();
        h.put("Origin", BASE);
        h.put("Referer", BASE + "/login/index.php");
        Net.Res r = Net.postForm(BASE + "/login/index.php", form, h);
        jar.take(r);

        String where = r.header("Location");
        boolean in = r.redirect() && where != null
                && (where.contains("testsession=") || !where.contains("/login/"));
        if (!in) {
            String said = first(ERROR_BOX, r.body);
            if (said != null) said = said.replaceAll("<[^>]+>", " ").replaceAll("\\s+", " ").trim();
            if (said != null && said.toLowerCase().contains("lock")) {
                throw new Refused("The LMS has locked your account for now: " + said);
            }
            throw new Refused("Wrong username or password.");
        }
        // Let Moodle finish its own sign-in checks, then read who it thinks this is.
        Net.Res home = follow(absolute(where), jar, true);
        String name = first(USER_NAME, home.body);
        return new Session(jar.header(), name == null ? "" : name.trim(), home.body);
    }

    /** The to-do list through /lib/ajax/service.php, as the Timeline block asks for it. */
    private static JSONArray webTodo(String cookie) throws IOException, Expired, JSONException {
        return webTodo(cookie, null);
    }

    private static JSONArray webTodo(String cookie, String page) throws IOException, Expired, JSONException {
        Jar jar = new Jar(cookie);
        String sesskey = first(SESSKEY, page);
        if (sesskey == null) {
            Net.Res my = follow(BASE + "/my/", jar, true);
            sesskey = first(SESSKEY, my.body);
            if (sesskey == null) sesskey = first(SESSKEY_LINK, my.body);
        }
        if (sesskey == null) throw new Expired();

        JSONObject args = new JSONObject()
                .put("timesortfrom", fromSeconds())
                .put("limitnum", 50);
        JSONArray req = new JSONArray().put(new JSONObject()
                .put("index", 0)
                .put("methodname", TODO)
                .put("args", args));
        Map<String, String> h = jar.headers();
        h.put("Accept", "application/json, text/javascript, */*; q=0.01");
        h.put("X-Requested-With", "XMLHttpRequest");
        h.put("Origin", BASE);
        h.put("Referer", BASE + "/my/");
        Net.Res r = Net.postJson(BASE + "/lib/ajax/service.php?sesskey=" + sesskey + "&info=" + TODO, req.toString(), h);
        if (r.redirect() || r.code == 401 || r.code == 403) throw new Expired();
        if (!r.ok()) throw new IOException("The LMS answered " + r.code);
        JSONArray answer = new JSONArray(r.body.trim());
        JSONObject one = answer.getJSONObject(0);
        if (one.optBoolean("error", false)) {
            JSONObject ex = one.optJSONObject("exception");
            String code = ex == null ? "" : ex.optString("errorcode", "");
            if (code.contains("login") || code.contains("sesskey") || code.contains("session")) throw new Expired();
            throw new IOException(ex == null ? "The LMS refused" : ex.optString("message", code));
        }
        JSONObject data = one.optJSONObject("data");
        return data == null ? new JSONArray() : data.optJSONArray("events");
    }

    /**
     * GET, following the LMS's own redirects (never to another site). With
     * `mustBeIn`, landing on the login page means the session is over.
     */
    private static Net.Res follow(String url, Jar jar, boolean mustBeIn) throws IOException {
        String at = url;
        for (int hop = 0; hop < 5; hop++) {
            Net.Res r = Net.get(at, jar.headers());
            jar.take(r);
            if (!r.redirect()) return r;
            String next = r.header("Location");
            if (next == null) return r;
            next = absolute(next);
            if (!next.startsWith(BASE + "/")) return r;
            if (mustBeIn && next.contains("/login/index.php") && !next.contains("testsession=")) {
                return new Net.Res(401, "", null);
            }
            at = next;
        }
        throw new IOException("The LMS kept redirecting");
    }

    private static String absolute(String location) {
        try {
            return new URL(new URL(BASE + "/"), location).toString();
        } catch (IOException e) {
            return location;
        }
    }

    private static String first(Pattern p, String text) {
        if (text == null) return null;
        Matcher m = p.matcher(text);
        return m.find() ? m.group(1) : null;
    }
}
