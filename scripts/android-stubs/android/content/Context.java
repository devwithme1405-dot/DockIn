package android.content;
public class Context {
  public static final int MODE_PRIVATE = 0;
  public static final String JOB_SCHEDULER_SERVICE = "jobscheduler";
  public static final String ALARM_SERVICE = "alarm";
  public static final String CONNECTIVITY_SERVICE = "connectivity";
  public Object getSystemService(String name) { return null; }
  public Context getApplicationContext() { return this; }
  public SharedPreferences getSharedPreferences(String n, int m) { return null; }
  public String getString(int id) { return null; }
  public void startActivity(Intent i) {}
  public android.content.pm.PackageManager getPackageManager() { return null; }
  public String getPackageName() { return null; }
  public java.io.File getCacheDir() { return null; }
  public android.content.res.AssetManager getAssets() { return null; }
  public ContentResolver getContentResolver() { return null; }
  public static final String POWER_SERVICE = "power";
  public android.content.res.Resources getResources() { return null; }
  public static final String WINDOW_SERVICE = "window";
  public static final String INPUT_METHOD_SERVICE = "input_method";
  public int checkSelfPermission(String p) { return 0; }
  public ComponentName startForegroundService(Intent i) { return null; }
  public ComponentName startService(Intent i) { return null; }
  public void sendBroadcast(Intent i) {}
  public java.io.File getExternalFilesDir(String type) { return null; }
  public android.content.res.Resources.Theme getTheme() { return null; }
  public android.graphics.drawable.Drawable getDrawable(int id) { return null; }
}
