package android.graphics;
import java.awt.geom.*;
public class Path {
  public enum Direction { CW }
  final Path2D.Float path = new Path2D.Float();
  public void addRoundRect(RectF r, float x, float y, Direction d) { path.append(new RoundRectangle2D.Float(r.l, r.t, r.r - r.l, r.b - r.t, 2 * x, 2 * y), false); }
  public void moveTo(float x, float y) { path.moveTo(x, y); }
  public void lineTo(float x, float y) { path.lineTo(x, y); }
  public void close() { path.closePath(); }
}
