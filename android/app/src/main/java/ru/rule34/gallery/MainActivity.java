package ru.rule34.gallery;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebHistoryItem;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;

import com.chaquo.python.Python;
import com.chaquo.python.android.AndroidPlatform;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.URL;
import java.util.Locale;

/**
 * Оболочка приложения: копирует проект во внутреннюю папку, запускает
 * Python-сервер на 127.0.0.1 и показывает его страницу в WebView.
 */
public class MainActivity extends Activity {

    private static final String TAG = "Rule34";
    // Меняйте при обновлении файлов проекта: тогда они копируются заново.
    private static final String ASSET_VERSION = "2";
    private static final int FIRST_PORT = 8765;
    private static final int LAST_PORT = 8775;

    private WebView webView;
    private LinearLayout overlay;
    private TextView status;
    private ProgressBar spinner;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private String baseUrl;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        buildUi();
        // Python запускаем на главном потоке: так делает документация Chaquopy.
        if (!Python.isStarted()) {
            Python.start(new AndroidPlatform(this));
        }
        new Thread(this::boot, "boot").start();
    }

    private void buildUi() {
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#1B1B1F"));

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#1B1B1F"));
        configureWebView();
        root.addView(webView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setPadding(48, 48, 48, 48);

        spinner = new ProgressBar(this);
        box.addView(spinner);

        status = new TextView(this);
        status.setTextColor(Color.WHITE);
        status.setTextSize(16);
        status.setGravity(Gravity.CENTER);
        status.setPadding(0, 32, 0, 0);
        status.setText("Подготовка файлов…");
        box.addView(status);

        root.addView(box, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        overlay = box;

        setContentView(root);
        applyInsets(root);

        // Тёмный фон: белые значки часов и батареи видно на нём.
        if (Build.VERSION.SDK_INT >= 23) {
            getWindow().getDecorView().setSystemUiVisibility(0);
        }
    }

    /**
     * Android 15 рисует приложение под строкой состояния и панелью навигации.
     * Добавляем отступ, чтобы страница не уходила под них.
     */
    private void applyInsets(View root) {
        if (Build.VERSION.SDK_INT >= 30) {
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                Insets bars = insets.getInsets(
                        WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return insets;
            });
        } else {
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                view.setPadding(insets.getSystemWindowInsetLeft(),
                        insets.getSystemWindowInsetTop(),
                        insets.getSystemWindowInsetRight(),
                        insets.getSystemWindowInsetBottom());
                return insets;
            });
        }
        root.requestApplyInsets();
    }

    private void configureWebView() {
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        CookieManager cookieManager = CookieManager.getInstance();
        cookieManager.setAcceptCookie(true);
        // Cookie сессии должна пережить закрытие приложения: иначе вход
        // спрашивается заново.
        cookieManager.setAcceptThirdPartyCookies(webView, true);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if ("127.0.0.1".equals(uri.getHost())) {
                    return false;
                }
                // Внешние ссылки (посты rule34) открываем в браузере.
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                } catch (Exception ignored) {
                    // Подходящего приложения нет — остаёмся в WebView.
                }
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                overlay.setVisibility(LinearLayout.GONE);
                // Отступ от строки состояния уже даёт оболочка (applyInsets).
                // Без этого поиск прилипает ещё ниже на высоту строки состояния.
                view.evaluateJavascript(
                        "(function(){var s=document.createElement('style');" +
                        "s.textContent='.search-container{top:0 !important;}';" +
                        "document.head.appendChild(s);})();", null);
            }
        });
    }

    private void boot() {
        File projectDir = new File(getFilesDir(), "app");
        int port;
        try {
            copyAssets(projectDir);
            ui.post(() -> status.setText("Запуск сервера…"));

            port = freePort();
            String lang = Locale.getDefault().getLanguage();

            Thread python = new Thread(() -> {
                try {
                    Python.getInstance().getModule("android_entry")
                            .callAttr("start", projectDir.getAbsolutePath(), port, lang);
                } catch (Throwable error) {
                    Log.e(TAG, "server stopped", error);
                    fail("Сервер остановился: " + error.getMessage());
                }
            }, "python-server");
            python.setDaemon(true);
            python.start();
        } catch (Exception error) {
            Log.e(TAG, "boot failed", error);
            fail("Не удалось подготовить приложение: " + error.getMessage());
            return;
        }

        baseUrl = "http://127.0.0.1:" + port;
        if (!waitForServer(baseUrl)) {
            fail("Сервер не ответил за 60 секунд.");
            return;
        }
        // Открываем корень, а не /login: адрес /login всегда показывает форму
        // входа, поэтому сохранённые ключи не использовались и вход
        // спрашивался при каждом запуске.
        ui.post(() -> webView.loadUrl(baseUrl + "/"));
    }

    private boolean waitForServer(String base) {
        long deadline = System.currentTimeMillis() + 60_000;
        while (System.currentTimeMillis() < deadline) {
            try {
                HttpURLConnection connection =
                        (HttpURLConnection) new URL(base + "/api/app-language").openConnection();
                connection.setConnectTimeout(1000);
                connection.setReadTimeout(1000);
                int code = connection.getResponseCode();
                connection.disconnect();
                if (code == 200) {
                    return true;
                }
            } catch (Exception ignored) {
                // Сервер ещё поднимается.
            }
            try {
                Thread.sleep(300);
            } catch (InterruptedException error) {
                return false;
            }
        }
        return false;
    }

    private int freePort() throws IOException {
        for (int port = FIRST_PORT; port <= LAST_PORT; port++) {
            try (ServerSocket socket = new ServerSocket()) {
                socket.bind(new InetSocketAddress("127.0.0.1", port));
                return port;
            } catch (IOException busy) {
                Log.w(TAG, "port busy: " + port);
            }
        }
        throw new IOException("нет свободного порта");
    }

    private void copyAssets(File target) throws IOException {
        File marker = new File(target, ".asset-version");
        if (marker.isFile() && readMarker(marker).equals(ASSET_VERSION)) {
            return;
        }

        // Ключи, настройки и избранное лежат в R34/.secrets, а в APK этого
        // каталога нет. Перед заменой файлов проекта убираем его в сторону
        // и возвращаем на место после копирования — иначе обновление
        // стирало бы вход.
        File secrets = new File(target, "R34/.secrets");
        File backup = new File(getFilesDir(), "secrets-backup");
        boolean savedSecrets = false;
        if (secrets.isDirectory()) {
            deleteTree(backup);
            savedSecrets = secrets.renameTo(backup);
        }

        deleteTree(target);
        if (!target.mkdirs() && !target.isDirectory()) {
            throw new IOException("нет папки " + target);
        }
        copyAssetDir("project", target);

        if (savedSecrets) {
            File restored = new File(target, "R34/.secrets");
            deleteTree(restored);
            if (!backup.renameTo(restored)) {
                Log.w(TAG, "не удалось вернуть R34/.secrets");
            }
        }

        try (OutputStream out = new FileOutputStream(marker)) {
            out.write(ASSET_VERSION.getBytes("UTF-8"));
        }
    }

    private String readMarker(File marker) {
        try (InputStream in = new java.io.FileInputStream(marker)) {
            byte[] buffer = new byte[32];
            int read = in.read(buffer);
            return read > 0 ? new String(buffer, 0, read, "UTF-8") : "";
        } catch (IOException error) {
            return "";
        }
    }

    private void copyAssetDir(String assetPath, File target) throws IOException {
        String[] children = getAssets().list(assetPath);
        if (children == null || children.length == 0) {
            copyAssetFile(assetPath, target);
            return;
        }
        if (!target.mkdirs() && !target.isDirectory()) {
            throw new IOException("нет папки " + target);
        }
        for (String child : children) {
            copyAssetDir(assetPath + "/" + child, new File(target, child));
        }
    }

    private void copyAssetFile(String assetPath, File target) throws IOException {
        File parent = target.getParentFile();
        if (parent != null && !parent.mkdirs() && !parent.isDirectory()) {
            throw new IOException("нет папки " + parent);
        }
        try (InputStream in = getAssets().open(assetPath);
             OutputStream out = new FileOutputStream(target)) {
            byte[] buffer = new byte[64 * 1024];
            int read;
            while ((read = in.read(buffer)) != -1) {
                out.write(buffer, 0, read);
            }
        }
    }

    private void deleteTree(File file) {
        File[] children = file.listFiles();
        if (children != null) {
            for (File child : children) {
                deleteTree(child);
            }
        }
        //noinspection ResultOfMethodCallIgnored
        file.delete();
    }

    private void fail(String message) {
        ui.post(() -> {
            spinner.setVisibility(ProgressBar.GONE);
            status.setText(message);
        });
    }

    /**
     * Кнопка «назад». На страницу входа не возвращаем: если следующая
     * запись истории — вход, приложение закрывается.
     */
    @Override
    public void onBackPressed() {
        if (webView == null) {
            super.onBackPressed();
            return;
        }
        String current = webView.getUrl();
        if (current != null && current.contains("/login")) {
            finish();
            return;
        }
        if (webView.canGoBack()) {
            WebHistoryItem previous = previousItem();
            if (previous != null && previous.getUrl() != null
                    && previous.getUrl().contains("/login")) {
                finish();
                return;
            }
            webView.goBack();
            return;
        }
        super.onBackPressed();
    }

    private WebHistoryItem previousItem() {
        WebHistoryItem item = null;
        try {
            int index = webView.copyBackForwardList().getCurrentIndex() - 1;
            if (index >= 0) {
                item = webView.copyBackForwardList().getItemAtIndex(index);
            }
        } catch (Exception ignored) {
            // Истории нет — просто выходим.
        }
        return item;
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.destroy();
        }
        // Сбрасываем cookie на диск: без этого WebView может потерять
        // сессию при следующем запуске.
        CookieManager.getInstance().flush();
        super.onDestroy();
    }
}
