package com.dockin.student;

import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.Settings;
import android.webkit.ServiceWorkerClient;
import android.webkit.ServiceWorkerController;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;

import androidx.activity.OnBackPressedCallback;
import androidx.core.splashscreen.SplashScreen;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;

/**
 * The app: DockIn's site in a WebView, with the phone's own powers wired in
 * through {@link DockInPlugin}.
 */
public class MainActivity extends BridgeActivity {

    /** Which screen to open, set by DockIn's own notifications. */
    static final String EXTRA_OPEN = "com.dockin.student.OPEN";

    /** DockIn is on screen: an update's "confirm" step can open straight away. */
    static volatile boolean inFront = false;

    @Override
    public void onResume() {
        super.onResume();
        inFront = true;
    }

    @Override
    public void onPause() {
        inFront = false;
        super.onPause();
    }

    /**
     * The launch splash (the cap docking onto the cover) is held on screen until
     * the web app has drawn its first real screen, so the opening reads as one
     * motion — splash straight into Today, with no blank brown gap while the site
     * loads. The web calls DockIn.appReady() the moment it is ready.
     */
    private boolean contentReady = false;

    /**
     * How long the opening takes, with the moment Android needs to begin it. Longer than the
     * animation in splash_icon_animated.xml (tests/opening.test.ts compares the two).
     */
    static final long OPENING_MS = 1450;

    /**
     * How long the launch screen stays at least, so that the opening is seen to its end. Only when
     * DockIn is really being opened, from its icon. Brought back from the background (`saved` is
     * what Android kept of it, when it had to close it meanwhile), from a notification or a link, or
     * where there is no animation (before Android 12, or switched off), it shows the moment it is ready.
     */
    private long openingTakes(Bundle saved) {
        Intent i = getIntent();
        if (saved != null || Build.VERSION.SDK_INT < 31 || i == null || i.hasExtra(EXTRA_OPEN) || !i.hasCategory(Intent.CATEGORY_LAUNCHER)) return 0;
        float scale = Settings.Global.getFloat(getContentResolver(), Settings.Global.ANIMATOR_DURATION_SCALE, 1f);
        return (long) (OPENING_MS * Math.max(0f, Math.min(1.5f, scale)));
    }

    /** Called from the web (via DockInPlugin) when the first screen is up. */
    void markContentReady() {
        runOnUiThread(() -> contentReady = true);
    }

