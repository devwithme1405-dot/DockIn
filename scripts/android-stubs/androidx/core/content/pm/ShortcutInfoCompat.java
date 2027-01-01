package androidx.core.content.pm;
public class ShortcutInfoCompat {
  public static class Builder {
    public Builder(android.content.Context c, String id) {}
    public Builder setShortLabel(CharSequence l) { return this; }
    public Builder setLongLived(boolean b) { return this; }
    public Builder setIntent(android.content.Intent i) { return this; }
    public Builder setIcon(androidx.core.graphics.drawable.IconCompat i) { return this; }
    public Builder setPerson(androidx.core.app.Person p) { return this; }
    public ShortcutInfoCompat build() { return null; }
  }
}
