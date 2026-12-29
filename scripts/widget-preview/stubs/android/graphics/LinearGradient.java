package android.graphics;
public class LinearGradient extends Shader {
  private final java.awt.Paint p;
  public LinearGradient(float x0, float y0, float x1, float y1, int a, int b, TileMode m) { p = new java.awt.GradientPaint(x0, y0, new java.awt.Color(a, true), x1, y1, new java.awt.Color(b, true)); }
  @Override java.awt.Paint paint() { return p; }
}
