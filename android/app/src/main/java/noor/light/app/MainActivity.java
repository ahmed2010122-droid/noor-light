package noor.light.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.app.NotificationManager;
import android.webkit.*;
import com.google.firebase.messaging.FirebaseMessaging;
import java.util.ArrayList;
import java.util.List;

/** Shows the Noor Light website as an app. Only its own two addresses open inside; other links open in the browser. */
public class MainActivity extends Activity {
  // The same app at two addresses: some networks, in Egypt for one, reach only the first. Whoever is signed in at the second stays there.
  private static final String FIRST = "noor-light.ahmed-2010122.workers.dev", SECOND = "noor-light-1.onrender.com";
  private String host = FIRST; private boolean swapped;
  private static boolean ours(Uri u) { return "https".equals(u.getScheme()) && (FIRST.equals(u.getHost()) || SECOND.equals(u.getHost())); }
  private static boolean signedIn(String at) { String c = CookieManager.getInstance().getCookie("https://" + at + "/"); return c != null && c.contains("noor="); }
  private static final String OFFLINE = "<html dir=rtl><meta name=viewport content='width=device-width'><body style='margin:0;height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:20px;background:#0B3B36;color:#fff;font:18px sans-serif;text-align:center'><p>مفيش اتصال بنور لايت.<br>اتأكد من الإنترنت.</p><a href='/' style='background:#FFC93C;color:#10302C;padding:14px 28px;border-radius:12px;text-decoration:none'>جرّب تاني</a></body></html>";
  static volatile boolean visible;
  private WebView web;
  private boolean ready;
  private String goTo; // a page a notification asked for, as "chat',12"
  private ValueCallback<Uri[]> picking;
  private PermissionRequest asking;

  @Override protected void onCreate(Bundle state) {
    super.onCreate(state);
    web = new WebView(this);
    web.setBackgroundColor(0xFF0B3B36);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(false);
    s.setAllowFileAccess(false);
    web.setWebViewClient(new WebViewClient() {
      public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        Uri u = r.getUrl();
        if (ours(u)) return false;
        if ("tel".equals(u.getScheme())) try { startActivity(new Intent(Intent.ACTION_DIAL, u)); } catch (ActivityNotFoundException e) { /* no dialler */ } // only shows the number, the person presses call
        else if ("https".equals(u.getScheme())) try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (ActivityNotFoundException e) { /* no browser */ }
        return true;
      }
      @Override public void onPageStarted(WebView v, String url, android.graphics.Bitmap icon) { ready = false; }
      @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
        if (!r.isForMainFrame()) return;
        if (!swapped) { swapped = true; host = FIRST.equals(host) ? SECOND : FIRST; v.loadUrl("https://" + host + "/"); return; } // one try at the other address
        swapped = false; v.loadDataWithBaseURL("https://" + host + "/", OFFLINE, "text/html", "UTF-8", null);
      }
    });
    web.setWebChromeClient(new WebChromeClient() {
      @Override public void onPermissionRequest(final PermissionRequest r) {
        runOnUiThread(new Runnable() { @Override public void run() {
          if (!ours(r.getOrigin())) { r.deny(); return; }
          if (asking != null) asking.deny();
          asking = r;
          List<String> need = new ArrayList<>();
          for (String what : r.getResources()) { String p = permission(what); if (p != null && checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) need.add(p); }
          if (need.isEmpty()) answer(); else requestPermissions(need.toArray(new String[0]), 2);
        } });
      }
      @Override public void onPermissionRequestCanceled(PermissionRequest r) { if (asking == r) asking = null; }
      @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> done, FileChooserParams p) {
        if (picking != null) picking.onReceiveValue(null);
        picking = done;
        try { startActivityForResult(p.createIntent(), 1); }
        catch (ActivityNotFoundException e) { picking = null; return false; }
        return true;
      }
    });
    web.addJavascriptInterface(new Phone(), "NoorPhone");
    Notices.channels(this);
    keepTarget(getIntent());
    if (Build.VERSION.SDK_INT >= 33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::leave);
    android.widget.FrameLayout box = new android.widget.FrameLayout(this); box.setBackgroundColor(0xFF0B3B36); box.addView(web);
    if (Build.VERSION.SDK_INT >= 35) box.setOnApplyWindowInsetsListener((v, all) -> {
      android.graphics.Insets i = all.getInsets(android.view.WindowInsets.Type.systemBars() | android.view.WindowInsets.Type.displayCutout() | android.view.WindowInsets.Type.ime());
      v.setPadding(i.left, i.top, i.right, i.bottom); return android.view.WindowInsets.CONSUMED;
    });
    setContentView(box);
    if (!signedIn(FIRST) && signedIn(SECOND)) host = SECOND;
    web.loadUrl("https://" + host + "/");
  }

  /** What the page may ask of the phone. Only our own addresses open in this window. */
  private class Phone {
    @JavascriptInterface public void ready() { runOnUiThread(new Runnable() { @Override public void run() {
      ready = true; swapped = false; openTarget();
      if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, 3);
      FirebaseMessaging.getInstance().getToken().addOnSuccessListener(MainActivity.this, token -> web.evaluateJavascript("window.noorToken && noorToken('" + token.replaceAll("[^\\w:.-]", "") + "')", null));
    } }); }
  }
  private void keepTarget(Intent i) {
    String page = i.getStringExtra("page"); long id = i.getLongExtra("id", 0);
    if (page != null && page.matches("[a-z]+") && id > 0) goTo = page + "'," + id;
    i.removeExtra("page");
  }
  private void openTarget() { if (!ready || goTo == null) return; web.evaluateJavascript("window.noorGo && noorGo('" + goTo + ")", null); goTo = null; }
  @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); keepTarget(i); openTarget(); }

  private static String permission(String resource) {
    if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource)) return Manifest.permission.RECORD_AUDIO;
    if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource)) return Manifest.permission.CAMERA;
    return null;
  }
  /** Gives the page the microphone and camera only as far as the person allowed them. */
  private void answer() {
    PermissionRequest r = asking; asking = null;
    if (r == null) return;
    for (String what : r.getResources()) { String p = permission(what); if (p == null || checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) { r.deny(); return; } }
    web.setKeepScreenOn(true);
    r.grant(r.getResources());
  }
  @Override public void onRequestPermissionsResult(int code, String[] names, int[] results) { if (code == 2) answer(); }

  @Override protected void onActivityResult(int code, int result, Intent data) {
    if (code != 1 || picking == null) return;
    picking.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
    picking = null;
  }

  @Override public void onBackPressed() { leave(); }
  private void leave() {
    web.evaluateJavascript("window.noorBack ? noorBack() : false", new ValueCallback<String>() {
      @Override public void onReceiveValue(String handled) { if ("true".equals(handled)) return;
        String at = web.getUrl();
        if (at != null && at.endsWith(".html") && web.canGoBack()) web.goBack(); else moveTaskToBack(true); }
    });
  }
  @Override protected void onPause() { super.onPause(); visible = false; web.setKeepScreenOn(false); web.onPause(); CookieManager.getInstance().flush(); }
  @Override protected void onResume() { super.onResume(); visible = true; getSystemService(NotificationManager.class).cancelAll(); web.onResume(); }
}
