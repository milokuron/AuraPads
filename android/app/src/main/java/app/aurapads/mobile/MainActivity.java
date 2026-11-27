package app.aurapads.mobile;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.res.AssetManager;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Base64;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.Collections;
import java.util.Map;

public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final int CHOOSE_FILE = 100;
    private static final int SAVE_FILE = 101;
    private WebView webView;
    private ValueCallback<Uri[]> fileChoice;
    private final ExportBridge exports = new ExportBridge();

    @Override
    public void onCreate(Bundle state) {
        super.onCreate(state);
        FrameLayout content = new FrameLayout(this);
        content.setBackgroundColor(0xff100c21);
        webView = new WebView(this);
        content.addView(webView, new FrameLayout.LayoutParams(-1, -1));
        if (Build.VERSION.SDK_INT >= 35) {
            content.setOnApplyWindowInsetsListener((view, insets) -> {
                Insets safe = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                view.setPadding(safe.left, safe.top, safe.right, safe.bottom);
                return insets;
            });
        }
        setContentView(content);
        webView.getSettings().setJavaScriptEnabled(true);
        webView.getSettings().setDomStorageEnabled(true);
        webView.getSettings().setAllowFileAccess(false);
        webView.getSettings().setMediaPlaybackRequiresUserGesture(true);
        webView.addJavascriptInterface(exports, "AuraPadsAndroid");
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !isAppUrl(request.getUrl());
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (!isAppUrl(url) || !"GET".equals(request.getMethod())) return missing();
                String path = url.getPath();
                if (path == null || path.equals("/")) path = "/index.html";
                if (path.contains("..") || path.contains("\\")) return missing();
                try {
                    InputStream file = getAssets().open(path.substring(1), AssetManager.ACCESS_STREAMING);
                    String type = mimeType(path);
                    String encoding = type.startsWith("text/") ? "UTF-8" : null;
                    Map<String, String> headers = path.endsWith(".html")
                        ? Collections.singletonMap("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; worker-src 'self' blob:; frame-src 'none'; object-src 'none'")
                        : Collections.emptyMap();
                    return new WebResourceResponse(type, encoding, 200, "OK", headers, file);
                } catch (IOException error) {
                    return missing();
                }
            }
        });
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileChoice != null) fileChoice.onReceiveValue(null);
                fileChoice = callback;
                try {
                    startActivityForResult(params.createIntent(), CHOOSE_FILE);
                } catch (ActivityNotFoundException error) {
                    fileChoice = null;
                    callback.onReceiveValue(null);
                }
                return true;
            }
        });
        webView.loadUrl("https://" + HOST + "/");
    }

    private static boolean isAppUrl(Uri uri) {
        return "https".equals(uri.getScheme()) && HOST.equals(uri.getHost()) && uri.getPort() == -1;
    }

    private static WebResourceResponse missing() {
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not found", Collections.emptyMap(), null);
    }

    private static String mimeType(String path) {
        if (path.endsWith(".html")) return "text/html";
        if (path.endsWith(".js")) return "text/javascript";
        if (path.endsWith(".css")) return "text/css";
        if (path.endsWith(".png")) return "image/png";
        if (path.endsWith(".webp")) return "image/webp";
        if (path.endsWith(".svg")) return "image/svg+xml";
        if (path.endsWith(".woff2")) return "font/woff2";
        return "application/octet-stream";
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == CHOOSE_FILE && fileChoice != null) {
            fileChoice.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultCode, data));
            fileChoice = null;
        } else if (requestCode == SAVE_FILE) {
            exports.saveTo(resultCode == RESULT_OK && data != null ? data.getData() : null);
        }
    }

    @Override
    protected void onDestroy() {
        exports.abort();
        webView.removeJavascriptInterface("AuraPadsAndroid");
        webView.destroy();
        super.onDestroy();
    }

    private final class ExportBridge {
        private File file;
        private FileOutputStream stream;
        private String filename;
        private boolean saving;

        @JavascriptInterface
        public synchronized boolean begin(String name) {
            if (file != null || name == null || !name.matches("[^/\\\\\\p{Cntrl}]{1,140}\\.(zip|wav|json)")) return false;
            try {
                file = File.createTempFile("export-", ".tmp", getCacheDir());
                stream = new FileOutputStream(file);
                filename = name;
                return true;
            } catch (IOException error) {
                abort();
                return false;
            }
        }

        @JavascriptInterface
        public synchronized boolean append(String chunk) {
            if (stream == null || chunk == null || chunk.length() > 180_000) return false;
            try {
                stream.write(Base64.decode(chunk, Base64.NO_WRAP));
                return true;
            } catch (IOException | IllegalArgumentException error) {
                abort();
                return false;
            }
        }

        @JavascriptInterface
        public synchronized boolean finish() {
            if (stream == null) return false;
            try {
                stream.close();
                stream = null;
            } catch (IOException error) {
                abort();
                return false;
            }
            saving = true;
            String name = filename;
            String type = name.endsWith(".zip") ? "application/zip" :
                name.endsWith(".wav") ? "audio/wav" : "application/json";
            runOnUiThread(() -> {
                if (isFinishing() || isDestroyed()) return;
                Intent select = new Intent(Intent.ACTION_CREATE_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE).setType(type)
                    .putExtra(Intent.EXTRA_TITLE, name);
                try {
                    startActivityForResult(select, SAVE_FILE);
                } catch (ActivityNotFoundException error) {
                    complete("No se pudo abrir el selector de archivos.");
                }
            });
            return true;
        }

        @JavascriptInterface
        public synchronized void abort() {
            if (stream != null) {
                try { stream.close(); } catch (IOException ignored) { }
            }
            if (file != null) file.delete();
            stream = null;
            file = null;
            saving = false;
        }

        synchronized void saveTo(Uri uri) {
            if (!saving) return;
            if (uri == null) {
                complete("Exportación cancelada.");
                return;
            }
            File pending = file;
            new Thread(() -> {
                String error = null;
                try (InputStream from = new FileInputStream(pending);
                     OutputStream to = getContentResolver().openOutputStream(uri, "w")) {
                    if (to == null) throw new IOException("Missing output stream");
                    byte[] buffer = new byte[128 * 1024];
                    int count;
                    while ((count = from.read(buffer)) != -1) to.write(buffer, 0, count);
                } catch (IOException | SecurityException failure) {
                    error = "No se pudo guardar el archivo.";
                }
                complete(error);
            }, "aurapads-export").start();
        }

        private void complete(String error) {
            abort();
            String detail = error == null ? "null" : JSONObject.quote(error);
            runOnUiThread(() -> {
                if (!isDestroyed()) webView.evaluateJavascript(
                    "window.dispatchEvent(new CustomEvent('aurapads-export',{detail:" + detail + "}))", null);
            });
        }
    }
}
