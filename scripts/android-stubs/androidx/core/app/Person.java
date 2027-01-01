package androidx.core.app;
import androidx.core.graphics.drawable.IconCompat;
public class Person {
  public IconCompat getIcon() { return null; }
  public static class Builder {
    public Builder setName(CharSequence n) { return this; }
    public Builder setKey(String k) { return this; }
    public Builder setIcon(IconCompat i) { return this; }
    public Person build() { return null; }
  }
}
