package com.dockin.admin;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ContentValues;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.drawable.Animatable2;
import android.graphics.drawable.AnimatedVectorDrawable;
import android.graphics.drawable.Drawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.SystemClock;
import android.provider.MediaStore;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.Toast;
import android.window.OnBackInvokedDispatcher;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/**
 * DockIn Admin: dock-in.vercel.app/admin in an app of its own. The dashboard
 * is the website, so it is never older than the website. What the app adds:
 * it keeps you signed in, plays its opening when it is really opened, its bars
 * follow the dashboard's light or dark, an export lands in Downloads, and no
 * internet is a page with a retry.
 */
public class MainActivity extends Activity {

    private static final String HOST = "dock-in.vercel.app";
    private static final String PATH = "/admin";
    private static final String HOME = "https://" + HOST + PATH;
    private static final String LIGHT = "#f5f6f3";
    private static final String DARK = "#0e1012";
    /** Longer than this in the background, and the dashboard is loaded anew: it may be a newer one. */
    private static final long STALE_MS = 6 * 60 * 60 * 1000L;
    /** The opening never lasts longer than this, whatever the page does. */
    private static final long OPENING_MS = 9000;

    private FrameLayout root;
    private WebView web;
    /** The opening, over the page. Gone once it has been played and the page is there. */
    private ImageView cover;
    private boolean played;
    private boolean ready;
    private long leftAt;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        root = new FrameLayout(this);
        // Apps draw edge to edge since Android 15: the page stays clear of the bars and of the keyboard.
        root.setOnApplyWindowInsetsListener((View v, WindowInsets insets) -> {
            v.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                    insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            return insets.consumeSystemWindowInsets();
        });
        setContentView(root);
        openWeb(saved);
        // Only when it is opened, not when Android brings back what was open before.
        if (saved == null) playOpening();
        paint(isDark());
        if (Build.VERSION.SDK_INT >= 33) Back33.listen(this);
    }

    private void openWeb(Bundle saved) {
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setUserAgentString(s.getUserAgentString() + " DockInAdmin/2");
        web.addJavascriptInterface(new Shell(), "DockInAdmin");
        web.setWebViewClient(new Client());
        root.addView(web, 0, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        if (saved == null || web.restoreState(saved) == null) web.loadUrl(HOME);
    }

    // ------------------------------------------------------------------ the opening

    /** The shield closes, the key turns (res/drawable/opening.xml), and the dashboard is behind it. */
    private void playOpening() {
        AnimatedVectorDrawable film = (AnimatedVectorDrawable) getDrawable(R.drawable.opening);
        cover = new ImageView(this);
        cover.setBackgroundColor(getColorOf(R.color.ink));
        cover.setScaleType(ImageView.ScaleType.CENTER);
        cover.setClickable(true);
        cover.setImageDrawable(film);
        root.addView(cover, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        film.registerAnimationCallback(new Animatable2.AnimationCallback() {
            @Override
            public void onAnimationEnd(Drawable d) {
                // Its last picture stays a moment, or it looks cut off.
                root.postDelayed(() -> {
                    played = true;
                    open();
                }, 200);
            }
        });
        // A moment for Android's own launch screen, which is the same plain colour, to be gone.
        cover.postDelayed(film::start, 150);
        cover.postDelayed(() -> {
            played = ready = true;
            open();
        }, OPENING_MS);
    }

    private void pageReady() {
        ready = true;
        open();
    }

    /** Lifts the opening: after its last frame, and not before there is a page to see. */
    private void open() {
        if (cover == null || !played || !ready) return;
        ImageView gone = cover;
        cover = null;
        paint(isDark());
        gone.animate().alpha(0f).scaleX(1.12f).scaleY(1.12f).setDuration(260).withEndAction(() -> root.removeView(gone)).start();
    }

    private int getColorOf(int id) {
        return getResources().getColor(id, getTheme());
    }

    // ------------------------------------------------------------------ light and dark

    private SharedPreferences prefs() {
        return getSharedPreferences("shell", MODE_PRIVATE);
    }

    /** What the dashboard last showed, or what the phone uses before it was ever opened. */
    private boolean isDark() {
        int night = getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        return prefs().getBoolean("dark", night == Configuration.UI_MODE_NIGHT_YES);
    }

    private void paint(boolean dark) {
        int page = Color.parseColor(dark ? DARK : LIGHT);
        web.setBackgroundColor(page);
        // While the opening plays, everything around it is its colour.
        if (cover != null) {
            dark = true;
            page = getColorOf(R.color.ink);
        }
        root.setBackgroundColor(page);
        int flags = 0;
        if (!dark) {
            flags = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
            if (Build.VERSION.SDK_INT >= 26) flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        }
        getWindow().getDecorView().setSystemUiVisibility(flags);
        getWindow().setStatusBarColor(page);
        // Before Android 8 the buttons are always white, so their bar stays black.
        getWindow().setNavigationBarColor(Build.VERSION.SDK_INT >= 26 ? page : Color.BLACK);
    }

    // ------------------------------------------------------------------ what the dashboard can ask for

    /** window.DockInAdmin. Only dock-in.vercel.app/admin is ever opened in here (see Client). */
    private final class Shell {
        @JavascriptInterface
        public void theme(boolean dark) {
            prefs().edit().putBoolean("dark", dark).apply();
            runOnUiThread(() -> paint(dark));
        }

        /** The dashboard, or its sign-in, is on the screen. */
        @JavascriptInterface
        public void ready() {
            runOnUiThread(MainActivity.this::pageReady);
        }

        /** Keeps an export. True when the file is there. */
        @JavascriptInterface
        public boolean save(String name, String text) {
            String file = name.replaceAll("[^A-Za-z0-9._-]", "-");
            String told;
            try {
                told = write(file, text.getBytes(StandardCharsets.UTF_8));
            } catch (IOException | RuntimeException e) {
                told = null;
            }
            String say = told == null ? "The file could not be saved" : told;
            runOnUiThread(() -> Toast.makeText(MainActivity.this, say, Toast.LENGTH_LONG).show());
            return told != null;
        }
    }

    private String write(String name, byte[] data) throws IOException {
        if (Build.VERSION.SDK_INT >= 29) {
            ContentValues v = new ContentValues();
            v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
            v.put(MediaStore.MediaColumns.MIME_TYPE, name.endsWith(".csv") ? "text/csv" : "text/plain");
            v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
            Uri to = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
            if (to == null) throw new IOException("no place for it");
            try (OutputStream out = getContentResolver().openOutputStream(to)) {
                if (out == null) throw new IOException("not writable");
                out.write(data);
            } catch (IOException e) {
                getContentResolver().delete(to, null, null);
                throw e;
            }
            return "Saved in Downloads: " + name;
        }
        // Older phones want a permission for Downloads. The app's own folder needs none.
        File to = new File(getExternalFilesDir(null), name);
        try (OutputStream out = new FileOutputStream(to)) {
            out.write(data);
        }
        return "Saved: " + to.getPath();
    }

    // ------------------------------------------------------------------ pages

    private final class Client extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri u = request.getUrl();
            // Only the dashboard lives here. Every other link, DockIn's own included, belongs in the browser.
            if ("https".equals(u.getScheme()) && HOST.equals(u.getHost()) && PATH.equals(u.getPath())) return false;
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, u));
            } catch (ActivityNotFoundException ignored) {
                // Nothing can open it: stay put.
            }
            return true;
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (!request.isForMainFrame()) return;
            view.loadDataWithBaseURL("https://" + HOST + "/", offline(isDark()), "text/html", "utf-8", null);
            pageReady();
        }

        /** Android took the page's memory back: open it again instead of closing the app. */
        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            root.removeView(view);
            view.destroy();
            openWeb(null);
            paint(isDark());
            return true;
        }
    }

    private static String offline(boolean dark) {
        return "<!doctype html><html><head><meta name=viewport content='width=device-width,initial-scale=1'><style>"
                + "body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;text-align:center;"
                + "font-family:system-ui,sans-serif;background:" + (dark ? DARK : LIGHT) + ";color:" + (dark ? "#f1f3f2" : "#14171a") + "}"
                + "div{padding:32px}h1{font-size:22px;letter-spacing:-.02em;margin:0 0 6px}p{opacity:.7;margin:0 0 24px;font-size:15px}"
                + "button{background:" + (dark ? "#f1f3f2" : "#14171a") + ";color:" + (dark ? DARK : "#fff") + ";border:0;border-radius:14px;"
                + "padding:14px 28px;font:600 15px system-ui,sans-serif}</style></head><body><div><h1>No internet</h1>"
                + "<p>The dashboard opens by itself once it is back.</p><button onclick='go()'>Try again</button></div><script>"
                + "function go(){location.replace('" + HOME + "')}addEventListener('online',go);setTimeout(go,10000)</script></body></html>";
    }

    // ------------------------------------------------------------------ coming and going

    void back() {
        if (web.canGoBack()) web.goBack();
        else moveTaskToBack(true);
    }

    /** Back on Android 13 and later, where onBackPressed is no longer called. */
    private static final class Back33 {
        static void listen(MainActivity a) {
            a.getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, a::back);
        }
    }

    @Override
    public void onBackPressed() {
        back();
    }

    @Override
    protected void onStop() {
        super.onStop();
        leftAt = SystemClock.elapsedRealtime();
    }

    @Override
    protected void onStart() {
        super.onStart();
        if (leftAt > 0 && SystemClock.elapsedRealtime() - leftAt > STALE_MS) web.reload();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onDestroy() {
        cover = null;
        web.destroy();
        super.onDestroy();
    }
}
