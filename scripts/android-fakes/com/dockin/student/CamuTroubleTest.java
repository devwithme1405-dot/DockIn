package com.dockin.student;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.IOException;
import java.util.Random;
import java.util.concurrent.CountDownLatch;

/**
 * What a student sees when MyCamu misbehaves. Every way it has failed, or could, is
 * played here against the real sync: what was on the phone must stay, and nobody may
 * be asked to sign in while a sign-in is not what is wrong.
 */
public class CamuTroubleTest {
    static final String STU = "a".repeat(24), OTHER = "b".repeat(24), LOGIN = "c".repeat(24), PARENT = "d".repeat(24);
    static int ok = 0, bad = 0;

    /** MyCamu as it is right now. */
    static class World {
        String attendance = subjects(20), table = "[[{\"start\":\"2026-12-31T09:25:00Z\",\"end\":\"2026-12-31T10:20:00Z\",\"SubID\":\"s1\",\"SubNa\":\"DBMS\"}],null,[]]";
        int attendanceCode = 200;
        String live = "connect.sid=1";
        String password = "right", student = STU, sem = "S3";
        boolean down = false, passesDown = false;
        int stumbles = 0, logins = 0;

        Object[] ok(String data) { return new Object[] {200, "{\"output\":{\"data\":" + data + "}}"}; }

        synchronized Object[] to(String path, String body, String cookie) throws IOException {
            if (down) throw new IOException("no route");
            if (stumbles > 0) { stumbles--; throw new IOException("reset"); }
            if (path.equals("/login/validate")) {
                logins++;
                String pass = new String(java.util.Base64.getDecoder().decode(body.replaceAll(".*\"pwd\":\"([^\"]*)\".*", "$1")));
                if (!pass.equals(password)) return new Object[] {200, "{\"output\":{\"data\":null,\"errors\":{\"message\":\"Invalid\"}}}"};
                live = "connect.sid=n" + logins;
                String term = sem == null ? "[]" : "[{\"StuID\":\"" + student + "\",\"SemID\":\"" + sem + "\",\"PrID\":\"p\",\"CmProgID\":\"m\",\"FNa\":\"SACHIN\",\"LNa\":\"KUMAR\"}]";
                return new Object[] {200, "{\"output\":{\"data\":{\"logindetails\":{\"_id\":\"" + PARENT + "\",\"Student\":[{\"StuID\":\"" + student + "\",\"EnrollmentNo\":\"S25CSEU0155\"}]},\"progressionData\":" + term + "}}}", live + "; Path=/"};
            }
            if (!cookie.contains(live)) return new Object[] {401, ""};
            if (path.contains("getDtaForStupage")) return attendanceCode != 200 ? new Object[] {attendanceCode, "oops"} : ok(sem != null && !body.contains(sem) ? "{\"aSubjectList\":[]}" : attendance);
            if (path.contains("Timetable")) return ok(table);
            if (path.contains("menu-list")) return ok("{\"facNme\":\"Mess\",\"oMealList\":[{\"msCde\":\"Lunch(L)\",\"msNme\":\"Rajma\"}]}");
            if (path.contains("qr-code")) return ok("{\"prQrCd\":\"QR-1\"}");
            if (path.contains("getAllleave")) return passesDown ? new Object[] {500, ""} : ok("[]");
            if (path.contains("AttTypAndSubj")) return ok("[{\"ForDate\":\"2026-12-01T00:00:00\",\"FrTime\":\"09:25\",\"ToTime\":\"10:20\",\"present\":true}]");
            if (path.contains("crtLv")) return ok("{\"code\":\"OK\"}");
            return new Object[] {404, ""};
        }
    }

    static String subjects(int present) {
        return "{\"OvrAllPrcntg\":80,\"OvrAllPCnt\":" + present + ",\"OvrAllCnt\":26,\"aSubjectList\":[{\"SubjId\":\"s1\",\"SubjNm\":\"DBMS\",\"pnt\":" + present + ",\"all\":26}]}";
    }

    static Phone phone;
    static World w;

    /** A phone signed in with Microsoft, its figures already here. */
    static void fresh(boolean parents) throws Exception {
        phone = new Phone();
        w = new World();
        Vault.in.clear();
        FakeCamu.answer = (p, b, c) -> w.to(p, b, c);
        Camu.save(phone, "connect.sid=1", new JSONObject().put("StuID", STU).put("SemID", "S3").put("CmProgID", "m").put("name", "SACHIN KUMAR").put("enr", "S25CSEU0155").put("loggedInId", LOGIN), "UA");
        // Signed in a while ago.
        Camu.prefs(phone).edit().putLong(Camu.K_IDS_AT, System.currentTimeMillis() - 3600_000);
        if (parents) Approver.saveCreds(phone, "parent", "right");
        sync();
        FakeCamu.asked.clear();
    }
    static JSONObject sync() { return College.sync(phone, false).optJSONObject("camu"); }

