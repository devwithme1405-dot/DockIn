package com.dockin.student;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Shader;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;
import java.util.Locale;

/**
 * The widgets in the new look: plain colour, big figures, no emoji, no leather.
 * Used only when the summary says {@code "ui": "campus"} — which the web writes
 * only on a preview build whose owner switched the new look on. Everybody
 * else's widgets never come here.
 *
 * One layout per widget; light and dark are colours set here, not a second file.
 */
final class CampusWidgets {

    private CampusWidgets() {}

    static boolean on(JSONObject d) {
        return "campus".equals(d.optString("ui"));
    }

    // ---------------------------------------------------------------- colours

    /**
     * Each widget has a colour of its own, so they are told apart across the
     * room; the ink is whatever reads on it.
     */
    static final class Look {
        final int bg, ink, muted, line, safe, warn, danger, run, orange;

        private Look(int bg, boolean onDark) {
            this.bg = bg;
            ink = onDark ? 0xFFFFFFFF : 0xFF15171C;
            muted = onDark ? 0xCCFFFFFF : 0xB315171C;
            line = onDark ? 0x2EFFFFFF : 0x2415171C;
            safe = onDark ? 0xFF8FE3BA : 0xFF14603F;
            warn = onDark ? 0xFFFFD27A : 0xFF6B4300;
            danger = onDark ? 0xFFFFA99E : 0xFFA3230F;
            run = onDark ? 0xFFFFFFFF : 0xFF2467AB;
            orange = 0xFFFFA061;
        }

        static Look of(Context c, JSONObject d, int light, boolean lightIsDeep, int dark) {
            return Widgets.dark(c, d) ? new Look(dark, true) : new Look(light, lightIsDeep);
        }

        int tone(String t) {
            return "danger".equals(t) ? danger : "warn".equals(t) ? warn : "safe".equals(t) ? safe : ink;
        }
    }

    private static RemoteViews start(Context c, int layout, int bg) {
        RemoteViews v = new RemoteViews(c.getPackageName(), layout);
        v.setInt(R.id.w_bg, "setColorFilter", bg);
        return v;
    }

    private static void say(RemoteViews v, int id, String s, int color) {
        Widgets.text(v, id, s);
        v.setTextColor(id, color);
    }

    private static void show(RemoteViews v, int id, boolean on) {
        v.setViewVisibility(id, on ? View.VISIBLE : View.GONE);
    }

    /** "14:15" → "2:15", for lists where the day makes the half plain. */
    static String bare(String hm) {
        String s = Widgets.clock(hm);
        int sp = s.indexOf(' ');
        return sp > 0 ? s.substring(0, sp) : s;
    }

    /** "2:15 PM". */
    static String clock(String hm) {
        return Widgets.clock(hm).toUpperCase(Locale.ROOT);
    }

    private static String plural(int n, String one, String many) {
        return n + " " + (n == 1 ? one : many);
    }

    /** "Tomorrow", "Mon 4 Jan". */
    static String dayName(String date) {
        if (Widgets.tomorrow().equals(date)) return "Tomorrow";
        try {
            Calendar k = Calendar.getInstance();
            k.clear();
            k.set(Integer.parseInt(date.substring(0, 4)), Integer.parseInt(date.substring(5, 7)) - 1, Integer.parseInt(date.substring(8, 10)));
            return Widgets.DAYS[k.get(Calendar.DAY_OF_WEEK) - 1] + " " + k.get(Calendar.DAY_OF_MONTH) + " " + Widgets.MONTHS[k.get(Calendar.MONTH)];
        } catch (RuntimeException e) {
            return date;
        }
    }

    // ---------------------------------------------------------------- drawings

    /** Sharp enough on any phone, small enough for the home screen to take. */
    private static float scale(Context c) {
        return Math.min(2.6f, Widgets.density(c));
    }

