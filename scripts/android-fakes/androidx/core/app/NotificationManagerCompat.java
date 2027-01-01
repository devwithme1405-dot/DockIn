package androidx.core.app;
import android.app.Notification;
import android.content.Context;
import java.util.Set;
public final class NotificationManagerCompat {
  private static final NotificationManagerCompat ME = new NotificationManagerCompat();
  public void deleteNotificationChannel(String id) {}
  public static final int IMPORTANCE_HIGH = 4;
  public static final int IMPORTANCE_DEFAULT = 3;
  public static NotificationManagerCompat from(Context c) { return ME; }
  public static Set<String> getEnabledListenerPackages(Context c) { return null; }
  public boolean areNotificationsEnabled() { return false; }
  public void notify(int id, Notification n) {}
  public void createNotificationChannel(NotificationChannelCompat channel) {}
  public void cancel(int id) {}
  /** What is in the shade now, and how often something was drawn. */
  public static final Set<String> up = java.util.concurrent.ConcurrentHashMap.newKeySet();
  public static volatile int drawn = 0;
  public void notify(String tag, int id, Notification n) { up.add(tag); drawn++; }
  public void cancel(String tag, int id) { up.remove(tag); }
  public static final int IMPORTANCE_MIN = 1;
}
