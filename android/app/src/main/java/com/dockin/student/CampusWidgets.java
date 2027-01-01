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
 * The widgets in the new look: a small picture of its own on each, big figures, no emoji, no leather.
 * Used only when the summary says {@code "ui": "campus"} — which the web writes
 * only on a preview build whose owner switched the new look on. Everybody
 * else's widgets never come here.
 *
 * One layout per widget; light and dark are colours set here, not a second file.
 */
final class CampusWidgets {

    private CampusWidgets() {}

    static boolean on(JSONObject d) {
        // A widget put out before DockIn was ever opened has no summary yet: the preview build knows its look anyway.
        return com.dockin.student.Look.NEW || "campus".equals(d.optString("ui"));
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

    private static RemoteViews start(Context c, int layout, Bitmap paper) {
        RemoteViews v = new RemoteViews(c.getPackageName(), layout);
        v.setImageViewBitmap(R.id.w_bg, paper);
        return v;
    }

    /** What a widget is painted on: a rounded sheet with a soft run of colour, and pictures on it. */
    static final class Sheet {
        final Bitmap out;
        final Canvas k;
        final float w, h;
        private final Context c;

        Sheet(Context c, float w, float h, int top, int bottom) {
            this.c = c;
            this.w = w;
            this.h = h;
            float s = Math.min(2f, Widgets.density(c));
            out = blank(w, h, s);
            k = new Canvas(out);
            k.scale(s, s);
            Path clip = new Path();
            clip.addRoundRect(new RectF(0, 0, w, h), 24, 24, Path.Direction.CW);
            k.clipPath(clip);
            shade(0, h, top, bottom);
        }

        /** A band across the sheet, from one colour into another. */
        void shade(float from, float to, int a, int b) {
            Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
            p.setShader(new LinearGradient(0, from, 0, to, a, b, Shader.TileMode.CLAMP));
            k.drawRect(new RectF(0, from, w, to), p);
        }

        void circle(float x, float y, float r, int color) {
            Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
            p.setColor(color);
            k.drawCircle(x, y, r, p);
        }

        /** A picture with its left, top and width; its height follows. Nothing at all when this build has no pictures. */
        boolean put(String name, float left, float top, float width) {
            Bitmap b = art(c, name);
            if (b == null) return false;
            k.drawBitmap(b, null, new RectF(left, top, left + width, top + width * b.getHeight() / b.getWidth()), new Paint(Paint.FILTER_BITMAP_FLAG));
            return true;
        }
    }

    /** One of the app's own pictures, from the screens packed in the APK (see Bundled). */
    static Bitmap art(Context c, String name) {
        try (java.io.InputStream in = c.getAssets().open("web/" + name + ".webp")) {
            return android.graphics.BitmapFactory.decodeStream(in);
        } catch (Exception | OutOfMemoryError e) {
            return null; // the widget is then plain colour, and just as readable
        }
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

    /** The ring of the Attendance page: how much of it is full, where the target is, the figure in it. */
    static Bitmap ring(Context c, double pct, int target, int mark) {
        float s = Math.min(2f, Widgets.density(c)), d = 132, line = 17;
        Bitmap out = blank(d, d, s);
        Canvas k = new Canvas(out);
        k.scale(s, s);
        RectF box = new RectF(line / 2 + 3, line / 2 + 3, d - line / 2 - 3, d - line / 2 - 3);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeCap(Paint.Cap.ROUND);
        p.setStrokeWidth(line);
        p.setColor(0x38FFFFFF);
        k.drawArc(box, 0, 360, false, p);
        p.setColor(0xFFFFFFFF);
        float sweep = (float) Math.max(0, Math.min(100, pct)) * 3.6f;
        if (sweep > 0) k.drawArc(box, -90, sweep, false, p);
        double a = Math.toRadians(-90 + target * 3.6);
        float r = (d - line) / 2 - 3, m = d / 2;
        p.setStrokeWidth(5);
        p.setColor(mark);
        k.drawLine((float) (m + (r - 10) * Math.cos(a)), (float) (m + (r - 10) * Math.sin(a)), (float) (m + (r + 10) * Math.cos(a)), (float) (m + (r + 10) * Math.sin(a)), p);
        Paint t = new Paint(Paint.ANTI_ALIAS_FLAG);
        t.setColor(0xFFFFFFFF);
        t.setTextAlign(Paint.Align.CENTER);
        t.setTypeface(android.graphics.Typeface.create(android.graphics.Typeface.DEFAULT, android.graphics.Typeface.BOLD));
        t.setTextSize(35);
        Paint.FontMetrics f = t.getFontMetrics();
        k.drawText(Math.round(pct) + "%", m, m - (f.ascent + f.descent) / 2, t);
        return out;
    }

    /** Campus as it looks at this minute, seen from Zero Point: the sky above, room for words in it. */
    private static Bitmap campusNow(Context c, int[] sky, float w, float h) {
        int t = Widgets.minutes(Widgets.nowHm());
        // The same hours as moodAt() in src/lib/campus/season.ts.
        String mood = t < 355 || t >= 1175 ? "night" : t < 455 || t >= 1042 ? "dusk" : "day";
        Calendar k = Calendar.getInstance();
        int day = (k.get(Calendar.MONTH) + 1) * 100 + k.get(Calendar.DAY_OF_MONTH);
        String snow = day >= SNOW_FROM || day <= SNOW_TO ? "-snow" : "";
        Sheet p = new Sheet(c, w, h, sky[0], sky[1]);
        // Wide enough to show both buildings; on a flat widget only their top half comes up from below.
        float pw = Math.max(w * 1.08f, h * 1.12f), ph = pw * 0.6f;
        if (!p.put("cp-home-" + mood + snow, (w - pw) / 2, Math.max(h * (h < 135 ? 0.62f : 0.4f), h - ph * 0.86f), pw)) return skyline(c, sky, w, h);
        return p.out;
    }
    private static final int SNOW_FROM = 1224, SNOW_TO = 105;

    /** A small picture in the corner the list leaves free, never under the words. */
    private static void corner(Sheet p, String pic, float used) {
        float free = p.h - used;
        if (free < 46) return;
        float size = Math.min(118, free + 14);
        p.put(pic, p.w - size - 6, p.h - size - 2, size);
    }

    // ---------------------------------------------------------------- attendance

    static RemoteViews attendance(Context c, JSONObject d, int w, int h) {
        JSONObject a = d.optJSONObject("att");
        // Green while it is fine, red once it is under the target.
        boolean low = a != null && "danger".equals(a.optString("tone")), dark = Widgets.dark(c, d);
        Look l = Look.of(c, d, 0, true, 0);
        Sheet p = low ? new Sheet(c, w, h, dark ? 0xFF5A2219 : 0xFFB23A28, dark ? 0xFF3C1510 : 0xFF8E2718) : new Sheet(c, w, h, dark ? 0xFF175038 : 0xFF21795A, dark ? 0xFF0E3123 : 0xFF145A40);
        p.circle(w * 0.96f, h * 0.02f, Math.min(w, h) * 0.42f, 0x14FFFFFF);
        p.circle(w * 0.02f, h * 1.02f, Math.min(w, h) * 0.34f, 0x12FFFFFF);
        boolean wide = w >= 230 || h < 130;
        RemoteViews v = start(c, wide ? R.layout.cw_attendance_wide : R.layout.cw_attendance, p.out);
        v.setOnClickPendingIntent(R.id.w_root, Widgets.open(c, "/attendance", 101));
        double pct = a == null ? 0 : a.optDouble("pct", 0);
        int target = a == null ? 75 : a.optInt("target", 75);
        v.setImageViewBitmap(R.id.w_ring, ring(c, pct, target, 0xFFFFB45E));
        boolean tiny = wide && w < 230;
        say(v, R.id.w_label, tiny ? "" : "Attendance", l.ink);
        say(v, R.id.w_hsub, a == null || tiny || (w < 230 && !a.optString("sem").startsWith("Sem")) ? "" : a.optString("sem"), l.muted);
        v.setInt(R.id.w_sub, "setMaxLines", h < 135 && !tiny ? 2 : 3);
        v.setTextViewTextSize(R.id.w_sub, TypedValue.COMPLEX_UNIT_SP, tiny || !wide ? 14 : 17);
        say(v, R.id.w_sub, a == null ? "Open DockIn to set this up" : a.optString("line"), l.ink);

        v.removeAllViews(R.id.w_rows);
        JSONArray subs = a == null ? null : a.optJSONArray("subjects");
        int fit = Math.max(0, Math.min(3, wide ? (h - 32 - 18 - 46) / 24 : (h - 210) / 24));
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
        JSONArray next = Widgets.upcoming(d);
        JSONObject k = next.optJSONObject(0);
        // While a class is on, and in the hour before it, the lecture hall; otherwise the campus outside.
        int until = k == null || !Widgets.today().equals(k.optString("date")) ? 9999 : Widgets.minutes(k.optString("from")) - Widgets.minutes(Widgets.nowHm());
        Bitmap inside = until <= 60 ? hall(c, w, h, until <= 0) : null;
        int ink = inside != null ? 0xFF15171C : onSky(sky);
        RemoteViews v = start(c, R.layout.cw_next, inside != null ? inside : campusNow(c, sky, w, h));
        v.setOnClickPendingIntent(R.id.w_root, Widgets.open(c, "/timetable", 102));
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
        if (on && h >= 135) {
            int a = Widgets.minutes(from), b = Widgets.minutes(to);
            float bar = Math.max(60, w - 32);
            v.setImageViewBitmap(R.id.w_gauge, gauge(c, bar, 100.0 * (Widgets.minutes(now) - a) / Math.max(1, b - a), -1, ink, (ink & 0x00FFFFFF) | 0x38000000, ink));
            show(v, R.id.w_gauge, true);
        }
        JSONObject then = next.optJSONObject(1);
        boolean more = then != null && date.equals(then.optString("date")) && h >= 230;
        say(v, R.id.w_then, more ? "Then " + bare(then.optString("from")) + ", " + then.optString("name") : "", ink);
        return v;
    }

    /** The lecture hall from the back row: the wall to write on, the class below. */
    private static Bitmap hall(Context c, float w, float h, boolean full) {
        Sheet p = new Sheet(c, w, h, 0xFFF3F0EA, 0xFFE4E0D8);
        // The picture's lower half, from under its screens: that is where people sit.
        float pw = Math.max(w * 1.04f, h * 1.05f), ph = pw * 783 / 1080, top = Math.max(h - ph * 0.98f, h * (h < 135 ? 0.78f : 0.68f) - ph * 0.62f);
        if (!p.put("cp-room-" + (full ? "full" : "empty"), (w - pw) / 2, top, pw)) return null;
        float wall = top + ph * 0.55f;
        p.shade(0, wall, 0xFFF3F0EA, 0xFFEAE6DF);
        p.shade(wall, wall + ph * 0.1f, 0xFFEAE6DF, 0x00EAE6DF);
        return p.out;
    }

    // ---------------------------------------------------------------- today

    static RemoteViews today(Context c, JSONObject d, int w, int h) {
        Look l = Look.of(c, d, 0xFF1D4E89, true, 0xFF132F50);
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
        boolean rail = h >= 120 && !none;
        int fit = Math.max(1, Math.min(7, (h - 32 - 24 - (rail ? 40 : 0)) / 28));
        // Nothing left today: the campus outside instead of an empty list.
        int[] sky = sky(Widgets.minutes(now));
        Bitmap paper;
        if (none || over) {
            paper = campusNow(c, sky, w, h);
            l = new Look(sky[0], onSky(sky) == 0xFFFFFFFF);
            rail = false;
        } else {
            boolean dark = Widgets.dark(c, d);
            Sheet p = new Sheet(c, w, h, dark ? 0xFF173A63 : 0xFF2360A6, dark ? 0xFF0F2540 : 0xFF17426F);
            p.circle(w * 0.95f, h * 0.04f, Math.min(w, h) * 0.4f, 0x12FFFFFF);
            corner(p, "cp-i-book", 16 + 24 + (rail ? 40 : 0) + 28 * Math.min(fit, ahead.length()));
            paper = p.out;
        }
        RemoteViews v = start(c, R.layout.cw_list, paper);
        v.setOnClickPendingIntent(R.id.w_root, Widgets.open(c, "/timetable", 103));
        say(v, R.id.w_label, none ? "No classes today" : over ? "Classes are done" : w < 230 ? plural(ahead.length(), "class", "classes") + " left" : plural(ahead.length(), "class", "classes") + " left, done by " + bare(end), l.ink);
        say(v, R.id.w_hsub, w >= 280 ? Widgets.todayLabel() : "", l.muted);
        show(v, R.id.w_gauge, rail);
        if (rail) v.setImageViewBitmap(R.id.w_gauge, ruler(c, l, Math.max(100, w - 32), mine, meals));

        v.removeAllViews(R.id.w_rows);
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
        say(v, R.id.w_empty, none || over ? then : "", l.ink);
        return v;
    }

    // ---------------------------------------------------------------- tasks

    static RemoteViews tasks(Context c, JSONObject d, int w, int h) {
        Look l = Look.of(c, d, 0xFFFFD56B, false, 0xFF453610);
        JSONObject t = d.optJSONObject("tasks");
        JSONArray list = t == null ? null : t.optJSONArray("list");
        int pending = t == null ? 0 : t.optInt("pending"), late = 0, n = 0;
        int fit = Math.max(1, Math.min(5, (h - 32 - 22) / 28));
        boolean dark = Widgets.dark(c, d);
        Sheet p = new Sheet(c, w, h, dark ? 0xFF56430F : 0xFFFFE08A, dark ? 0xFF382B0A : 0xFFFFC94A);
        p.circle(w * 0.06f, h, Math.min(w, h) * 0.36f, dark ? 0x0FFFFFFF : 0x2EFFFFFF);
        corner(p, "cp-i-todo", 16 + 22 + (pending == 0 ? 26 : 28 * Math.min(fit, list == null ? 0 : list.length())));
        RemoteViews v = start(c, R.layout.cw_list, p.out);
        v.setOnClickPendingIntent(R.id.w_root, Widgets.open(c, "/tasks", 104));
        show(v, R.id.w_gauge, false);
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
        boolean dark = Widgets.dark(c, d), wide = w >= 230;
        Sheet p = new Sheet(c, w, h, dark ? 0xFF6B3413 : 0xFFFFB27D, dark ? 0xFF43200B : 0xFFFF8E4D);
        // The plate stands beside the words on a wide one, under them on a tall one.
        float plate = wide ? Math.min(h * 1.02f, w * 0.42f) : h >= 170 ? Math.min(w * 0.82f, h - 78f) : 0;
        if (plate > 0) {
            p.circle(wide ? w - plate * 0.45f : w * 0.62f, h - plate * 0.42f, plate * 0.56f, dark ? 0x12FFFFFF : 0x33FFFFFF);
            if (!p.put("cp-i-thali", wide ? w - plate * 0.94f : w - plate * 0.96f, h - plate * (wide ? 0.95f : 0.88f), plate)) plate = 0;
        }
        RemoteViews v = start(c, R.layout.cw_mess, p.out);
        int in = Math.round(16 * Widgets.density(c));
        v.setViewPadding(R.id.w_row, in, in, wide && plate > 0 ? Math.round(plate * 0.92f * Widgets.density(c)) : in, in);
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
            say(v, R.id.w_name, closed ? "Time over" : "Menu not loaded", l.ink);
            say(v, R.id.w_items, closed ? "Tomorrow's menu comes at 12 AM" : "Open Mess in DockIn once", l.muted);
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
        say(v, R.id.w_items, h < 115 || (!wide && plate > 0) ? "" : rest.toString(), l.ink);
        v.setInt(R.id.w_name, "setMaxLines", h < 115 || (!wide && plate > 0) ? 1 : 2);
        v.setInt(R.id.w_items, "setMaxLines", Math.max(1, (h - 32 - 18 - 32 - (h >= 135 ? 24 : 0) - (wide && first.length() > 14 ? 26 : 0)) / 19));
        JSONObject after = meals.optJSONObject(at + 1);
        say(v, R.id.w_next, after != null && h >= 135 && (wide || plate == 0) ? after.optString("meal") + (after.optString("from").isEmpty() ? "" : " at " + clock(after.optString("from"))) : "", l.muted);
        return v;
    }

    // ---------------------------------------------------------------- mess pass

    private static Bitmap passPaper(Context c, JSONObject d, int w, int h, boolean wide) {
        boolean dark = Widgets.dark(c, d);
        Sheet p = new Sheet(c, w, h, dark ? 0xFF16504B : 0xFF15706A, dark ? 0xFF0C2E2B : 0xFF0B4540);
        p.circle(w, 0, Math.min(w, h) * 0.5f, 0x12FFFFFF);
        p.circle(0, h, Math.min(w, h) * 0.38f, 0x10FFFFFF);
        // Beside the QR, under the words.
        if (wide && h >= 130) p.put("cp-i-thali", w - 104, h - 88, 98);
        return p.out;
    }

    static RemoteViews messPass(Context c, JSONObject d, int w, int h) {
        // Wide: the QR keeps to its corner and the words stand beside it.
        boolean wide = w >= 230;
        RemoteViews v = start(c, wide ? R.layout.cw_pass_wide : R.layout.cw_pass, passPaper(c, d, w, h, wide));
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
        JSONObject f = d.optJSONObject("friends");
        JSONArray chats = f == null ? null : f.optJSONArray("chats");
        int unread = f == null ? 0 : f.optInt("unread");
        // Who is free is worked out in the app; an old answer is worse than none.
        String free = f == null || Math.abs(System.currentTimeMillis() - d.optLong("at")) > 45 * 60_000L ? "" : f.optString("free", "");
        boolean showFree = !free.isEmpty() && h >= 130;
        int fit = Math.max(1, Math.min(3, (h - 32 - 22 - (showFree ? 22 : 0)) / 46));
        int n = 0;
        boolean dark = Widgets.dark(c, d);
        Sheet p = new Sheet(c, w, h, dark ? 0xFF5C2634 : 0xFFFFD6DC, dark ? 0xFF3B1721 : 0xFFFFABB9);
        p.circle(w * 0.04f, h, Math.min(w, h) * 0.36f, dark ? 0x0FFFFFFF : 0x33FFFFFF);
        corner(p, "cp-i-chat", 16 + 22 + (chats == null || chats.length() == 0 ? 26 : 46 * Math.min(fit, chats.length())) + (showFree ? 24 : 0));
        RemoteViews v = start(c, R.layout.cw_list, p.out);
        v.setOnClickPendingIntent(R.id.w_root, Widgets.open(c, "/circle", 107));
        show(v, R.id.w_gauge, false);
        say(v, R.id.w_label, "Friends", l.ink);
        say(v, R.id.w_hsub, unread > 0 ? unread + " unread" : "", l.danger);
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

    // ---------------------------------------------------------------- snaps

    /** Who has sent one, never what: the photo opens in DockIn only. */
    static RemoteViews snap(Context c, JSONObject d, int w, int h) {
        JSONObject x = d.optJSONObject("snap");
        long now = System.currentTimeMillis();
        int fresh = x == null || x.optLong("until") < now ? 0 : x.optInt("fresh");
        String story = x == null || x.optLong("storyUntil") < now ? "" : x.optString("story");
        Sheet p = new Sheet(c, w, h, 0xFFFFC94F, 0xFFFF9A2E);
        p.circle(w >= 230 ? w - h * 0.68f : w * 0.5f, h, h * 0.86f, 0x33FFFFFF);
        float cw = w >= 230 ? Math.min(w * 0.56f, (h - 14) * 945 / 700f) : Math.min(w * 1.12f, (h - 58) * 945 / 700f), ch = cw * 700 / 945;
        boolean beside = w >= 230 && h < 130;
        if (beside) p.put("cp-crew", w - h * 1.3f, 6, h * 1.3f);
        else p.put("cp-crew", w >= 230 ? w - cw : (w - cw) / 2, h - ch, cw);
        RemoteViews v = start(c, R.layout.cw_next, p.out);
        v.setOnClickPendingIntent(R.id.w_root, Widgets.open(c, "/circle?snap=1", 108));
        int ink = 0xFF15171C;
        show(v, R.id.w_gauge, false);
        v.setInt(R.id.w_name, "setMaxLines", 1);
        v.setInt(R.id.w_when, "setMaxLines", 1);
        say(v, R.id.w_hsub, "", ink);
        say(v, R.id.w_name, fresh > 0 ? (fresh == 1 ? "New snap" : fresh + " new snaps") : story.isEmpty() ? "Take a snap" : "New story", ink);
        v.setTextViewTextSize(R.id.w_name, TypedValue.COMPLEX_UNIT_SP, w < 200 || beside ? 19 : 23);
        say(v, R.id.w_when, h < 100 && !beside ? "" : fresh > 0 ? "From " + x.optString("from") : story.isEmpty() ? (w < 320 ? "Lenses, stories" : "Lenses, filters and stories") : "From " + story, ink);
        say(v, R.id.w_then, "", ink);
        return v;
    }

    // ---------------------------------------------------------------- campus map

    static RemoteViews map(Context c, JSONObject d, int w, int h) {
        JSONObject m = d.optJSONObject("map");
        JSONArray all = m == null ? null : m.optJSONArray("people"), here = new JSONArray();
        // Everyone's own end time was sent along: who has left is not shown.
        for (int i = 0; all != null && i < all.length(); i++) {
            JSONObject x = all.optJSONObject(i);
            if (x != null && x.optLong("until") > System.currentTimeMillis()) here.put(x);
        }
        Sheet p = new Sheet(c, w, h, 0xFF8CC96A, 0xFF5EA548);
        // The picture is 920 by 430: it covers the widget, whichever way that is long.
        float pw = Math.max(w, h * 920 / 430f);
        p.put("campus-map", (w - pw) * 0.55f, (h - pw * 430 / 920) / 2, pw);
        p.shade(h - 92, h, 0x000A2C19, 0xE60A2C19);
        // Beside each other, not on the picture's buildings: where each one is, is said in words.
        int most = Math.min(here.length(), w < 230 || h < 120 ? 3 : 5);
        float r = h < 120 ? 17 : 20;
        boolean flat = h < 120;
        for (int i = 0; i < most; i++) {
            JSONObject x = here.optJSONObject(i);
            float px = flat ? w - 18 - r - (most - 1 - i) * r * 1.5f : 18 + r + i * r * 1.5f, py = flat ? h / 2f : 18 + r;
            p.circle(px, py + 2, r + 4, 0x33000000);
            p.circle(px, py, r + 3, 0xFFFFFFFF);
            p.k.drawBitmap(Widgets.avatar(c, x.optString("name"), x.isNull("photo") ? null : x.optString("photo", null)), null, new RectF(px - r, py - r, px + r, py + r), new Paint(Paint.FILTER_BITMAP_FLAG));
        }
        RemoteViews v = start(c, R.layout.cw_map, p.out);
        v.setOnClickPendingIntent(R.id.w_root, Widgets.open(c, "/circle?map=1", 109));
        int n = here.length();
        say(v, R.id.w_name, n == 0 ? "Campus map" : w < 200 ? n + " on campus" : plural(n, "friend", "friends") + " on campus", 0xFFFFFFFF);
        v.setTextViewTextSize(R.id.w_name, TypedValue.COMPLEX_UNIT_SP, w < 200 ? 18 : 21);
        JSONObject first = here.optJSONObject(0);
        say(v, R.id.w_sub, n == 0 ? (w < 200 ? "Find any block" : "Find any block, hostel or friend") : first.optString("name").split(" ")[0] + ", " + first.optString("place"), 0xE6FFFFFF);
        return v;
    }
}
