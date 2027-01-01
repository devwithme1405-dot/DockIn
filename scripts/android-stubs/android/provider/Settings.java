package android.provider;
import android.content.ContentResolver;
public final class Settings {
  public static final String ACTION_NOTIFICATION_LISTENER_SETTINGS = "a";
  public static final String ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS = "b";
  public static final String EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME = "c";
  public static final String ACTION_APPLICATION_DETAILS_SETTINGS = "d";
  public static final String ACTION_APP_NOTIFICATION_SETTINGS = "e";
  public static final String EXTRA_APP_PACKAGE = "f";
  public static final String ACTION_MANAGE_OVERLAY_PERMISSION = "g";
  public static final String ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS = "h";
  public static final String ACTION_ACCESSIBILITY_SETTINGS = "j";
  public static final String ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS = "i";
  public static final String ACTION_MANAGE_UNKNOWN_APP_SOURCES = "k";
  public static final String ACTION_SECURITY_SETTINGS = "l";
  public static boolean canDrawOverlays(android.content.Context c) { return false; }
  public static final class Global {
    public static final String ANIMATOR_DURATION_SCALE = "animator_duration_scale";
    public static float getFloat(ContentResolver cr, String name, float def) { return def; }
  }
  public static final class Secure {
    public static String getString(ContentResolver cr, String name) { return null; }
  }
}
