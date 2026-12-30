package android.graphics;
import java.awt.*;
import java.awt.geom.*;
public class Canvas {
  private final Graphics2D g;
  public Canvas(Bitmap b) {
    g = b.img.createGraphics();
    g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
    g.setRenderingHint(RenderingHints.KEY_STROKE_CONTROL, RenderingHints.VALUE_STROKE_PURE);
  }
  private Graphics2D with(Paint p) { g.setPaint(p.shader != null && p.shader.paint() != null ? p.shader.paint() : new java.awt.Color(p.color, true)); return g; }
  private void shape(Shape s, Paint p) {
    if (p.style == Paint.Style.STROKE) { with(p).setStroke(new BasicStroke(p.width, BasicStroke.CAP_ROUND, BasicStroke.JOIN_ROUND)); g.draw(s); } else with(p).fill(s);
  }
  public void drawBitmap(Bitmap b, Rect from, RectF to, Paint p) {
    g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
    // Java shrinks badly in one step: halve it until it is close.
    java.awt.image.BufferedImage i = b.img;
    double want = (to.r - to.l) * g.getTransform().getScaleX();
    while (i.getWidth() > want * 2) i = Bitmap.createScaledBitmap(new Bitmap(i), i.getWidth() / 2, i.getHeight() / 2, true).img;
    g.drawImage(i, new AffineTransform((to.r - to.l) / i.getWidth(), 0, 0, (to.b - to.t) / i.getHeight(), to.l, to.t), null);
  }
  public void scale(float x, float y) { g.scale(x, y); }
  public void drawArc(RectF r, float s, float w, boolean c, Paint p) { shape(new Arc2D.Float(r.l, r.t, r.r - r.l, r.b - r.t, -s, -w, Arc2D.OPEN), p); }
  public void drawRoundRect(RectF r, float x, float y, Paint p) { shape(new RoundRectangle2D.Float(r.l, r.t, r.r - r.l, r.b - r.t, Math.min(2 * x, r.r - r.l), Math.min(2 * y, r.b - r.t)), p); }
  public void drawRect(RectF r, Paint p) { shape(new Rectangle2D.Float(r.l, r.t, r.r - r.l, r.b - r.t), p); }
  public void drawPath(Path s, Paint p) { shape(s.path, p); }
  public boolean clipPath(Path s) { g.clip(s.path); return true; }
  public void drawLine(float a, float b, float c, float d, Paint p) { shape(new Line2D.Float(a, b, c, d), p); }
  public void drawCircle(float x, float y, float r, Paint p) { shape(new Ellipse2D.Float(x - r, y - r, 2 * r, 2 * r), p); }
  public void drawText(String t, float x, float y, Paint p) {
    with(p).setFont(new Font("Roboto", Font.BOLD, 1).deriveFont(p.size));
    g.drawString(t, x - g.getFontMetrics().stringWidth(t) / 2f, y);
  }
}
