package android.graphics;
public class Path {
  public enum Direction { CW }
  public void addRoundRect(RectF r, float x, float y, Direction d) {}
  public void moveTo(float x, float y) {}
  public void lineTo(float x, float y) {}
  public void close() {}
}
