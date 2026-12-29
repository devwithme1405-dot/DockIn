package android.graphics;
import java.awt.image.BufferedImage;
public class Bitmap {
  public enum Config { ARGB_8888 }
  public final BufferedImage img;
  Bitmap(BufferedImage i) { img = i; }
  public static Bitmap createBitmap(int w, int h, Config c) { return new Bitmap(new BufferedImage(w, h, BufferedImage.TYPE_INT_ARGB)); }
  public static Bitmap createScaledBitmap(Bitmap b, int w, int h, boolean f) {
    Bitmap o = createBitmap(w, h, null);
    java.awt.Graphics2D g = o.img.createGraphics();
    g.drawImage(b.img, 0, 0, w, h, null);
    return o;
  }
  public int getWidth() { return img.getWidth(); }
  public int getHeight() { return img.getHeight(); }
}
