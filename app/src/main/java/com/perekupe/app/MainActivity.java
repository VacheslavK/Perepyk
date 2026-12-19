package com.perekupe.app;

import android.app.Activity;
import android.os.Bundle;
import android.content.Intent;
import android.net.Uri;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.widget.Toast;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;

public class MainActivity extends Activity {
    private static final int REQUEST_EXPORT = 4101;
    private static final int REQUEST_IMPORT = 4102;
    private static final String AUTH_SCHEME = "com.perekupe.app";
    private static final String AUTH_HOST = "auth-callback";
    private static final String SUPABASE_HOST = "otefbqxfeeoepasxmqzg.supabase.co";
    private WebView webView;
    private String pendingExport;
    private String pendingAuthCode;
    private boolean pageLoaded = false;

    private class AndroidBridge {
        @JavascriptInterface
        public void exportSave(String json) {
            if (json == null || json.length() > 15000000) {
                runOnUiThread(() -> Toast.makeText(MainActivity.this, "Файл слишком большой", Toast.LENGTH_SHORT).show());
                return;
            }
            pendingExport = json;
            runOnUiThread(() -> {
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("application/json");
                intent.putExtra(Intent.EXTRA_TITLE, "Perepyk-save.json");
                startActivityForResult(intent, REQUEST_EXPORT);
            });
        }

        @JavascriptInterface
        public void importSave() {
            runOnUiThread(() -> {
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("*/*");
                startActivityForResult(intent, REQUEST_IMPORT);
            });
        }

        @JavascriptInterface
        public void openExternal(String url) {
            runOnUiThread(() -> {
                try {
                    Uri uri = Uri.parse(url);
                    if (!"https".equalsIgnoreCase(uri.getScheme())
                            || !SUPABASE_HOST.equalsIgnoreCase(uri.getHost())
                            || !"/auth/v1/authorize".equals(uri.getPath())) {
                        throw new SecurityException("Недопустимая ссылка авторизации");
                    }
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this, "Не удалось открыть Google-вход: " + e.getMessage(), Toast.LENGTH_LONG).show();
                }
            });
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        getWindow().setFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN,
                             WindowManager.LayoutParams.FLAG_FULLSCREEN);
        webView = new WebView(this);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        webView.addJavascriptInterface(new AndroidBridge(), "AndroidBridge");
        webView.setWebChromeClient(new WebChromeClient());
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                pageLoaded = true;
                dispatchPendingAuthCode();
            }
        });
        setContentView(webView);
        handleAuthIntent(getIntent());
        webView.loadUrl("file:///android_asset/index.html");
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleAuthIntent(intent);
    }

    private void handleAuthIntent(Intent intent) {
        if (intent == null || intent.getData() == null) return;
        Uri uri = intent.getData();
        if (!AUTH_SCHEME.equals(uri.getScheme()) || !AUTH_HOST.equals(uri.getHost())) return;
        String code = uri.getQueryParameter("code");
        if (code != null && !code.isEmpty()) {
            pendingAuthCode = code;
            dispatchPendingAuthCode();
        } else {
            String error = uri.getQueryParameter("error_description");
            Toast.makeText(this, error == null ? "Не удалось завершить вход Google" : error, Toast.LENGTH_LONG).show();
        }
    }

    private void dispatchPendingAuthCode() {
        if (webView == null || !pageLoaded || pendingAuthCode == null) return;
        String code = pendingAuthCode;
        String quoted = JSONObject.quote(code);
        webView.post(() -> webView.evaluateJavascript(
            "window.PerepykAuth&&window.PerepykAuth.exchangeCode(" + quoted + ")",
            value -> {
                if (value != null && value.contains("AUTH_HANDLER_MISSING")) {
                    Toast.makeText(MainActivity.this, "Обнови экран игры и повтори вход", Toast.LENGTH_LONG).show();
                }
            }
        ));
        pendingAuthCode = null;
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (resultCode != RESULT_OK || data == null || data.getData() == null) {
            pendingExport = null;
            return;
        }
        Uri uri = data.getData();
        if (requestCode == REQUEST_EXPORT) writeExport(uri);
        else if (requestCode == REQUEST_IMPORT) readImport(uri);
    }

    private void writeExport(Uri uri) {
        if (pendingExport == null) return;
        try (OutputStream out = getContentResolver().openOutputStream(uri)) {
            if (out == null) throw new Exception("Не удалось открыть файл");
            out.write(pendingExport.getBytes(StandardCharsets.UTF_8));
            out.flush();
            Toast.makeText(this, "Сохранение экспортировано", Toast.LENGTH_LONG).show();
        } catch (Exception e) {
            Toast.makeText(this, "Ошибка экспорта: " + e.getMessage(), Toast.LENGTH_LONG).show();
        } finally {
            pendingExport = null;
        }
    }

    private void readImport(Uri uri) {
        try (InputStream in = getContentResolver().openInputStream(uri);
             ByteArrayOutputStream buffer = new ByteArrayOutputStream()) {
            if (in == null) throw new Exception("Не удалось открыть файл");
            byte[] chunk = new byte[8192];
            int count;
            while ((count = in.read(chunk)) != -1) {
                if (buffer.size() + count > 15000000) throw new Exception("Файл слишком большой");
                buffer.write(chunk, 0, count);
            }
            String json = new String(buffer.toByteArray(), StandardCharsets.UTF_8);
            String quoted = JSONObject.quote(json);
            runOnUiThread(() -> {
                if (webView == null) {
                    Toast.makeText(MainActivity.this, "Игра закрыта: файл не передан", Toast.LENGTH_LONG).show();
                    return;
                }
                webView.post(() -> webView.evaluateJavascript(
                    "(function(){if(typeof window.onNativeImportFile!=='function')return 'HANDLER_MISSING';" +
                    "window.onNativeImportFile(" + quoted + ");return 'DELIVERED';})()",
                    value -> {
                        if ("\"HANDLER_MISSING\"".equals(value)) {
                            Toast.makeText(MainActivity.this, "Не удалось передать файл игре. Перезапусти Perepyk и повтори импорт.", Toast.LENGTH_LONG).show();
                        }
                    }
                ));
            });
        } catch (Exception e) {
            Toast.makeText(this, "Ошибка чтения: " + e.getMessage(), Toast.LENGTH_LONG).show();
        }
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) webView.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        if (webView != null) { webView.destroy(); webView = null; }
        super.onDestroy();
    }
}
