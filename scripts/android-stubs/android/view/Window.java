package android.view;
public abstract class Window {
  public WindowManager.LayoutParams getAttributes() { return null; }
  public void setAttributes(WindowManager.LayoutParams p) {}
  public void addFlags(int f) {}
  public void clearFlags(int f) {}
  public abstract View getDecorView();
  public void setStatusBarColor(int c) {}
  public void setNavigationBarColor(int c) {}
}
