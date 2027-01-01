package com.dockin.student;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.BitmapShader;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Shader;
import android.graphics.Typeface;

import androidx.core.graphics.drawable.IconCompat;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/** Somebody's picture for a notification: their photo, or the first letter of their name on a colour. */
final class Faces {

    private Faces() {}

    private static final int SIDE = 128;
    /** The same colours the app gives to a name (src/lib/avatars.ts). */
    private static final int[] COLOURS = {0xFFA95B2B, 0xFF916471, 0xFFB88757, 0xFFA24C34, 0xFFC48431, 0xFF81844C, 0xFF5D7F62, 0xFF527A80, 0xFF7A5E51, 0xFF6B4E3B};

    /** Call it off the main thread: a photo not seen before is fetched. */
    static IconCompat icon(Context c, String name, String pic) {
        Bitmap photo = pic == null || pic.isEmpty() ? null : photo(c, pic);
        return IconCompat.createWithBitmap(photo != null ? round(photo) : letter(name));
    }

    private static Bitmap letter(String name) {
        Bitmap b = Bitmap.createBitmap(SIDE, SIDE, Bitmap.Config.ARGB_8888);
        Canvas on = new Canvas(b);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        int h = 0;
        for (int i = 0; i < name.length(); ) {
            int ch = name.codePointAt(i);
            h = (h * 31 + (ch > 0xFFFF ? Character.highSurrogate(ch) : ch)) % 9973;
            i += Character.charCount(ch);
        }
        p.setColor(COLOURS[h % COLOURS.length]);
        on.drawCircle(SIDE / 2f, SIDE / 2f, SIDE / 2f, p);
        p.setColor(0xFFFFFFFF);
        p.setTypeface(Typeface.DEFAULT_BOLD);
        p.setTextSize(SIDE * 0.46f);
        p.setTextAlign(Paint.Align.CENTER);
        Paint.FontMetrics m = p.getFontMetrics();
        String first = name.isEmpty() ? "?" : name.substring(0, name.offsetByCodePoints(0, 1)).toUpperCase();
        on.drawText(first, SIDE / 2f, SIDE / 2f - (m.ascent + m.descent) / 2f, p);
        return b;
    }

    private static Bitmap round(Bitmap from) {
        Bitmap square = Bitmap.createScaledBitmap(from, SIDE, SIDE, true);
        Bitmap b = Bitmap.createBitmap(SIDE, SIDE, Bitmap.Config.ARGB_8888);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        p.setShader(new BitmapShader(square, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP));
        new Canvas(b).drawCircle(SIDE / 2f, SIDE / 2f, SIDE / 2f, p);
        return b;
    }

    /** From this phone, or fetched once. A new photo has a new address, so a kept one is never old. */
    private static Bitmap photo(Context c, String url) {
        if (!url.startsWith("https://")) return null;
        File kept = new File(c.getCacheDir(), "face-" + Integer.toHexString(url.hashCode()) + ".img");
        try {
            if (!kept.exists()) {
                HttpURLConnection at = (HttpURLConnection) new URL(url).openConnection();
                at.setConnectTimeout(4_000);
                at.setReadTimeout(4_000);
                try (InputStream in = at.getInputStream()) {
                    byte[] all = read(in);
                    try (FileOutputStream out = new FileOutputStream(kept)) {
                        out.write(all);
                    }
                } finally {
                    at.disconnect();
                }
            }
            try (InputStream in = new FileInputStream(kept)) {
                return BitmapFactory.decodeStream(in);
            }
        } catch (IOException | RuntimeException e) {
            return null;
        }
    }

    private static byte[] read(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] part = new byte[8192];
        for (int n; (n = in.read(part)) > 0; ) {
            out.write(part, 0, n);
            if (out.size() > 1_000_000) throw new IOException("too big");
        }
        return out.toByteArray();
    }
}
