package com.dockin.student;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

import androidx.core.app.NotificationChannelCompat;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.app.Person;
import androidx.core.app.RemoteInput;
import androidx.core.content.pm.ShortcutInfoCompat;
import androidx.core.content.pm.ShortcutManagerCompat;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.util.Iterator;
import java.util.Map;
import java.util.UUID;

/**
 * DockIn's own chat notifications: one per chat, the latest few lines stacked
 * like WhatsApp; never twice for the same message; quiet for the chat that is
 * open on screen. Reply and Mark as read work from the notification itself.
 * And the "delivered" receipt back to the server.
 */
final class Notes {

    private Notes() {}

    static final String CHANNEL = "social";
    private static final String PREFS = "dockin-notes";
    private static final String DELIVERED_URL = "https://dock-in.vercel.app/api/delivered";
    private static final String ACT_URL = "https://dock-in.vercel.app/api/push/act";

    /** The chat open on screen right now (set by the web app), so it isn't notified. */
    static volatile String openChat = null;

    static void ensureChannel(Context c) {
        // Same channel the web side creates; making it again is harmless.
        NotificationManagerCompat.from(c).createNotificationChannel(
                new NotificationChannelCompat.Builder(CHANNEL, NotificationManagerCompat.IMPORTANCE_HIGH)
                        .setName("Friends & groups")
                        .setDescription("Messages, shared tasks and friend requests")
                        .setVibrationEnabled(true)
                        .setShowBadge(true)
                        .build());
    }

    /**
     * One notification per chat, kept as what was said in it ("chats" in the
     * settings file) so it can be drawn again with the next message, or with
     * the reply typed into it.
     */
    static synchronized void show(Context c, Map<String, String> d) {
        String tag = val(d.get("tag"), "dockin");
        String id = val(d.get("nid"), tag + ":" + d.get("body"));
        if (MainActivity.inFront && tag.equals(openChat)) return; // reading that chat right now
        SharedPreferences p = prefs(c);
        try {
            // The same message twice (a retry) is shown once.
            JSONArray seen = new JSONArray(p.getString("seen", "[]"));
            for (int i = 0; i < seen.length(); i++) if (id.equals(seen.optString(i))) return;
            JSONArray nextSeen = new JSONArray();
            for (int i = Math.max(0, seen.length() - 199); i < seen.length(); i++) nextSeen.put(seen.optString(i));
            nextSeen.put(id);
            p.edit().putString("seen", nextSeen.toString()).apply();

            JSONObject chat = chatOf(c, tag);
            chat.put("title", val(d.get("title"), "DockIn"));
            chat.put("path", val(d.get("path"), "/circle"));
            // Who this phone is in this chat, and the ticket that lets it answer. The newest message's counts.
            for (String k : new String[] {"uid", "thread", "at", "act"}) if (d.get(k) != null) chat.put(k, d.get(k));
            addLine(chat, new JSONObject()
                    .put("who", val(d.get("who"), ""))
                    .put("text", val(d.get("words"), val(d.get("body"), "")))
                    .put("pic", val(d.get("pic"), ""))
                    .put("at", System.currentTimeMillis()));
            chat.put("unread", chat.optInt("unread") + 1);
            keep(c, tag, chat);
            draw(c, tag, chat, true, null);
        } catch (JSONException ignored) {
            // A malformed push is dropped, never a crash.
        }
    }

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private static JSONObject chatOf(Context c, String tag) throws JSONException {
        JSONObject chat = new JSONObject(prefs(c).getString("chats", "{}")).optJSONObject(tag);
        return chat == null ? new JSONObject() : chat;
    }

    /** Saves a chat's notification, or forgets it (null). */
    private static void keep(Context c, String tag, JSONObject chat) throws JSONException {
        JSONObject all = new JSONObject(prefs(c).getString("chats", "{}"));
        if (chat == null) all.remove(tag);
        else all.put(tag, chat);
        prefs(c).edit().putString("chats", all.toString()).remove("lines").apply();
    }

