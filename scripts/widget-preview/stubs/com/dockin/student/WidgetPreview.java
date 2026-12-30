package com.dockin.student;
import android.graphics.Bitmap;
import android.widget.RemoteViews;
import java.io.*;
import java.nio.file.*;
import java.util.*;
import org.json.JSONObject;

/** Runs the real widget code on a summary and prints, as JSON, what each widget asked the home screen to draw. */
public class WidgetPreview {
  static final Map<Integer, String> NAMES = new HashMap<>();

  /** args: summary.json, then "today:320x190" and so on. */
  public static void main(String[] a) throws Exception {
    for (Class<?> k : new Class<?>[] {R.id.class, R.layout.class}) for (java.lang.reflect.Field f : k.getFields()) NAMES.put(f.getInt(null), f.getName());
    JSONObject d = new JSONObject(new String(Files.readAllBytes(Paths.get(a[0])), "UTF-8"));
    android.content.Context c = new android.content.Context() {
      @Override public android.content.res.AssetManager getAssets() {
        return new android.content.res.AssetManager() {
          @Override public InputStream open(String n) throws IOException { return new FileInputStream(new File(a[0]).getParent() + "/" + n.replace("web/", "").replace(".webp", ".png")); }
        };
      }
      @Override public android.content.res.Resources getResources() {
        return new android.content.res.Resources() {
          @Override public android.util.DisplayMetrics getDisplayMetrics() { android.util.DisplayMetrics m = new android.util.DisplayMetrics(); m.density = 2.75f; return m; }
          @Override public android.content.res.Configuration getConfiguration() { return new android.content.res.Configuration(); }
        };
      }
    };
    PrintStream out = new PrintStream(new FileOutputStream(FileDescriptor.out), false, "UTF-8");
    out.print("[");
    for (int i = 1; i < a.length; i++) {
      String[] p = a[i].split("[:x](?=[0-9])");
      int w = Integer.parseInt(p[1]), h = Integer.parseInt(p[2]);
      RemoteViews v;
      switch (p[0]) {
        case "attendance": v = CampusWidgets.attendance(c, d, w, h); break;
        case "next": v = CampusWidgets.nextClass(c, d, w, h); break;
        case "today": v = CampusWidgets.today(c, d, w, h); break;
        case "tasks": v = CampusWidgets.tasks(c, d, w, h); break;
        case "mess": v = CampusWidgets.mess(c, d, w, h); break;
        case "pass": v = CampusWidgets.messPass(c, d, w, h); break;
        case "snap": v = CampusWidgets.snap(c, d, w, h); break;
        case "map": v = CampusWidgets.map(c, d, w, h); break;
        default: v = CampusWidgets.friends(c, d, w, h);
      }
      out.print((i > 1 ? "," : "") + "{\"name\":\"" + p[0] + "\",\"w\":" + w + ",\"h\":" + h + ",\"view\":" + json(v) + "}");
    }
    out.print("]");
    out.flush();
  }

  static String json(RemoteViews v) throws IOException {
    StringBuilder s = new StringBuilder("{\"layout\":\"" + NAMES.get(v.layout) + "\",\"ops\":[");
    boolean first = true;
    for (Object[] o : v.ops) {
      if (!first) s.append(',');
      first = false;
      s.append("[\"").append(o[0]).append("\",\"").append(NAMES.get(o[1])).append("\",").append(val(o[2])).append(']');
    }
    return s.append("]}").toString();
  }

  static String val(Object o) throws IOException {
    if (o instanceof RemoteViews) return json((RemoteViews) o);
    if (o instanceof Number) return o.toString();
    if (o instanceof Bitmap) {
      ByteArrayOutputStream b = new ByteArrayOutputStream();
      javax.imageio.ImageIO.write(((Bitmap) o).img, "png", b);
      return "\"data:image/png;base64," + Base64.getEncoder().encodeToString(b.toByteArray()) + "\"";
    }
    if (o == null) return "null";
    return "\"" + o.toString().replace("\\", "\\\\").replace("\"", "\\\"").replace("\n", "\\n") + "\"";
  }
}
