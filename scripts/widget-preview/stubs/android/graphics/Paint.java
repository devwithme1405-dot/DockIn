package android.graphics;
public class Paint {
  public static final int ANTI_ALIAS_FLAG = 1, FILTER_BITMAP_FLAG = 2;
  public enum Style { STROKE, FILL }
  public enum Cap { ROUND }
  public enum Align { CENTER }
  public static class FontMetrics { public float ascent, descent; }
  Style style = Style.FILL; float width = 1, size = 12; int color = 0xFF000000; Shader shader;
  public Paint() {}
  public Paint(int f) {}
  public void setStyle(Style s) { style = s; }
  public void setStrokeWidth(float w) { width = w; }
  public void setStrokeCap(Cap c) {}
  public void setColor(int c) { color = c; }
  public void setTextAlign(Align a) {}
  public Typeface setTypeface(Typeface t) { return t; }
  public void setTextSize(float s) { size = s; }
  public Shader setShader(Shader s) { shader = s; return s; }
  public FontMetrics getFontMetrics() { FontMetrics f = new FontMetrics(); f.ascent = -0.93f * size; f.descent = 0.24f * size; return f; }
}