    private static void addLine(JSONObject chat, JSONObject line) throws JSONException {
        JSONArray old = chat.optJSONArray("lines");
        JSONArray lines = new JSONArray();
        if (old != null) for (int i = Math.max(0, old.length() - 7); i < old.length(); i++) lines.put(old.opt(i));
        lines.put(line);
        chat.put("lines", lines);
    }

    /** Draws a chat's notification. {@code ring}: it is news. {@code under}: a small line below it ("Not sent"). */
    private static void draw(Context c, String tag, JSONObject chat, boolean ring, String under) {
        JSONArray lines = chat.optJSONArray("lines");
        if (lines == null || lines.length() == 0) return;
        ensureChannel(c);
        String title = chat.optString("title", "DockIn");
        boolean group = tag.startsWith("g:");
        boolean talk = !chat.optString("act").isEmpty();
        JSONObject last = lines.optJSONObject(lines.length() - 1);

        Intent open = new Intent(c, MainActivity.class)
                .setAction("com.dockin.student.NOTE." + tag)
                .putExtra(MainActivity.EXTRA_OPEN, chat.optString("path", "/circle"))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent tap = PendingIntent.getActivity(c, tag.hashCode(), open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        NotificationCompat.Builder b = new NotificationCompat.Builder(c, CHANNEL)
                .setSmallIcon(R.drawable.ic_stat_dockin)
                .setColor(Look.note(0xFF7C3D1B))
                .setContentTitle(title)
                .setContentText(last == null ? "" : last.optString("text"))
                .setNumber(Math.max(1, chat.optInt("unread")))
                .setAutoCancel(true)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_MESSAGE)
                .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
                .setGroup("dockin-chats")
                .setContentIntent(tap);
        if (ring) b.setDefaults(NotificationCompat.DEFAULT_ALL);
        else b.setSilent(true);
        if (under != null) b.setSubText(under);

        if (talk) {
            NotificationCompat.MessagingStyle style = new NotificationCompat.MessagingStyle(new Person.Builder().setName("You").setKey("me").build());
            style.setGroupConversation(group);
            if (group) style.setConversationTitle(title);
            Person them = null;
            for (int i = 0; i < lines.length(); i++) {
                JSONObject l = lines.optJSONObject(i);
                if (l == null) continue;
                Person who = null; // null is "you"
                if (!l.optBoolean("me")) {
                    String name = val(l.optString("who"), title);
                    them = who = new Person.Builder().setName(name).setKey(name).setIcon(Faces.icon(c, name, l.optString("pic"))).build();
                }
                style.addMessage(l.optString("text"), l.optLong("at"), who);
            }
            b.setStyle(style);
            b.addAction(new NotificationCompat.Action.Builder(0, "Reply", NoteAction.reply(c, tag))
                    .addRemoteInput(new RemoteInput.Builder(NoteAction.TEXT).setLabel("Message").build())
                    .setAllowGeneratedReplies(true)
                    .setSemanticAction(NotificationCompat.Action.SEMANTIC_ACTION_REPLY)
                    .setShowsUserInterface(false)
                    .build());
            b.addAction(new NotificationCompat.Action.Builder(0, "Mark as read", NoteAction.read(c, tag))
                    .setSemanticAction(NotificationCompat.Action.SEMANTIC_ACTION_MARK_AS_READ)
                    .setShowsUserInterface(false)
                    .build());
            asConversation(c, b, tag, title, open, group ? null : them);
        } else {
            NotificationCompat.InboxStyle style = new NotificationCompat.InboxStyle().setBigContentTitle(title);
            for (int i = 0; i < lines.length(); i++) {
                JSONObject l = lines.optJSONObject(i);
                if (l != null) style.addLine(l.optString("text"));
            }
            b.setStyle(style);
        }
        try {
            NotificationManagerCompat.from(c).notify(tag, 1, b.build());
        } catch (SecurityException e) {
            // Notifications switched off: nothing to show.
        }
    }

