package android.graphics;
public class BitmapFactory {
  public static Bitmap decodeByteArray(byte[] b, int o, int l) {
    try { return new Bitmap(javax.imageio.ImageIO.read(new java.io.ByteArrayInputStream(b, o, l))); } catch (Exception e) { return null; }
  }
  public static Bitmap decodeStream(java.io.InputStream in) {
    try { return new Bitmap(javax.imageio.ImageIO.read(in)); } catch (Exception e) { return null; }
  }
}
