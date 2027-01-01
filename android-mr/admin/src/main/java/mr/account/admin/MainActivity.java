package mr.account.admin;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.webkit.*;

/** The reseller's control panel (owner.html) as an app: open, close, and create companies. */
public class MainActivity extends Activity {
  private static final String HOST = "hesab.ahmed-2010122.workers.dev";
  private static final String URL = "https://" + HOST + "/owner.html";
  private WebView web;
  private String pendingSave; // backup text waiting for the user to pick where to save

  /** Lets the panel hand a backup file to Android's "save to…" picker (Drive, Files, etc.). */
  private class Saver {
    @JavascriptInterface public void save(final String name, final String text) {
      runOnUiThread(() -> {
        pendingSave = text;
        Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/json").putExtra(Intent.EXTRA_TITLE, name == null ? "backup.json" : name);
        try { startActivityForResult(i, 9); } catch (ActivityNotFoundException e) { pendingSave = null; web.post(() -> web.evaluateJavascript("window.toast&&toast('مفيش مكان لحفظ الملف',1)", null)); }
      });
    }
  }

  @Override protected void onActivityResult(int req, int res, Intent data) {
    super.onActivityResult(req, res, data);
    if (req != 9) return;
    final String text = pendingSave; pendingSave = null;
    if (res != RESULT_OK || data == null || data.getData() == null || text == null) return;
    try (java.io.OutputStream o = getContentResolver().openOutputStream(data.getData())) {
      if (o != null) { o.write(text.getBytes(java.nio.charset.StandardCharsets.UTF_8)); o.flush(); }
      web.post(() -> web.evaluateJavascript("window.toast&&toast('النسخة اتحفظت')", null));
    } catch (Exception e) { web.post(() -> web.evaluateJavascript("window.toast&&toast('مقدرناش نحفظ الملف',1)", null)); }
  }

  private static final String OFFLINE =
    "<html dir=rtl><meta name=viewport content='width=device-width,initial-scale=1'>"
    + "<body style='margin:0;min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:20px;background:#16232E;color:#fff;font:18px system-ui,-apple-system,sans-serif;text-align:center;padding:26px'>"
    + "<p style='margin:0'>مفيش اتصال بالنت.<br>اتأكد من الإنترنت وجرّب تاني.</p>"
    + "<button onclick='location.reload()' style='background:#EBA61E;color:#16232E;border:none;padding:14px 30px;border-radius:12px;font-size:17px;font-weight:700'>جرّب تاني</button></body></html>";

  @Override protected void onCreate(Bundle state) {
    super.onCreate(state);
    web = new WebView(this);
    web.setBackgroundColor(0xFF16232E);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setAllowFileAccess(false);
    web.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        Uri u = r.getUrl();
        if ("https".equals(u.getScheme()) && HOST.equals(u.getHost())) return false; // stay inside
        if ("https".equals(u.getScheme()) || "mailto".equals(u.getScheme()) || "whatsapp".equals(u.getScheme()) || "tel".equals(u.getScheme()))
          try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (ActivityNotFoundException e) { /* nothing to open it */ }
        return true;
      }
      @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
        if (r.isForMainFrame()) v.loadDataWithBaseURL("https://" + HOST + "/", OFFLINE, "text/html", "UTF-8", null);
      }
    });
    web.setWebChromeClient(new WebChromeClient());
    web.addJavascriptInterface(new Saver(), "Admin");

    android.widget.FrameLayout box = new android.widget.FrameLayout(this);
    box.setBackgroundColor(0xFF16232E);
    box.addView(web);
    if (Build.VERSION.SDK_INT >= 35) box.setOnApplyWindowInsetsListener((v, all) -> {
      android.graphics.Insets i = all.getInsets(android.view.WindowInsets.Type.systemBars() | android.view.WindowInsets.Type.displayCutout() | android.view.WindowInsets.Type.ime());
      v.setPadding(i.left, i.top, i.right, i.bottom); return android.view.WindowInsets.CONSUMED;
    });
    setContentView(box);
    if (Build.VERSION.SDK_INT >= 33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::leave);
    if (state == null) web.loadUrl(URL);
  }

  @Override protected void onSaveInstanceState(Bundle out) { super.onSaveInstanceState(out); web.saveState(out); }
  @Override protected void onRestoreInstanceState(Bundle in) { super.onRestoreInstanceState(in); web.restoreState(in); }

  @Override public void onBackPressed() { leave(); }
  private void leave() { if (web.canGoBack()) web.goBack(); else moveTaskToBack(true); }

  @Override protected void onPause() { super.onPause(); web.onPause(); CookieManager.getInstance().flush(); }
  @Override protected void onResume() { super.onResume(); web.onResume(); }
}
