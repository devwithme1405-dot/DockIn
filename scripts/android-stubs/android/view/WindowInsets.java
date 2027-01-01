package android.view;
public class WindowInsets {
  public int getSystemWindowInsetTop() { return 0; }
  public int getSystemWindowInsetLeft() { return 0; }
  public int getSystemWindowInsetRight() { return 0; }
  public int getSystemWindowInsetBottom() { return 0; }
  public WindowInsets consumeSystemWindowInsets() { return this; }
}