    interface Step { void go() throws Exception; }
    static void step(String name, Step s) {
        try {
            s.go();
            ok++;
        } catch (Throwable e) {
            bad++;
            System.out.println("FAIL " + name + ": " + e);
            if (!(e instanceof AssertionError)) e.printStackTrace(System.out);
        }
    }
    static void must(boolean yes, String why) { if (!yes) throw new AssertionError(why); }

    /** Nothing that was here may be gone. */
    static void kept(JSONObject s) {
        must(s.optJSONArray("subjects") != null && s.optJSONArray("subjects").length() == 1, "the subjects are gone: " + s);
        must(s.optJSONObject("overall").optInt("total") == 26, "the total is gone");
        must("QR-1".equals(s.optJSONObject("cafeteria").optString("qr")), "the mess pass is gone");
        must(s.optJSONArray("periods").length() > 0, "the timetable is gone");
        must(s.optJSONObject("history").has("s1"), "the history is gone");
    }

    public static void main(String[] a) throws Exception {
        FakeCamu.install();

        step("a good day", () -> {
            fresh(false);
            JSONObject s = sync();
            kept(s);
            must(!s.has("error") && !s.optBoolean("expired") && s.optLong("syncedAt") > 0, "not clean: " + s);
        });
        for (int code : new int[] {500, 502, 404, 429}) step("attendance answers " + code + ", the rest works", () -> {
            fresh(false);
            w.attendanceCode = code;
            JSONObject s = sync();
            kept(s);
            must(!s.optBoolean("expired"), "asked to sign in");
            must(s.optString("why").equals("http" + code), "why is " + s.optString("why"));
        });
        step("attendance alone says 403: that is not signed out", () -> {
            fresh(false);
            w.attendanceCode = 403;
            JSONObject s = sync();
            kept(s);
            must(!s.optBoolean("expired"), "asked to sign in");
        });
        for (String none : new String[] {"null", "{}", "{\"aSubjectList\":[]}", "[]", "\"\""}) step("between semesters, attendance is " + none, () -> {
            fresh(false);
            w.attendance = none;
            JSONObject s = sync();
            kept(s);
            must(!s.optBoolean("expired") && !s.has("error"), "trouble where there is none: " + s.opt("error"));
        });
        step("first connect in the break: connected, with mess and timetable", () -> {
            fresh(false);
            College.clear(phone, "camu");
            w.attendance = "null";
            JSONObject s = sync();
            must(s.optBoolean("connected") && s.optLong("syncedAt") > 0 && !s.optBoolean("expired"), "not connected: " + s);
            must(s.optJSONArray("subjects").length() == 0 && "QR-1".equals(s.optJSONObject("cafeteria").optString("qr")), "no mess pass");
        });
        step("MyCamu is down: the last copy stays, nobody is signed out", () -> {
            fresh(true);
            w.down = true;
            JSONObject s = sync();
            kept(s);
            must(!s.optBoolean("expired") && s.has("error"), "says nothing");
            w.down = false;
            must(!sync().has("error"), "does not get over it");
        });
        step("one stumble on the line is never seen", () -> {
            fresh(false);
            w.stumbles = 1;
            JSONObject s = sync();
            kept(s);
            must(!s.has("error"), "seen");
        });
        step("the session ends: signed in again by itself, once", () -> {
            fresh(true);
            w.live = "gone";
            JSONObject s = sync();
            kept(s);
            must(!s.optBoolean("expired") && !s.has("error"), "asked to sign in: " + s.opt("error"));
            must(w.logins == 1, w.logins + " sign-ins");
            must("S25CSEU0155".equals(Camu.ids(phone).optString("enr")), "who it is was lost");
        });
        step("the session ends, no saved login: asked once, figures stay", () -> {
            fresh(false);
            w.live = "gone";
            JSONObject s = sync();
            kept(s);
            must(s.optBoolean("expired"), "not said");
        });
        step("the saved password was changed: MyCamu is not asked again and again", () -> {
            fresh(true);
            w.live = "gone";
            w.password = "new";
            for (int i = 0; i < 4; i++) must(sync().optBoolean("expired"), "not said");
            must(w.logins == 1, w.logins + " wrong tries could lock the login");
            Approver.saveCreds(phone, "parent", "new");
            must(!sync().optBoolean("expired"), "typing the new one did not help");
        });
        step("another student's login is never used for this one", () -> {
            fresh(true);
            w.live = "gone";
            w.student = OTHER;
            JSONObject s = sync();
            kept(s);
            must(STU.equals(Camu.ids(phone).optString("StuID")), "somebody else's figures");
        });
        step("a new semester is found by itself", () -> {
            fresh(true);
            w.sem = "S4";
            w.attendance = "{\"OvrAllPCnt\":1,\"OvrAllCnt\":1,\"aSubjectList\":[{\"SubjId\":\"n1\",\"SubjNm\":\"New\",\"pnt\":1,\"all\":1}]}";
            Camu.prefs(phone).edit().putLong(Camu.K_IDS_AT, System.currentTimeMillis() - 13 * 3600_000L);
            JSONObject s = sync();
            must("n1".equals(s.optJSONArray("subjects").optJSONObject(0).optString("id")), "still the old one");
        });
        step("a semester that has not begun keeps the last one's ids", () -> {
            fresh(true);
            w.sem = null;
            w.live = "gone";
            kept(sync());
            must("S3".equals(Camu.ids(phone).optString("SemID")), "the semester is lost");
        });
        step("eight screens find the session ended together: one sign-in", () -> {
            fresh(true);
            w.live = "gone";
            CountDownLatch done = new CountDownLatch(8);
            int[] failed = {0};
            for (int i = 0; i < 8; i++) new Thread(() -> {
                try { Camu.passes(phone); } catch (Exception e) { synchronized (failed) { failed[0]++; } }
                done.countDown();
            }).start();
            done.await();
            must(failed[0] == 0 && w.logins == 1, failed[0] + " failed, " + w.logins + " sign-ins");
        });
        step("a pass is sent once, even when the answer is lost", () -> {
            fresh(true);
            World real = w;
            FakeCamu.answer = (p, b, c) -> { if (p.contains("crtLv")) throw new IOException("lost"); return real.to(p, b, c); };
            try { Camu.makeDayOut(phone, "2027-01-05", "15:00", "18:00", "Market"); must(false, "said it went"); } catch (IOException e) { /* right */ }
            must(FakeCamu.count("crtLv") == 1, "sent " + FakeCamu.count("crtLv") + " times");
        });
        step("a pass on an ended session goes with the new session's own id", () -> {
            fresh(true);
            w.live = "gone";
            Camu.makeDayOut(phone, "2027-01-05", "15:00", "18:00", "Market");
            must(FakeCamu.last("crtLv").contains(PARENT) && FakeCamu.last("crtLv").contains(STU), FakeCamu.last("crtLv"));
        });
        step("the parents' login alone connects everything", () -> {
            fresh(false);
            Camu.forget(phone);
            College.clear(phone, "camu");
            must(Camu.adopt(phone, Approver.signIn(phone, "parent", "right")), "refused");
            JSONObject s = sync();
            must(s.optBoolean("connected"), "not connected");
            kept(s);
            must("SACHIN KUMAR".equals(Camu.ids(phone).optString("name")) && Camu.canMakePass(phone), "who is it");
        });
        step("two thousand random answers: never a crash, never a loss", () -> {
            Random r = new Random(7);
            String[] junk = {"", "null", "{}", "[]", "<html>login</html>", "{\"output\":null}", "{\"output\":{}}", "{\"output\":{\"data\":null}}", "{\"output\":{\"data\":[]}}", "{\"output\":{\"data\":\"x\"}}",
                    "{\"output\":{\"data\":{\"aSubjectList\":[null,3,{}]}}}", "{\"output\":{\"data\":[null,null,null]}}", "{\"output\":{\"data\":{\"oMealList\":[null,{}]}}}", "{\"output\":{\"errors\":[\"no\"]}}", "{\"output\":{\"da", "42"};
            int[] codes = {200, 200, 200, 200, 204, 302, 400, 401, 403, 404, 429, 500, 503};
            fresh(true);
            World real = w;
            for (int i = 0; i < 400; i++) {
                FakeCamu.answer = (p, b, c) -> {
                    int k = r.nextInt(10);
                    if (k == 0) throw new IOException("line");
                    return k < 6 ? new Object[] {codes[r.nextInt(codes.length)], junk[r.nextInt(junk.length)]} : real.to(p, b, c);
                };
                JSONObject s = sync();
                must(s.optJSONArray("subjects") != null && s.optJSONArray("subjects").length() > 0, "subjects lost at " + i);
                must("QR-1".equals(s.optJSONObject("cafeteria").optString("qr")), "mess pass lost at " + i + ": " + s.optJSONObject("cafeteria"));
                must(s.optJSONArray("periods").length() > 0, "timetable lost at " + i);
            }
            FakeCamu.answer = (p, b, c) -> real.to(p, b, c);
            Approver.saveCreds(phone, "parent", "right");
            Camu.prefs(phone).edit().putLong(Camu.K_IDS_AT, 0);
            JSONObject s = sync();
            kept(s);
            must(!s.has("error") && !s.optBoolean("expired"), "does not get over it: " + s.opt("error"));
        });

        System.out.println(ok + " ok, " + bad + " failed");
        System.exit(bad == 0 ? 0 : 1);
    }
}
