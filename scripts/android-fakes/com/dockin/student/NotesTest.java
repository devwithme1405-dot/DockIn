package com.dockin.student;

import androidx.core.app.NotificationManagerCompat;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.util.HashMap;
import java.util.Map;

/** Chat notifications: reply and mark as read from the shade, with and without a network. */
public class NotesTest {
    static final String DM = "d:a:b";
    static int ok = 0, bad = 0;
    static Phone phone;
    /** What the server answers now; 0 is a dead line. */
    static volatile int code = 200;

    static void is(String what, boolean good) {
        if (good) ok++;
        else bad++;
        System.out.println((good ? "ok   " : "FAIL ") + what);
    }

    static void push(String id, String words, String at) {
        Map<String, String> d = new HashMap<>(Map.of("kind", "note", "title", "Yash", "body", words, "words", words, "who", "Yash", "path", "/circle?chat=x", "tag", DM, "nid", id));
        d.putAll(Map.of("uid", "me", "thread", DM, "at", at, "act", "ticket-" + at, "pic", "https://x/p.jpg"));
        Notes.show(phone, d);
    }

    static String kept(String k) { return phone.getSharedPreferences("dockin-notes", 0).getString(k, ""); }
    static boolean shown() { return NotificationManagerCompat.up.contains(DM); }
    static JSONArray lines() throws Exception { return new JSONObject(kept("chats")).getJSONObject(DM).getJSONArray("lines"); }

    static void fresh() throws IOException {
        File dir = Files.createTempDirectory("faces").toFile();
        phone = new Phone() { @Override public File getCacheDir() { return dir; } };
        NotificationManagerCompat.up.clear();
        FakeCamu.asked.clear();
        code = 200;
    }

    public static void main(String[] a) throws Exception {
        FakeCamu.install();
        FakeCamu.answer = (path, body, cookie) -> {
            if (code == 0) throw new IOException("no route");
            return new Object[] {path.contains("/api/push/act") ? code : 200, "{}"};
        };

        fresh();
        push("1", "Kal lab hai?", "t1");
        push("1", "Kal lab hai?", "t1");
        push("2", "Bata na", "t2");
        is("two messages of a chat are one notification, and a repeated one is not shown twice", shown() && lines().length() == 2);

        Notes.reply(phone, DM, "Haan 9 baje");
        is("a reply stands in the notification at once", lines().length() == 3 && lines().getJSONObject(2).optBoolean("me"));
        is("and goes out", Notes.flushAnswers(phone));
        JSONObject sent = new JSONObject(FakeCamu.last("/api/push/act"));
        is("with the newest message's ticket", sent.optString("act").equals("ticket-t2") && sent.optString("text").equals("Haan 9 baje") && sent.optString("do").equals("reply") && sent.optString("id").length() == 36);
        is("then the notification is done", !shown() && !kept("chats").contains(DM));

        fresh();
        push("1", "Oye", "t1");
        code = 0;
        Notes.reply(phone, DM, "aa raha");
        is("no network: it waits", !Notes.flushAnswers(phone) && shown());
        String id = new JSONArray(kept("answers")).getJSONObject(0).optString("id");
        code = 503;
        is("server busy: it still waits", !Notes.flushAnswers(phone));
        code = 200;
        is("network back: it goes, as the same message", Notes.flushAnswers(phone) && new JSONObject(FakeCamu.last("/api/push/act")).optString("id").equals(id));
        is("once", Notes.flushAnswers(phone) && FakeCamu.count("/api/push/act") == 3);

        fresh();
        push("1", "Oye", "t1");
        Notes.reply(phone, DM, "haan");
        push("2", "jaldi", "t2");
        Notes.flushAnswers(phone);
        is("something new came meanwhile: the notification stays", shown());

        fresh();
        push("1", "Oye", "t1");
        code = 403;
        Notes.reply(phone, DM, "haan");
        is("refused: not tried again, and it stays to say so", Notes.flushAnswers(phone) && shown() && kept("answers").equals("[]"));

        fresh();
        push("1", "Oye", "t1");
        Notes.markRead(phone, DM);
        is("mark as read takes it away", !shown());
        Notes.flushAnswers(phone);
        is("and tells the server", new JSONObject(FakeCamu.last("/api/push/act")).optString("do").equals("read"));

        fresh();
        push("1", "Oye", "t1");
        code = 0;
        Notes.reply(phone, DM, "haan");
        Notes.forgetAll(phone);
        code = 200;
        Notes.flushAnswers(phone);
        is("signed out: nothing of this account is shown or sent", !shown() && FakeCamu.count("/api/push/act") == 0);

        Map<String, String> old = new HashMap<>(Map.of("kind", "note", "title", "Mess", "body", "Menu changed", "tag", "news", "nid", "n1"));
        Notes.show(phone, old);
        Notes.reply(phone, "news", "hm");
        is("a notice that is no chat has nothing to answer", kept("answers").isEmpty());

        System.out.println("notes: " + ok + " ok, " + bad + " bad");
        if (bad > 0) System.exit(1);
    }
}
