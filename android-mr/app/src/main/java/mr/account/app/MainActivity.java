package mr.account.app;

import android.app.Activity;
import android.Manifest;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.webkit.*;

/**
 * Mr Account as an app. Each company opens its own link once; the app remembers it.
 * Only the accounts site opens inside the app; any other link opens in the browser.
 */
public class MainActivity extends Activity {
  private static final String HOST = "hesab.ahmed-2010122.workers.dev";
  private WebView web;
  private SharedPreferences prefs;
  private boolean onSetup;   // the paste-your-link screen is showing
  private boolean dropSetup; // drop the setup page from history once the company opens
  private PermissionRequest camAsk; // a page waiting for camera (barcode scanning)

  private static final String SETUP =
    "<html dir=rtl><meta name=viewport content='width=device-width,initial-scale=1'>"
    + "<body style='margin:0;min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;background:#16232E;color:#fff;font:16px system-ui,-apple-system,sans-serif;text-align:center;padding:26px;box-sizing:border-box'>"
    + "<h1 style='margin:0;font-size:30px;color:#EBA61E'>Mr&nbsp;Account</h1>"
    + "<p style='margin:0;opacity:.85;max-width:330px;line-height:1.6'>الصق رابط شركتك اللي وصلك، والتطبيق هيفتح على حسابك على طول في كل مرة.</p>"
    + "<input id=u dir=ltr placeholder='https://...?c=...' autocapitalize=off autocorrect=off spellcheck=false style='width:100%;max-width:340px;padding:15px;border-radius:12px;border:none;font-size:15px;box-sizing:border-box'>"
    + "<button onclick='go()' style='background:#EBA61E;color:#16232E;border:none;padding:15px 34px;border-radius:12px;font-size:18px;font-weight:700'>افتح</button>"
    + "<p id=e style='color:#ff9a9a;margin:0;min-height:20px'></p>"
    + "<script>function go(){var v=document.getElementById('u').value.trim();if(!v){bad('الصق الرابط الأول');return}Mr.open(v)}"
    + "function bad(m){document.getElementById('e').textContent=m}</script></body></html>";

  private static final String OFFLINE =
    "<html dir=rtl><meta name=viewport content='width=device-width,initial-scale=1'>"
    + "<body style='margin:0;min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:20px;background:#16232E;color:#fff;font:18px system-ui,-apple-system,sans-serif;text-align:center;padding:26px'>"
    + "<p style='margin:0'>مفيش اتصال بالنت.<br>اتأكد من الإنترنت وجرّب تاني.</p>"
    + "<button onclick='Mr.retry()' style='background:#EBA61E;color:#16232E;border:none;padding:14px 30px;border-radius:12px;font-size:17px;font-weight:700'>جرّب تاني</button>"
    + "<button onclick='Mr.reset()' style='background:none;color:#EBA61E;border:none;font-size:15px;text-decoration:underline'>تغيير رابط الشركة</button>"
    + "</body></html>";

