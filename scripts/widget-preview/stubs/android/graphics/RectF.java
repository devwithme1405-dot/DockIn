package android.graphics;
public class RectF {
  final float l, t, r, b;
  public RectF(float l, float t, float r, float b) { this.l = l; this.t = t; this.r = r; this.b = b; }
  public final float width() { return r - l; }
}