    /** The page shown when a screen can't load; it retries every few seconds. */
    static String retryPage(String url) {
        String safe = url.replace("\\", "").replace("\"", "").replace("'", "").replace("<", "");
        String page = "<!doctype html><html><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1,viewport-fit=cover'>"
                + "<style>html,body{margin:0;height:100%;background:#f6ecd9;color:#3b2414;font:16px/1.4 system-ui,Roboto,sans-serif}"
                + "main{min-height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px;text-align:center;box-sizing:border-box}"
                + ".cap{width:84px;height:84px;border-radius:24px;background:linear-gradient(160deg,#c06a2b,#864220);display:grid;place-items:center;font-size:40px}"
                + "h1{font-size:22px;margin:22px 0 6px}p{margin:0;color:#7a5a43;font-size:14.5px;max-width:280px}"
                + "button{margin-top:26px;height:48px;padding:0 28px;border:0;border-radius:16px;background:#864220;color:#fff;font-weight:700;font-size:15px}</style></head>"
                + "<body><main><div class='cap'>\uD83C\uDF93</div><h1>Can't reach DockIn</h1><p>Check your internet. This opens by itself when you're back online.</p>"
                + "<button onclick=\"location.replace('" + safe + "')\">Try again</button></main>"
                + "<script>function t(){fetch('/',{cache:'no-store'}).then(function(r){if(r.ok)location.replace('" + safe + "')}).catch(function(){})}"
                + "addEventListener('online',t);setInterval(t,4000)</script></body></html>";
        // The new look's colours, and its letter in place of the cap.
        return !Look.NEW ? page : page.replace("#f6ecd9", "#ffffff").replace("#3b2414", "#15171c").replace("#7a5a43", "#5d636b")
                .replace("linear-gradient(160deg,#c06a2b,#864220)", "linear-gradient(135deg,#17998b,#0a4f49);color:#fff3df;font-weight:800")
                .replace("#864220", "#15171c").replace("\uD83C\uDF93", "D");
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Plugins written inside the app are not found automatically; they are
        // registered before the bridge is built.
        registerPlugin(DockInPlugin.class);

        // Hold the system splash until the web signals it has painted — but never
        // forever: a slow network still gives up and shows the app after a few
        // seconds rather than staring at the cap.
        SplashScreen splash = SplashScreen.installSplashScreen(this);
        final long openingEnds = SystemClock.uptimeMillis() + openingTakes(savedInstanceState);
        splash.setKeepOnScreenCondition(() -> !contentReady || SystemClock.uptimeMillis() < openingEnds);
        new Handler(Looper.getMainLooper()).postDelayed(this::markContentReady, 6000);

        super.onCreate(savedInstanceState);

        // Answer the app's own screens and scripts from the copy inside the APK
        // (see Bundled) — the first open never waits on the network again.
        final android.content.Context app = getApplicationContext();
        if (bridge != null) {
            bridge.setWebViewClient(new BridgeWebViewClient(bridge) {
                @Override
                public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                    WebResourceResponse r = Bundled.intercept(app, request, true);
                    return r != null ? r : super.shouldInterceptRequest(view, request);
                }

                /**
                 * A screen that fails to load (no network, nothing cached) opens
                 * from the copy inside the APK instead — the app then runs in
                 * offline mode with everything on the phone. Same address, so
                 * it is the same app and the same data. Only an APK without
                 * that copy falls back to DockIn's own "reconnecting" page —
                 * never Android's grey "Web page not available".
                 */
                @Override
                public void onReceivedError(WebView view, WebResourceRequest request, android.webkit.WebResourceError error) {
                    if (request != null && request.isForMainFrame() && request.getUrl() != null
                            && "dock-in.vercel.app".equals(request.getUrl().getHost())) {
                        String url = request.getUrl().toString();
                        String html = Bundled.screenHtml(app, request.getUrl().getPath());
                        if (html != null) view.loadDataWithBaseURL(url, html, "text/html", "utf-8", url);
                        else view.loadDataWithBaseURL("https://dock-in.vercel.app/", retryPage(url), "text/html", "utf-8", null);
                        return;
                    }
                    super.onReceivedError(view, request, error);
                }
            });
        }
        try {
            ServiceWorkerController.getInstance().setServiceWorkerClient(new ServiceWorkerClient() {
                @Override
                public WebResourceResponse shouldInterceptRequest(WebResourceRequest request) {
                    return Bundled.intercept(app, request, false);
                }
            });
        } catch (Exception ignored) {
            // Very old WebView without service-worker hooks: pages still use the bundle.
        }

        // Back goes back a screen, the way it does in every other app. Without
        // this Android would close DockIn from wherever you were.
        getOnBackPressedDispatcher().addCallback(new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                final WebView web = bridge == null ? null : bridge.getWebView();
                if (web == null) {
                    moveTaskToBack(true);
                    return;
                }
                // Ask the page first (window.__dockinBack): its own history.back()
                // lands on the screen right behind. The WebView's goBack() skips
                // entries added without a fresh tap — that was Back from a chat
                // jumping past Friends straight to Today.
                final boolean[] answered = {false};
                final Runnable fallback = () -> {
                    if (answered[0]) return;
                    answered[0] = true;
                    if (web.canGoBack()) web.goBack();
                    else moveTaskToBack(true);
                };
                try {
                    web.evaluateJavascript(
                            "(function(){try{return window.__dockinBack?window.__dockinBack():'native'}catch(e){return 'native'}})()",
                            value -> {
                                if (answered[0]) return;
                                if ("\"web\"".equals(value)) {
                                    answered[0] = true;
                                } else if ("\"root\"".equals(value)) {
                                    answered[0] = true;
                                    // Out of screens: step aside like the home button does, so
                                    // the next open is instant instead of a cold start.
                                    moveTaskToBack(true);
                                } else {
                                    fallback.run();
                                }
                            });
                    // A page too busy to answer still gets its Back.
                    web.postDelayed(fallback, 700);
                } catch (RuntimeException e) {
                    fallback.run();
                }
            }
        });
    }
}