  @Override protected void onCreate(Bundle state) {
    super.onCreate(state);
    prefs = getSharedPreferences("mr", Context.MODE_PRIVATE);
    web = new WebView(this);
    web.setBackgroundColor(0xFF16232E);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setAllowFileAccess(false);
    s.setMediaPlaybackRequiresUserGesture(false);
    web.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        Uri u = r.getUrl();
        if ("https".equals(u.getScheme()) && HOST.equals(u.getHost())) return false; // stay inside
        if ("tel".equals(u.getScheme())) open(new Intent(Intent.ACTION_DIAL, u));
        else if ("https".equals(u.getScheme()) || "mailto".equals(u.getScheme()) || "whatsapp".equals(u.getScheme()))
          open(new Intent(Intent.ACTION_VIEW, u));
        return true;
      }
      @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
        if (!r.isForMainFrame() || onSetup) return;
        v.loadDataWithBaseURL("https://" + HOST + "/", OFFLINE, "text/html", "UTF-8", null);
      }
      @Override public void onPageFinished(WebView v, String url) {
        if (dropSetup) { dropSetup = false; v.clearHistory(); } // the paste screen must not be a back target
        v.evaluateJavascript("window.print=function(){if(window.Mr&&Mr.print)Mr.print();};", null); // WebView has no print of its own
      }
    });
    web.setWebChromeClient(new WebChromeClient() {
      @Override public void onPermissionRequest(final PermissionRequest r) {
        runOnUiThread(() -> {
          boolean wantsCamera = false;
          for (String res : r.getResources()) if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(res)) wantsCamera = true;
          if (!wantsCamera || !HOST.equals(r.getOrigin().getHost())) { r.deny(); return; } // only our site, camera only
          if (camAsk != null) camAsk.deny();
          camAsk = r;
          if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) grantCamera();
          else requestPermissions(new String[] { Manifest.permission.CAMERA }, 7);
        });
      }
      @Override public void onPermissionRequestCanceled(PermissionRequest r) { if (camAsk == r) camAsk = null; }
    });
    web.addJavascriptInterface(new Bridge(), "Mr");

    android.widget.FrameLayout box = new android.widget.FrameLayout(this);
    box.setBackgroundColor(0xFF16232E);
    box.addView(web);
    if (Build.VERSION.SDK_INT >= 35) box.setOnApplyWindowInsetsListener((v, all) -> {
      android.graphics.Insets i = all.getInsets(android.view.WindowInsets.Type.systemBars() | android.view.WindowInsets.Type.displayCutout() | android.view.WindowInsets.Type.ime());
      v.setPadding(i.left, i.top, i.right, i.bottom); return android.view.WindowInsets.CONSUMED;
    });
    setContentView(box);
    if (Build.VERSION.SDK_INT >= 33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::leave);

    String fromLink = linkFrom(getIntent());
    if (fromLink != null) openCompany(fromLink);
    else { String saved = prefs.getString("url", null); if (saved != null) loadCompany(saved); else showSetup(); }
  }

  private void open(Intent i) { try { startActivity(i); } catch (ActivityNotFoundException e) { /* nothing to open it */ } }

  private void grantCamera() { PermissionRequest r = camAsk; camAsk = null; if (r != null) r.grant(new String[] { PermissionRequest.RESOURCE_VIDEO_CAPTURE }); }
  private void doPrint() {
    try {
      android.print.PrintManager pm = (android.print.PrintManager) getSystemService(PRINT_SERVICE);
      if (pm == null) return;
      pm.print("Mr Account", web.createPrintDocumentAdapter("Mr Account"), new android.print.PrintAttributes.Builder().build());
    } catch (Exception e) { /* no print service on this device */ }
  }
  @Override public void onRequestPermissionsResult(int code, String[] names, int[] results) {
    if (code != 7) return;
    if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) grantCamera();
    else if (camAsk != null) { camAsk.deny(); camAsk = null; }
  }

  /** A company link the app was opened with, or null. */
  private String linkFrom(Intent i) {
    if (i == null || !Intent.ACTION_VIEW.equals(i.getAction())) return null;
    Uri u = i.getData();
    return (u != null && "https".equals(u.getScheme()) && HOST.equals(u.getHost())) ? u.toString() : null;
  }

  private void showSetup() { onSetup = true; web.loadDataWithBaseURL("https://" + HOST + "/", SETUP, "text/html", "UTF-8", null); }
  private void loadCompany(String url) { onSetup = false; web.loadUrl(url); }
  private void openCompany(String url) { prefs.edit().putString("url", url).apply(); dropSetup = true; loadCompany(url); }

  /** What the setup and offline pages may ask of the app. */
  private class Bridge {
    @JavascriptInterface public void open(final String raw) { runOnUiThread(() -> {
      String link = raw == null ? "" : raw.trim(), url = null;
      int h = link.indexOf(HOST);
      if (h >= 0) { String rest = link.substring(h + HOST.length()); if (!rest.startsWith("/")) rest = "/" + rest; url = "https://" + HOST + rest; }
      else { String c = link.toUpperCase().replaceAll("[^A-Z0-9]", ""); if (c.length() == 12) url = "https://" + HOST + "/?c=" + c.substring(0, 4) + "-" + c.substring(4, 8) + "-" + c.substring(8, 12); }
      if (url == null) { web.evaluateJavascript("bad('الرابط مش مظبوط. الصق الرابط كامل زي ما وصلك.')", null); return; }
      openCompany(url);
    }); }
    @JavascriptInterface public void print() { runOnUiThread(() -> doPrint()); }
    @JavascriptInterface public void retry() { runOnUiThread(() -> { String saved = prefs.getString("url", null); if (saved != null) loadCompany(saved); else showSetup(); }); }
    @JavascriptInterface public void reset() { runOnUiThread(() -> { prefs.edit().remove("url").apply(); showSetup(); }); }
  }

  @Override protected void onNewIntent(Intent i) {
    super.onNewIntent(i);
    String fromLink = linkFrom(i);
    if (fromLink != null) openCompany(fromLink);
  }

  @Override public void onBackPressed() { leave(); }
  private void leave() {
    if (!onSetup && web.canGoBack()) web.goBack();
    else moveTaskToBack(true);
  }

  @Override protected void onPause() { super.onPause(); web.onPause(); CookieManager.getInstance().flush(); }
  @Override protected void onResume() { super.onResume(); web.onResume(); }
}
