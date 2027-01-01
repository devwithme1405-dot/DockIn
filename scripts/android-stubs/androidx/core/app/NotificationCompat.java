package androidx.core.app;
import android.app.Notification;
import android.app.PendingIntent;
import android.content.Context;
public class NotificationCompat {
  public static final String CATEGORY_REMINDER = "reminder";
  public static final int PRIORITY_HIGH = 1;
  public static final int PRIORITY_DEFAULT = 0;
  public static abstract class Style {}
  public static class BigTextStyle extends Style { public BigTextStyle bigText(CharSequence t) { return this; } }
  public static class InboxStyle extends Style {
    public InboxStyle setBigContentTitle(CharSequence t) { return this; }
    public InboxStyle addLine(CharSequence t) { return this; }
    public InboxStyle setSummaryText(CharSequence t) { return this; }
  }
  public static final String CATEGORY_MESSAGE = "msg";
  public static final int VISIBILITY_PRIVATE = 0;
  public static class MessagingStyle extends Style {
    public MessagingStyle(Person user) {}
    public MessagingStyle setGroupConversation(boolean g) { return this; }
    public MessagingStyle setConversationTitle(CharSequence t) { return this; }
    public MessagingStyle addMessage(CharSequence t, long at, Person who) { return this; }
  }
  public static class Action {
    public static final int SEMANTIC_ACTION_REPLY = 1, SEMANTIC_ACTION_MARK_AS_READ = 2;
    public static class Builder {
      public Builder(int icon, CharSequence title, PendingIntent i) {}
      public Builder addRemoteInput(RemoteInput r) { return this; }
      public Builder setAllowGeneratedReplies(boolean b) { return this; }
      public Builder setSemanticAction(int a) { return this; }
      public Builder setShowsUserInterface(boolean b) { return this; }
      public Action build() { return null; }
    }
  }
  public static class Builder {
    public Builder addAction(Action a) { return this; }
    public Builder setSubText(CharSequence t) { return this; }
    public Builder setShortcutId(String id) { return this; }
    public Builder(Context c, String channelId) {}
    public Builder setSmallIcon(int icon) { return this; }
    public Builder setColor(int argb) { return this; }
    public Builder setContentTitle(CharSequence t) { return this; }
    public Builder setContentText(CharSequence t) { return this; }
    public Builder setAutoCancel(boolean b) { return this; }
    public Builder setContentIntent(PendingIntent i) { return this; }
    public Builder setCategory(String c) { return this; }
    public Builder setPriority(int p) { return this; }
    public Builder setWhen(long w) { return this; }
    public Builder setShowWhen(boolean b) { return this; }
    public Builder setOnlyAlertOnce(boolean b) { return this; }
    public Builder setSilent(boolean b) { return this; }
    public Builder setTimeoutAfter(long ms) { return this; }
    public Builder addAction(int icon, CharSequence title, PendingIntent i) { return this; }
    public Builder setStyle(Style s) { return this; }
    public Builder setOngoing(boolean b) { return this; }
    public Builder setDefaults(int d) { return this; }
    public Builder setNumber(int n) { return this; }
    public Builder setVisibility(int v) { return this; }
    public Builder setGroup(String g) { return this; }
    public Notification build() { return null; }
  }
  public static final int PRIORITY_MAX = 2;
  public static final int PRIORITY_MIN = -2;
  public static final int DEFAULT_ALL = -1;
}
