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
import android.view.WindowInsets;
import android.graphics.Color;
import android.widget.Toast;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;

public class MainActivity extends Activity {
    private static final int REQUEST_EXPORT = 4101;
    private static final int REQUEST_IMPORT = 4102;
    private WebView webView;
    private String pendingExport;
    private String pendingAuthUrl;
    private boolean activityResumed = false;
    private int lifecycleGeneration = 0;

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
                intent.putExtra(Intent.EXTRA_TITLE, pendingExport.contains("\"format\":\"perepyk-business-save\"") ? "Perepyk-business-save.json" : "Perepyk-save.json");
                startActivityForResult(intent, REQUEST_EXPORT);
            });
        }

        @JavascriptInterface
        public void openAuthUrl(String url) {
            try {
                Uri uri = Uri.parse(url);
                if (!"https".equals(uri.getScheme())
                        || !"otefbqxfeeoepasxmqzg.supabase.co".equals(uri.getHost())
                        || !"/auth/v1/authorize".equals(uri.getPath())) {
                    throw new IllegalArgumentException("Недопустимый адрес авторизации");
                }
                runOnUiThread(() -> {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, uri));
                    } catch (Exception e) {
                        Toast.makeText(MainActivity.this, "Не удалось открыть браузер", Toast.LENGTH_LONG).show();
                    }
                });
            } catch (Exception e) {
                runOnUiThread(() -> Toast.makeText(MainActivity.this, "Ошибка запуска Google-входа", Toast.LENGTH_LONG).show());
            }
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
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        // Explicitly restore Android system bars; do not enter immersive mode.
        Window window = getWindow();
        window.clearFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS);
        window.getDecorView().setSystemUiVisibility(0);
        window.setNavigationBarColor(Color.BLACK);
        if (android.os.Build.VERSION.SDK_INT >= 29) window.setNavigationBarContrastEnforced(true);
        if (android.os.Build.VERSION.SDK_INT >= 30 && window.getInsetsController() != null) {
            window.getInsetsController().setSystemBarsBehavior(android.view.WindowInsetsController.BEHAVIOR_DEFAULT);
            window.getInsetsController().show(WindowInsets.Type.navigationBars());
        }
        webView = new WebView(this);
        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null);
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
            private boolean handleNavigation(String url) {
                Uri uri = Uri.parse(url);
                if ("file".equals(uri.getScheme())
                        && uri.getHost() == null
                        && uri.getPath() != null
                        && uri.getPath().startsWith("/android_asset/")) {
                    return false;
                }
                if ("https".equals(uri.getScheme())) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, uri));
                    } catch (Exception e) {
                        Toast.makeText(MainActivity.this, "Не удалось открыть ссылку", Toast.LENGTH_SHORT).show();
                    }
                }
                // Keep remote pages and untrusted schemes out of the WebView:
                // AndroidBridge is intentionally available only to bundled game assets.
                return true;
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return handleNavigation(url);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, android.webkit.WebResourceRequest request) {
                return handleNavigation(request.getUrl().toString());
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                deliverPendingAuthUrl();
            }
        });
        // Let Android manage the system navigation area. Do not shift the
        // WebView or add a duplicate bottom inset, which creates an untouchable strip.
        setContentView(webView);
        if (getIntent() != null && getIntent().getData() != null) {
            pendingAuthUrl = getIntent().getDataString();
        }
        webView.loadUrl("file:///android_asset/index.html");
    }

    private void deliverPendingAuthUrl() {
        if (webView == null || pendingAuthUrl == null) return;
        final String authUrl = pendingAuthUrl;
        pendingAuthUrl = null;
        final String quoted = JSONObject.quote(authUrl);
        webView.post(() -> webView.evaluateJavascript(
            "if (window.PerepykAuth && typeof window.PerepykAuth.handleCallback === 'function') {" +
            "window.PerepykAuth.handleCallback(" + quoted + "); true;" +
            "} else { false; }",
            value -> {
                if ("false".equals(value)) {
                    pendingAuthUrl = authUrl;
                }
            }
        ));
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (intent != null && intent.getData() != null) {
            pendingAuthUrl = intent.getDataString();
            deliverPendingAuthUrl();
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (resultCode != RESULT_OK || data == null || data.getData() == null) {
            pendingExport = null;
            return;
        }
        Uri uri = data.getData();
        if (requestCode == REQUEST_EXPORT) {
            writeExport(uri);
        } else if (requestCode == REQUEST_IMPORT) {
            readImport(uri);
        }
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
            // JSONObject.quote safely escapes the imported text before passing it to JavaScript.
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
    protected void onPause() {
        activityResumed = false;
        final int generation = ++lifecycleGeneration;
        if (webView != null) {
            webView.evaluateJavascript(
                "if(window.PerepykLifecycle&&typeof window.PerepykLifecycle.onBackground==='function'){window.PerepykLifecycle.onBackground();}",
                value -> {
                    if (webView != null && !activityResumed && generation == lifecycleGeneration) {
                        webView.onPause();
                        webView.pauseTimers();
                    }
                }
            );
        }
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        activityResumed = true;
        lifecycleGeneration++;
        if (webView != null) {
            webView.onResume();
            webView.resumeTimers();
            webView.evaluateJavascript(
                "if(window.PerepykLifecycle&&typeof window.PerepykLifecycle.onForeground==='function'){window.PerepykLifecycle.onForeground();}",
                null
            );
        }
    }

    @Override
    protected void onDestroy() {
        if (webView != null) { webView.onPause(); webView.pauseTimers(); webView.destroy(); webView = null; }
        super.onDestroy();
    }
}
