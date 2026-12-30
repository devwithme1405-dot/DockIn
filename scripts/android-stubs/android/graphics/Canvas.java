package android.graphics;
public class Canvas {
  public Canvas(Bitmap b) {}
  public void drawBitmap(Bitmap b, Rect from, RectF to, Paint p) {}
  public void drawArc(RectF r, float s, float w, boolean c, Paint p) {}
  public void scale(float x, float y) {}
  public void drawRoundRect(RectF r, float x, float y, Paint p) {}
  public void drawRect(RectF r, Paint p) {}
  public void drawPath(Path path, Paint p) {}
  public boolean clipPath(Path path) { return true; }
  public void drawLine(float a, float b, float c, float d, Paint p) {}
  public void drawText(String t, float x, float y, Paint p) {}
  public void drawCircle(float x, float y, float r, Paint p) {}
}