    /**
     * Android 11 and later keep chats in a place of their own, above other
     * notifications and with the person's picture, for an app that gives each
     * chat a shortcut. The same shortcuts are on a long press of DockIn's icon.
     */
    private static void asConversation(Context c, NotificationCompat.Builder b, String tag, String title, Intent open, Person them) {
        try {
            ShortcutInfoCompat.Builder s = new ShortcutInfoCompat.Builder(c, tag)
                    .setShortLabel(title)
                    .setLongLived(true)
                    .setIntent(open)
                    .setIcon(them != null && them.getIcon() != null ? them.getIcon() : Faces.icon(c, title, ""));
            if (them != null) s.setPerson(them);
            ShortcutManagerCompat.pushDynamicShortcut(c, s.build());
            b.setShortcutId(tag);
        } catch (RuntimeException e) {
            // A launcher that refuses shortcuts still gets the notification.
        }
    }

    /** The chat was opened: its notification goes. */
    static synchronized void clear(Context c, String tag) {
        if (tag == null) return;
        try {
            keep(c, tag, null);
        } catch (JSONException ignored) {
            // Nothing kept.
        }
        NotificationManagerCompat.from(c).cancel(tag, 1);
    }

    /** Signed out: no chat of this account stays on the phone, nor any way to answer one. */
    static synchronized void forgetAll(Context c) {
        try {
            Iterator<String> tags = new JSONObject(prefs(c).getString("chats", "{}")).keys();
            while (tags.hasNext()) NotificationManagerCompat.from(c).cancel(tags.next(), 1);
        } catch (JSONException ignored) {
            // Nothing kept.
        }
        prefs(c).edit().remove("chats").remove("lines").remove("answers").apply();
        try {
            ShortcutManagerCompat.removeAllDynamicShortcuts(c);
        } catch (RuntimeException ignored) {
            // No shortcuts on this phone.
        }
    }

    // ---------------------------------------------------------------- answering from the notification

    /** What was typed into a chat's notification: shown there at once, then sent. */
    static synchronized void reply(Context c, String tag, String text) {
        try {
            JSONObject chat = chatOf(c, tag);
            if (chat.optString("act").isEmpty()) {
                // Cleared in the meantime. Redraw nothing; the chat itself is the place to write.
                NotificationManagerCompat.from(c).cancel(tag, 1);
                return;
            }
            addLine(chat, new JSONObject().put("me", true).put("text", text).put("at", System.currentTimeMillis()));
            chat.put("unread", 0);
            keep(c, tag, chat);
            queue(c, chat, tag, new JSONObject().put("do", "reply").put("id", UUID.randomUUID().toString()).put("text", text));
            // Android keeps the box spinning until the notification is drawn again.
            draw(c, tag, chat, false, null);
        } catch (JSONException ignored) {
            // Nothing to answer.
        }
    }

    static synchronized void markRead(Context c, String tag) {
        try {
            JSONObject chat = chatOf(c, tag);
            if (!chat.optString("act").isEmpty()) queue(c, chat, tag, new JSONObject().put("do", "read"));
        } catch (JSONException ignored) {
            // Nothing to mark.
        }
        clear(c, tag);
    }

    private static void queue(Context c, JSONObject chat, String tag, JSONObject what) throws JSONException {
        for (String k : new String[] {"uid", "thread", "at", "act"}) what.put(k, chat.optString(k));
        JSONArray q = new JSONArray(prefs(c).getString("answers", "[]"));
        q.put(what.put("tag", tag));
        prefs(c).edit().putString("answers", q.toString()).apply();
    }

    private static final Object SENDING = new Object();

