package android.widget;
import java.util.*;
/** Writes down what a widget asks for, so widget-preview can draw it. */
public class RemoteViews {
  public final int layout;
  public final List<Object[]> ops = new ArrayList<>();
  public RemoteViews(String pkg, int layout) { this.layout = layout; }
  private void op(Object... a) { ops.add(a); }
  public void setTextViewText(int id, CharSequence t) { op("text", id, String.valueOf(t)); }
  public void setTextColor(int id, int c) { op("color", id, c); }
  public void setViewVisibility(int id, int v) { op("show", id, v); }
  public void setOnClickPendingIntent(int id, android.app.PendingIntent p) {}
  public void setImageViewBitmap(int id, android.graphics.Bitmap b) { op("img", id, b); }
  public void setInt(int id, String method, int v) { op(method, id, v); }
  public void setProgressBar(int id, int max, int progress, boolean indeterminate) {}
  public void setImageViewResource(int id, int res) {}
  public void setTextViewTextSize(int id, int unit, float size) { op("size", id, size); }
  public void addView(int id, RemoteViews v) { op("add", id, v); }
  public void setViewPadding(int id, int l, int t, int r, int b) { op("pad", id, (l / 2.75) + "px " + 0 + ";" + (t / 2.75) + "px " + (r / 2.75) + "px " + (b / 2.75) + "px " + (l / 2.75) + "px"); }
  public void removeAllViews(int id) { op("clear", id, 0); }
}