    private static Bitmap blank(float w, float h, float s) {
        return Bitmap.createBitmap(Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s)), Bitmap.Config.ARGB_8888);
    }

    private static void pill(Canvas k, float l, float t, float r, float b, float round, int color) {
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setColor(color);
        k.drawRoundRect(new RectF(l, t, r, b), round, round, p);
    }

    /** How far along, with a mark where the target is (a negative target draws none). */
    static Bitmap gauge(Context c, float wDp, double pct, int target, int fill, int track, int mark) {
        float s = scale(c), h = 14;
        Bitmap out = blank(wDp, h, s);
        Canvas k = new Canvas(out);
        k.scale(s, s);
        pill(k, 0, 3, wDp, 11, 4, track);
        float w = (float) (wDp * Math.max(0, Math.min(100, pct)) / 100);
        if (w > 0) pill(k, 0, 3, Math.max(8, w), 11, 4, fill);
        if (target >= 0) {
            float x = Math.min(wDp - 1.5f, wDp * target / 100f);
            pill(k, x - 1.25f, 0, x + 1.25f, 14, 1.25f, mark);
        }
        return out;
    }

    /** The day to scale, as on the Today page: classes on the rail, meals under it, and where you are. */
    static Bitmap ruler(Context c, Look l, float wDp, JSONArray classes, JSONArray meals) {
        float s = scale(c), h = 30;
        int from = 480, to = 1080;
        for (int pass = 0; pass < 2; pass++) {
            JSONArray a = pass == 0 ? classes : meals;
            for (int i = 0; a != null && i < a.length(); i++) {
                JSONObject x = a.optJSONObject(i);
                if (x == null || x.optString("from").length() < 5) continue;
                from = Math.min(from, Widgets.minutes(x.optString("from")));
                to = Math.max(to, Widgets.minutes(x.optString("to")));
            }
        }
        float per = wDp / Math.max(1, to - from);
        int now = Widgets.minutes(Widgets.nowHm());
        Bitmap out = blank(wDp, h, s);
        Canvas k = new Canvas(out);
        k.scale(s, s);
        pill(k, 0, 2, wDp, 28, 8, l.line);
        for (int i = 0; i < classes.length(); i++) {
            JSONObject x = classes.optJSONObject(i);
            int a = Widgets.minutes(x.optString("from")), b = Widgets.minutes(x.optString("to"));
            pill(k, (a - from) * per, 5, Math.max((a - from) * per + 4, (b - from) * per - 1.5f), 18, 3.5f, b <= now ? fade(l.run) : l.run);
        }
        for (int i = 0; meals != null && i < meals.length(); i++) {
            JSONObject x = meals.optJSONObject(i);
            if (x == null || x.optString("from").length() < 5) continue;
            int a = Widgets.minutes(x.optString("from")), b = Widgets.minutes(x.optString("to"));
            pill(k, (a - from) * per, 21, (b - from) * per - 1.5f, 25, 2, b <= now ? fade(l.orange) : l.orange);
        }
        if (now > from && now < to) pill(k, (now - from) * per - 1.5f, 0, (now - from) * per + 1.5f, 30, 1.5f, 0xFFFFD56B);
        return out;
    }

    private static int fade(int color) {
        return (color & 0x00FFFFFF) | 0x66000000;
    }

    /** The sky over campus by the minute: the same keys as src/lib/campus/sky.ts (minute, top, low, far). */
    private static final int[][] SKY = {
            {0, 0x081431, 0x183a60, 0x0d2242}, {300, 0x0b1b3f, 0x2d5078, 0x14294d}, {360, 0xf09a7a, 0xffd9b0, 0x9b6a63},
            {420, 0xffc48a, 0xffeccb, 0xc98f6b}, {478, 0xffdcb8, 0xfff3df, 0xb9a593}, {502, 0xb9e0fa, 0xe8f6ff, 0x93aebf},
            {540, 0x6fc3ff, 0xd9f1ff, 0x7fa9c4}, {780, 0x45adff, 0xc9eaff, 0x7fb0d0}, {990, 0x74bdfb, 0xffe6b0, 0x8f9fb0},
            {1030, 0xb9dcf5, 0xffe9c2, 0x9a9a9c}, {1052, 0xffcf9e, 0xffe6b4, 0xa87f6c}, {1080, 0xff9d52, 0xffd98f, 0xa8604a},
            {1140, 0xf2644c, 0xffb765, 0x7d3f49}, {1168, 0xa8444c, 0xee9a6c, 0x5c3340}, {1205, 0x14306b, 0x3f7299, 0x1b3763},
            {1440, 0x081431, 0x183a60, 0x0d2242},
    };

    /** {top, low, far} at a minute of the day, opaque. */
    static int[] sky(int minute) {
        int t = Math.max(0, Math.min(1439, minute)), i = 1;
        while (SKY[i][0] <= t) i++;
        float f = (t - SKY[i - 1][0]) / (float) (SKY[i][0] - SKY[i - 1][0]);
        int[] out = new int[3];
        for (int n = 0; n < 3; n++) out[n] = mix(SKY[i - 1][n + 1], SKY[i][n + 1], f);
        return out;
    }

    private static int mix(int a, int b, float f) {
        int out = 0xFF;
        for (int sh = 16; sh >= 0; sh -= 8) {
            int x = (a >> sh) & 255, y = (b >> sh) & 255;
            out = (out << 8) | Math.round(x + (y - x) * f);
        }
        return out;
    }

    private static double light(int color) {
        double sum = 0;
        double[] w = {0.2126, 0.7152, 0.0722};
        for (int n = 0; n < 3; n++) {
            double v = ((color >> (16 - 8 * n)) & 255) / 255.0;
            sum += w[n] * (v <= 0.04 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
        }
        return sum;
    }

    /** Text that reads on that sky. */
    static int onSky(int[] sky) {
        return light(sky[0]) > 0.17 ? 0xFF15171C : 0xFFFFFFFF;
    }

    /** Roofs as {left, right, top}, in 390ths of the width and points from the ground up. */
    private static final int[][] FAR = {{0, 44, 60}, {44, 74, 44}, {74, 126, 52}, {126, 164, 61}, {164, 190, 47}, {190, 226, 66}, {226, 249, 82}, {249, 300, 42}, {300, 364, 56}, {364, 390, 44}};
    private static final int[][] NEAR = {{0, 84, 36}, {84, 124, 24}, {124, 212, 32}, {212, 258, 18}, {258, 288, 38}, {288, 324, 44}, {324, 352, 26}, {352, 390, 30}};

    static Bitmap skyline(Context c, int[] sky, float w, float h) {
        float s = Math.min(2f, scale(c));
        Bitmap out = blank(w, h, s);
        Canvas k = new Canvas(out);
        k.scale(s, s);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setShader(new LinearGradient(0, 0, 0, h, sky[0], sky[1], Shader.TileMode.CLAMP));
        RectF all = new RectF(0, 0, w, h);
        Path clip = new Path();
        clip.addRoundRect(all, 24, 24, Path.Direction.CW);
        k.clipPath(clip);
        k.drawRect(all, p);
        float x = w / 390f, up = Math.min(1f, h / 190f);
        for (int layer = 0; layer < 2; layer++) {
            Paint r = new Paint(Paint.ANTI_ALIAS_FLAG);
            r.setColor((sky[2] & 0x00FFFFFF) | (layer == 0 ? 0x42000000 : 0x80000000));
            Path roofs = new Path();
            roofs.moveTo(0, h);
            for (int[] b : layer == 0 ? FAR : NEAR) {
                roofs.lineTo(b[0] * x, h - b[2] * up);
                if (b[2] == 82) roofs.lineTo((b[0] + b[1]) / 2f * x, h - 94 * up); // the clock tower
                roofs.lineTo(b[1] * x, h - b[2] * up);
            }
            roofs.lineTo(w, h);
            roofs.close();
            k.drawPath(roofs, r);
        }
        return out;
    }

    // ---------------------------------------------------------------- attendance

    static RemoteViews attendance(Context c, JSONObject d, int w, int h) {
        JSONObject a = d.optJSONObject("att");
        // Green while it is fine, red once it is under the target.
        boolean low = a != null && "danger".equals(a.optString("tone"));
        Look l = Look.of(c, d, low ? 0xFF9C2F20 : 0xFF1C6B4A, true, low ? 0xFF4A1D16 : 0xFF123D2B);
        RemoteViews v = start(c, R.layout.cw_attendance, l.bg);
        v.setOnClickPendingIntent(R.id.w_root, Widgets.open(c, "/attendance", 101));
        double pct = a == null ? 0 : a.optDouble("pct", 0);
        int target = a == null ? 75 : a.optInt("target", 75);
        say(v, R.id.w_label, "Attendance", l.ink);
        say(v, R.id.w_hsub, a == null || w < 130 || (w < 230 && !a.optString("sem").startsWith("Sem")) ? "" : a.optString("sem"), l.muted);
        show(v, R.id.w_head, h >= 100);
        say(v, R.id.w_big, Math.round(pct) + "%", l.ink);
        v.setTextViewTextSize(R.id.w_big, TypedValue.COMPLEX_UNIT_SP, h >= 150 ? 42 : 32);
        v.setImageViewBitmap(R.id.w_gauge, gauge(c, Math.max(60, w - 32), pct, target, 0xFFFFFFFF, 0x40FFFFFF, l.orange));
        show(v, R.id.w_gauge, h >= 120);
        v.setInt(R.id.w_sub, "setMaxLines", h < 135 ? 1 : 2);
        say(v, R.id.w_sub, a == null ? "Open DockIn to set this up" : a.optString("line"), l.ink);

        v.removeAllViews(R.id.w_rows);
        JSONArray subs = a == null ? null : a.optJSONArray("subjects");
        int fit = Math.max(0, Math.min(3, (h - 168) / 21));
        int n = 0;
        for (int i = 0; subs != null && i < subs.length() && n < fit; i++) {
            JSONObject s = subs.optJSONObject(i);
            if (s == null) continue;
            RemoteViews r = new RemoteViews(c.getPackageName(), R.layout.cw_subject);
            say(r, R.id.w_name, s.optString("name"), l.ink);
            say(r, R.id.w_sub, Math.round(s.optDouble("pct")) + "%", l.tone(s.optString("tone")));
            v.addView(R.id.w_rows, r);
            n++;
        }
        show(v, R.id.w_rows, n > 0);
        return v;
    }

    // ---------------------------------------------------------------- next class

    static RemoteViews nextClass(Context c, JSONObject d, int w, int h) {
        int[] sky = sky(Widgets.minutes(Widgets.nowHm()));
        int ink = onSky(sky);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.cw_next);
        v.setImageViewBitmap(R.id.w_bg, skyline(c, sky, w, h));
        v.setOnClickPendingIntent(R.id.w_root, Widgets.open(c, "/timetable", 102));
        JSONArray next = Widgets.upcoming(d);
        JSONObject k = next.optJSONObject(0);
        show(v, R.id.w_gauge, false);
        v.setInt(R.id.w_when, "setMaxLines", h < 135 ? 1 : 2);
        v.setInt(R.id.w_name, "setMaxLines", h < 135 ? 1 : 2);
        if (k == null) {
            String off = d.optString("break", "");
            say(v, R.id.w_hsub, Widgets.todayLabel(), ink);
            say(v, R.id.w_name, off.isEmpty() ? "No classes ahead" : "Semester break", ink);
            v.setTextViewTextSize(R.id.w_name, TypedValue.COMPLEX_UNIT_SP, w < 200 ? 18 : 23);
            say(v, R.id.w_when, off.isEmpty() ? "Your timetable is clear" : off, ink);
            say(v, R.id.w_then, "", ink);
            return v;
        }
        String today = Widgets.today(), now = Widgets.nowHm(), date = k.optString("date");
        boolean isToday = today.equals(date);
        String from = k.optString("from"), to = k.optString("to");
        boolean on = isToday && from.compareTo(now) <= 0;
        String room = k.optString("room").trim(), name = k.optString("name", "Class");
        say(v, R.id.w_hsub, on ? (w < 140 ? "Till " : "On now, till ") + (w < 200 ? bare(to) : clock(to)) : isToday ? "Next, " + clock(from) : dayName(date) + ", " + clock(from), ink);
        // Where to go is the thing you look for; without a room, what it is.
        say(v, R.id.w_name, room.isEmpty() ? name : room, ink);
        v.setTextViewTextSize(R.id.w_name, TypedValue.COMPLEX_UNIT_SP, room.isEmpty() ? 20 : w < 140 ? 16 : h < 110 ? 22 : 28);
        say(v, R.id.w_when, room.isEmpty() ? "" : name, ink);
        if (on && h >= 118) {
            int a = Widgets.minutes(from), b = Widgets.minutes(to);
            float bar = Math.max(60, w - 32);
            v.setImageViewBitmap(R.id.w_gauge, gauge(c, bar, 100.0 * (Widgets.minutes(now) - a) / Math.max(1, b - a), -1, ink, (ink & 0x00FFFFFF) | 0x38000000, ink));
            show(v, R.id.w_gauge, true);
        }
        JSONObject then = next.optJSONObject(1);
        boolean more = then != null && date.equals(then.optString("date")) && h >= 135;
        say(v, R.id.w_then, more ? "Then " + bare(then.optString("from")) + ", " + then.optString("name") : "", ink);
        return v;
    }

    // ---------------------------------------------------------------- today

    static RemoteViews today(Context c, JSONObject d, int w, int h) {
        Look l = Look.of(c, d, 0xFF1D4E89, true, 0xFF132F50);
        RemoteViews v = start(c, R.layout.cw_list, l.bg);
        v.setOnClickPendingIntent(R.id.w_root, Widgets.open(c, "/timetable", 103));
        JSONArray all = d.optJSONArray("classes"), mine = new JSONArray(), ahead = new JSONArray();
        String today = Widgets.today(), now = Widgets.nowHm(), end = "";
        for (int i = 0; all != null && i < all.length(); i++) {
            JSONObject k = all.optJSONObject(i);
            if (k == null || !today.equals(k.optString("date"))) continue;
            mine.put(k);
            if (k.optString("to").compareTo(end) > 0) end = k.optString("to");
            if (k.optString("to").compareTo(now) > 0) ahead.put(k);
        }
        JSONObject mess = d.optJSONObject("mess");
        JSONArray meals = mess != null && today.equals(mess.optString("date")) ? mess.optJSONArray("meals") : null;
        boolean none = mine.length() == 0, over = !none && ahead.length() == 0;
        say(v, R.id.w_label, none ? "No classes today" : over ? "Classes are done" : w < 230 ? plural(ahead.length(), "class", "classes") + " left" : plural(ahead.length(), "class", "classes") + " left, done by " + bare(end), l.ink);
        say(v, R.id.w_hsub, w >= 280 ? Widgets.todayLabel() : "", l.muted);
        boolean rail = h >= 120 && !none;
        show(v, R.id.w_gauge, rail);
        if (rail) v.setImageViewBitmap(R.id.w_gauge, ruler(c, l, Math.max(100, w - 32), mine, meals));

        v.removeAllViews(R.id.w_rows);
        int fit = Math.max(1, Math.min(7, (h - 32 - 24 - (rail ? 40 : 0)) / 28));
        for (int i = 0; i < ahead.length() && i < fit; i++) {
            JSONObject k = ahead.optJSONObject(i);
            boolean on = k.optString("from").compareTo(now) <= 0;
            RemoteViews r = new RemoteViews(c.getPackageName(), R.layout.cw_row);
            say(r, R.id.w_when, bare(k.optString("from")), l.ink);
            r.setInt(R.id.w_bar, "setColorFilter", on ? l.orange : l.line);
            say(r, R.id.w_name, k.optString("name", "Class"), l.ink);
            say(r, R.id.w_sub, w >= 230 ? k.optString("room") : "", l.muted);
            v.addView(R.id.w_rows, r);
        }
        String off = d.optString("break", "");
        JSONObject next = Widgets.upcoming(d).optJSONObject(0);
        String then = !off.isEmpty() ? off : next == null ? "Nothing on your timetable" : dayName(next.optString("date")) + " starts at " + clock(next.optString("from"));
        say(v, R.id.w_empty, none || over ? then : "", l.muted);
        return v;
    }

    // ---------------------------------------------------------------- tasks

    static RemoteViews tasks(Context c, JSONObject d, int w, int h) {
        Look l = Look.of(c, d, 0xFFFFD56B, false, 0xFF453610);
        RemoteViews v = start(c, R.layout.cw_list, l.bg);
        v.setOnClickPendingIntent(R.id.w_root, Widgets.open(c, "/tasks", 104));
        show(v, R.id.w_gauge, false);
        JSONObject t = d.optJSONObject("tasks");
        JSONArray list = t == null ? null : t.optJSONArray("list");
        int pending = t == null ? 0 : t.optInt("pending"), late = 0, n = 0;
        int fit = Math.max(1, Math.min(5, (h - 32 - 22) / 28));
        v.removeAllViews(R.id.w_rows);
        for (int i = 0; list != null && i < list.length(); i++) {
            JSONObject k = list.optJSONObject(i);
            if (k == null) continue;
            String date = k.isNull("date") ? "" : k.optString("date");
            int days = date.isEmpty() ? 99 : Widgets.daysBetween(Widgets.today(), date);
            if (days < 0) late++;
            if (n >= fit) continue;
            int color = days < 0 ? l.danger : days <= 1 ? l.warn : l.muted;
            String time = k.isNull("time") ? "" : clock(k.optString("time"));
            String due = date.isEmpty() ? "" : days < 0 ? plural(-days, "day", "days") + " late" : days == 0 ? (time.isEmpty() ? "Today" : time) : dayName(date);
            RemoteViews r = new RemoteViews(c.getPackageName(), R.layout.cw_row);
            show(r, R.id.w_when, false);
            r.setInt(R.id.w_bar, "setColorFilter", days <= 1 ? color : l.line);
            say(r, R.id.w_name, k.optString("title"), l.ink);
            say(r, R.id.w_sub, w < 230 ? "" : due, color); // narrow: the bar's colour says it
            v.addView(R.id.w_rows, r);
            n++;
        }
        say(v, R.id.w_label, pending == 0 || w < 230 ? "Tasks" : plural(pending, "task", "tasks") + " to do", l.ink);
        say(v, R.id.w_hsub, late > 0 ? late + (w < 230 ? " late" : " overdue") : "", l.danger);
        say(v, R.id.w_empty, n == 0 ? "Nothing pending" : "", l.muted);
        return v;
    }

    // ---------------------------------------------------------------- mess

    static RemoteViews mess(Context c, JSONObject d, int w, int h) {
        Look l = Look.of(c, d, 0xFFFF9B5E, false, 0xFF55290F);
        int warm = l.ink;
        RemoteViews v = start(c, R.layout.cw_mess, l.bg);
        v.setOnClickPendingIntent(R.id.w_root, Widgets.open(c, "/cafeteria", 105));
        JSONObject mess = d.optJSONObject("mess");
        JSONArray meals = mess == null || !Widgets.today().equals(mess.optString("date")) ? null : mess.optJSONArray("meals");
        String now = Widgets.nowHm();
        int at = -1;
        for (int i = 0; meals != null && i < meals.length() && at < 0; i++) {
            JSONObject m = meals.optJSONObject(i);
            if (m != null && m.optString("to", "23:59").compareTo(now) > 0) at = i;
        }
        if (at < 0) {
            boolean closed = meals != null && meals.length() > 0;
            say(v, R.id.w_hsub, "Mess", warm);
            say(v, R.id.w_name, closed ? "Closed for today" : "Menu not loaded", l.ink);
            say(v, R.id.w_items, closed ? "Breakfast is next" : "Open Mess in DockIn once", l.muted);
            say(v, R.id.w_next, "", l.muted);
            return v;
        }
        JSONObject m = meals.optJSONObject(at);
        String from = m.optString("from", ""), to = m.optString("to", "");
        boolean serving = from.isEmpty() || from.compareTo(now) <= 0;
        say(v, R.id.w_hsub, m.optString("meal", "Meal") + (serving ? (to.isEmpty() ? "" : " till " + clock(to)) : " at " + clock(from)), warm);
        String first = "";
        StringBuilder rest = new StringBuilder();
        for (String line : m.optString("items").split("\n")) {
            String x = line.replaceAll("^[\"']|[\"']$", "").trim();
            if (x.isEmpty()) continue;
            if (first.isEmpty()) first = x;
            else rest.append(rest.length() > 0 ? ", " : "").append(x);
        }
        say(v, R.id.w_name, first.isEmpty() ? "No menu posted" : first, l.ink);
        say(v, R.id.w_items, h < 115 ? "" : rest.toString(), l.ink);
        v.setInt(R.id.w_items, "setMaxLines", Math.max(1, (h - 32 - 18 - 32 - (h >= 135 ? 24 : 0)) / 19));
        JSONObject after = meals.optJSONObject(at + 1);
        say(v, R.id.w_next, after != null && h >= 135 ? after.optString("meal") + (after.optString("from").isEmpty() ? "" : " at " + clock(after.optString("from"))) : "", l.muted);
        return v;
    }

    // ---------------------------------------------------------------- mess pass

    static RemoteViews messPass(Context c, JSONObject d, int w, int h) {
        // Wide: the QR keeps to its corner and the words stand beside it.
        boolean wide = w >= 230;
        RemoteViews v = start(c, wide ? R.layout.cw_pass_wide : R.layout.cw_pass, Widgets.dark(c, d) ? 0xFF123D3A : 0xFF0F4D49);
        Intent open = new Intent(c, PassActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
        v.setOnClickPendingIntent(R.id.w_root, PendingIntent.getActivity(c, 106, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        Bitmap qr = d.isNull("pass") ? null : Widgets.image(d.optString("pass"));
        show(v, R.id.w_qr, qr != null);
        if (qr != null) {
            int side = Math.round(120 * Widgets.density(c));
            v.setImageViewBitmap(R.id.w_qr, Bitmap.createScaledBitmap(qr, side, side, false));
        }
        say(v, R.id.w_empty, qr == null ? "Open Mess in DockIn once to add your pass" : wide ? "Tap to show it at the counter" : "", wide && qr != null ? 0xFFC5DEDB : 0xFFFFFFFF);
        say(v, R.id.w_label, wide || (h >= 120 && qr != null) ? "Mess pass" : "", 0xFFFFFFFF);
        return v;
    }

    // ---------------------------------------------------------------- friends

    static RemoteViews friends(Context c, JSONObject d, int w, int h) {
        Look l = Look.of(c, d, 0xFFFFC2CC, false, 0xFF4A1F2A);
        RemoteViews v = start(c, R.layout.cw_list, l.bg);
        v.setOnClickPendingIntent(R.id.w_root, Widgets.open(c, "/circle", 107));
        show(v, R.id.w_gauge, false);
        JSONObject f = d.optJSONObject("friends");
        JSONArray chats = f == null ? null : f.optJSONArray("chats");
        int unread = f == null ? 0 : f.optInt("unread");
        say(v, R.id.w_label, "Friends", l.ink);
        // Who is free is worked out in the app; an old answer is worse than none.
        String free = f == null || Math.abs(System.currentTimeMillis() - d.optLong("at")) > 45 * 60_000L ? "" : f.optString("free", "");
        say(v, R.id.w_hsub, unread > 0 ? unread + " unread" : "", l.danger);
        boolean showFree = !free.isEmpty() && h >= 130;
        int fit = Math.max(1, Math.min(3, (h - 32 - 22 - (showFree ? 22 : 0)) / 46));
        int n = 0;
        v.removeAllViews(R.id.w_rows);
        for (int i = 0; chats != null && i < chats.length() && n < fit; i++) {
            JSONObject k = chats.optJSONObject(i);
            if (k == null) continue;
            int un = k.optInt("unread");
            RemoteViews r = new RemoteViews(c.getPackageName(), R.layout.cw_chat);
            r.setImageViewBitmap(R.id.w_ring, Widgets.avatar(c, k.optString("name"), k.isNull("photo") ? null : k.optString("photo", null)));
            say(r, R.id.w_name, k.optString("name"), l.ink);
            say(r, R.id.w_when, w < 230 ? "" : Widgets.ago(k.optLong("at")).toUpperCase(Locale.ROOT).replace("YESTERDAY", "Yesterday"), un > 0 ? l.ink : l.muted);
            say(r, R.id.w_items, k.optString("last"), un > 0 ? l.ink : l.muted);
            Widgets.text(r, R.id.w_chip, un > 0 ? (un > 99 ? "99+" : String.valueOf(un)) : null);
            r.setOnClickPendingIntent(R.id.w_row, Widgets.open(c, "/circle?chat=" + android.net.Uri.encode(k.optString("thread")), 170 + n));
            v.addView(R.id.w_rows, r);
            n++;
        }
        say(v, R.id.w_empty, n == 0 ? (f == null ? "Sign in to Friends in DockIn" : "No chats yet") : showFree ? free : "", n == 0 ? l.muted : l.ink);
        return v;
    }
}