    /**
     * Sends the waiting answers, oldest first. True when none is left. What the
     * network refused stays, and {@link NoteJob} tries again once there is one.
     */
    static boolean flushAnswers(Context c) {
        synchronized (SENDING) {
            while (true) {
                JSONObject a;
                try {
                    a = new JSONArray(prefs(c).getString("answers", "[]")).optJSONObject(0);
                } catch (JSONException e) {
                    a = null;
                }
                if (a == null) return true;
                boolean reply = "reply".equals(a.optString("do"));
                int code;
                try {
                    code = Net.postJson(ACT_URL, a.toString(), null).code;
                } catch (IOException | RuntimeException e) {
                    code = 0;
                }
                if (code == 0 || code == 429 || code >= 500) {
                    if (reply) say(c, a.optString("tag"), "Waiting for the network");
                    return false;
                }
                dropFirst(c);
                if (!reply) continue;
                // Sent: like every messenger, the notification has done its job. Refused (not friends any more): say so.
                if (code < 300) clearAnswered(c, a.optString("tag"));
                else say(c, a.optString("tag"), "Not sent. Open DockIn to see why");
            }
        }
    }

    private static synchronized void dropFirst(Context c) {
        try {
            JSONArray q = new JSONArray(prefs(c).getString("answers", "[]"));
            JSONArray rest = new JSONArray();
            for (int i = 1; i < q.length(); i++) rest.put(q.opt(i));
            prefs(c).edit().putString("answers", rest.toString()).apply();
        } catch (JSONException e) {
            prefs(c).edit().remove("answers").apply();
        }
    }

    /** Gone after a reply, unless something new was written there while it was on its way. */
    private static synchronized void clearAnswered(Context c, String tag) {
        try {
            JSONArray lines = chatOf(c, tag).optJSONArray("lines");
            JSONObject last = lines == null ? null : lines.optJSONObject(lines.length() - 1);
            if (last != null && last.optBoolean("me")) clear(c, tag);
        } catch (JSONException ignored) {
            // Nothing there.
        }
    }

    private static synchronized void say(Context c, String tag, String under) {
        try {
            draw(c, tag, chatOf(c, tag), false, under);
        } catch (JSONException ignored) {
            // Nothing there.
        }
    }

    // ---------------------------------------------------------------- delivered

    /** Tell the server this phone has the message (grey ✓✓ for the sender). Retried later if offline. */
    static void acknowledge(Context c, Map<String, String> d) {
        String sig = d.get("sig");
        if (sig == null) return;
        try {
            JSONObject ack = new JSONObject();
            ack.put("uid", d.get("uid"));
            ack.put("thread", d.get("thread"));
            ack.put("at", d.get("at"));
            ack.put("sig", sig);
            SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            JSONArray queue = new JSONArray(p.getString("acks", "[]"));
            queue.put(ack);
            p.edit().putString("acks", queue.toString()).apply();
        } catch (Exception ignored) {
            return;
        }
        flushAcks(c);
    }

    /** Sends every waiting receipt; keeps the ones the network refused. */
    static synchronized void flushAcks(Context c) {
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        JSONArray queue;
        try {
            queue = new JSONArray(p.getString("acks", "[]"));
        } catch (Exception e) {
            return;
        }
        if (queue.length() == 0) return;
        JSONArray left = new JSONArray();
        for (int i = 0; i < queue.length(); i++) {
            JSONObject a = queue.optJSONObject(i);
            if (a == null) continue;
            try {
                Net.Res r = Net.postJson(DELIVERED_URL, a.toString(), null);
                // 4xx: a bad or stale receipt — nothing to retry.
                if (r.code >= 500) left.put(a);
            } catch (Exception e) {
                left.put(a);
            }
        }
        // Keep at most the latest 50 waiting.
        JSONArray trimmed = new JSONArray();
        for (int i = Math.max(0, left.length() - 50); i < left.length(); i++) trimmed.put(left.opt(i));
        p.edit().putString("acks", trimmed.toString()).apply();
    }

    private static String val(String s, String d) {
        return s == null || s.isEmpty() ? d : s;
    }
}
