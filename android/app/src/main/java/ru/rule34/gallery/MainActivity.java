package ru.rule34.gallery;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.DownloadManager;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.DownloadListener;
import android.webkit.JavascriptInterface;
import android.webkit.JsResult;
import android.webkit.URLUtil;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebHistoryItem;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import com.chaquo.python.Python;
import com.chaquo.python.android.AndroidPlatform;

import org.json.JSONObject;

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
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/**
 * Оболочка приложения: копирует проект во внутреннюю папку, запускает
 * Python-сервер на 127.0.0.1 и показывает его страницу в WebView.
 */
public class MainActivity extends Activity {

    private static final String TAG = "Rule34";
    // Меняйте при обновлении файлов проекта: тогда они копируются заново.
    private static final String ASSET_VERSION = "4";
    // Один постоянный порт: адрес страницы не меняется, значит localStorage
    // (все настройки) живёт между запусками.
    private static final int FIRST_PORT = 8765;
    private static final int LAST_PORT = 8775;

    // Сервер один на процесс. Activity может создаться заново, пока старый
    // сервер жив — второй поднимать нельзя, иначе два сервера на разных
    // портах и два разных localStorage.
    private static volatile int runningPort;
    private static volatile boolean serverReady;

    private WebView webView;
    private FrameLayout content;
    private FrameLayout fullscreenContainer;
    private View customView;
    private WebChromeClient.CustomViewCallback customViewCallback;
    private LinearLayout overlay;
    private TextView status;
    private ProgressBar spinner;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private String baseUrl;
    private int updatePercent = -1;
    private File pendingApk;
    // Пока скрыты системные полосы, отступы не нужны: страница на весь экран.
    private boolean immersive;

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

        // content получает отступы системных полос, а полноэкранное видео
        // показывается во fullscreenContainer поверх всего — без отступов.
        content = new FrameLayout(this);
        root.addView(content, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#1B1B1F"));
        configureWebView();
        content.addView(webView, new FrameLayout.LayoutParams(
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

        content.addView(box, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        overlay = box;

        fullscreenContainer = new FrameLayout(this);
        fullscreenContainer.setBackgroundColor(Color.BLACK);
        fullscreenContainer.setVisibility(View.GONE);
        root.addView(fullscreenContainer, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        setContentView(root);
        applyInsets(content);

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
                if (immersive) {
                    view.setPadding(0, 0, 0, 0);
                    return insets;
                }
                Insets bars = insets.getInsets(
                        WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return insets;
            });
        } else {
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                if (immersive) {
                    view.setPadding(0, 0, 0, 0);
                    return insets;
                }
                view.setPadding(insets.getSystemWindowInsetLeft(),
                        insets.getSystemWindowInsetTop(),
                        insets.getSystemWindowInsetRight(),
                        insets.getSystemWindowInsetBottom());
                return insets;
            });
        }
        root.requestApplyInsets();
    }

    /** Пересчитать отступы после того, как полосы скрылись или вернулись. */
    private void pullContentInsets() {
        if (content != null) {
            content.requestApplyInsets();
        }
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

        // Классы моста должны быть public: методы private-класса WebView
        // не отдаёт в JavaScript, и вызовы молча падают.
        webView.addJavascriptInterface(new UpdateBridge(this), "R34AppUpdate");
        webView.addJavascriptInterface(new FullscreenBridge(this), "R34AppShell");
        webView.addJavascriptInterface(new ClipboardBridge(this), "R34Clipboard");
        webView.addJavascriptInterface(new DownloadBridge(this), "R34Download");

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

        // Без WebChromeClient WebView не умеет ни полноэкранный режим
        // (onShowCustomView), ни всплывающие окна alert/confirm — кнопка
        // «на весь экран» показывала ошибку.
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onShowCustomView(View view, CustomViewCallback callback) {
                showCustomView(view, callback);
            }

            @Override
            public void onHideCustomView() {
                hideCustomView();
            }

            @Override
            public boolean onJsAlert(WebView view, String url, String message, JsResult result) {
                new AlertDialog.Builder(MainActivity.this)
                        .setMessage(message)
                        .setPositiveButton(android.R.string.ok, (d, w) -> result.confirm())
                        .setOnCancelListener(d -> result.cancel())
                        .show();
                return true;
            }

            @Override
            public boolean onJsConfirm(WebView view, String url, String message, JsResult result) {
                new AlertDialog.Builder(MainActivity.this)
                        .setMessage(message)
                        .setPositiveButton(android.R.string.ok, (d, w) -> result.confirm())
                        .setNegativeButton(android.R.string.cancel, (d, w) -> result.cancel())
                        .setOnCancelListener(d -> result.cancel())
                        .show();
                return true;
            }
        });

        // Кнопка «Скачать» работает через <a download>, а WebView без
        // DownloadListener такие ссылки просто игнорирует.
        webView.setDownloadListener(new DownloadListener() {
            @Override
            public void onDownloadStart(String url, String userAgent, String contentDisposition,
                                        String mimeType, long contentLength) {
                startDownload(url, userAgent, contentDisposition, mimeType);
            }
        });
    }

    // Android 9 и ниже пишет в общую папку «Загрузки» только с разрешением.
    private static final int REQUEST_WRITE_STORAGE = 41;
    private static final int REQUEST_NOTIFICATIONS = 42;
    private String[] pendingDownload;

    private void startDownload(String url, String userAgent, String contentDisposition,
                               String mimeType) {
        // Android 13+: без разрешения не будет уведомления о загрузке.
        if (Build.VERSION.SDK_INT >= 33
                && checkSelfPermission("android.permission.POST_NOTIFICATIONS")
                != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"},
                    REQUEST_NOTIFICATIONS);
        }
        if (Build.VERSION.SDK_INT < 29
                && checkSelfPermission(android.Manifest.permission.WRITE_EXTERNAL_STORAGE)
                != PackageManager.PERMISSION_GRANTED) {
            pendingDownload = new String[]{url, userAgent, contentDisposition, mimeType};
            requestPermissions(
                    new String[]{android.Manifest.permission.WRITE_EXTERNAL_STORAGE},
                    REQUEST_WRITE_STORAGE);
            return;
        }
        enqueueDownload(url, userAgent, contentDisposition, mimeType);
    }

    private void enqueueDownload(String url, String userAgent, String contentDisposition,
                                 String mimeType) {
        try {
            String name = URLUtil.guessFileName(url, contentDisposition, mimeType);
            DownloadManager.Request request = new DownloadManager.Request(Uri.parse(url));
            request.setMimeType(mimeType);
            request.addRequestHeader("User-Agent", userAgent);
            request.setNotificationVisibility(
                    DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            // Картинки и видео кладём в "Галерею" (Pictures/Movies): их
            // увидят галереи телефона, а не только файловый менеджер.
            String dir = Environment.DIRECTORY_DOWNLOADS;
            String toast = "Скачивание: ";
            if (mimeType != null && mimeType.startsWith("image/")) {
                dir = Environment.DIRECTORY_PICTURES;
                toast = "В галерею: ";
            } else if (mimeType != null && mimeType.startsWith("video/")) {
                dir = Environment.DIRECTORY_MOVIES;
                toast = "В галерею: ";
            }
            request.setDestinationInExternalPublicDir(dir, name);
            DownloadManager manager = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
            manager.enqueue(request);
            Toast.makeText(this, toast + name, Toast.LENGTH_SHORT).show();
        } catch (Exception error) {
            Log.e(TAG, "download failed", error);
            Toast.makeText(this, "Не удалось начать скачивание", Toast.LENGTH_SHORT).show();
        }
    }

    // ── Скачивание с показом процентов ──────────────────────────────
    //
    // Страница просит скачать файл и потом спрашивает, сколько байт уже
    // получено. Качает по-прежнему DownloadManager: файл попадает в общую
    // галерею и появляется в уведомлениях, а память приложения не растёт.

    private long startMediaDownload(String url, String name) {
        if (url == null || name == null || name.isEmpty()) {
            return -1;
        }
        // Android 9 и ниже без разрешения на запись DownloadManager не сможет
        // положить файл в общую папку — тогда страница скачает обычной ссылкой.
        if (Build.VERSION.SDK_INT < 29
                && checkSelfPermission(android.Manifest.permission.WRITE_EXTERNAL_STORAGE)
                != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(
                    new String[]{android.Manifest.permission.WRITE_EXTERNAL_STORAGE},
                    REQUEST_WRITE_STORAGE);
            return -1;
        }
        if (Build.VERSION.SDK_INT >= 33
                && checkSelfPermission("android.permission.POST_NOTIFICATIONS")
                != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"},
                    REQUEST_NOTIFICATIONS);
        }
        try {
            String lower = name.toLowerCase();
            String dir = Environment.DIRECTORY_DOWNLOADS;
            if (lower.endsWith(".jpg") || lower.endsWith(".jpeg") || lower.endsWith(".png")
                    || lower.endsWith(".gif") || lower.endsWith(".webp")) {
                dir = Environment.DIRECTORY_PICTURES;
            } else if (lower.endsWith(".mp4") || lower.endsWith(".webm")
                    || lower.endsWith(".mov")) {
                dir = Environment.DIRECTORY_MOVIES;
            }
            DownloadManager.Request request =
                    new DownloadManager.Request(Uri.parse(baseUrl + url));
            request.setNotificationVisibility(
                    DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            request.setDestinationInExternalPublicDir(dir, name);
            DownloadManager manager = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
            return manager.enqueue(request);
        } catch (Exception error) {
            Log.e(TAG, "media download failed", error);
            return -1;
        }
    }

    /** Состояние загрузки в виде JSON: state, done, total. */
    private String mediaDownloadStatus(long id) {
        try {
            DownloadManager manager = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
            Cursor cursor = manager.query(new DownloadManager.Query().setFilterById(id));
            if (cursor == null) {
                return "{\"state\":\"missing\",\"done\":0,\"total\":0}";
            }
            try {
                if (!cursor.moveToFirst()) {
                    return "{\"state\":\"missing\",\"done\":0,\"total\":0}";
                }
                int status = cursor.getInt(
                        cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
                long done = cursor.getLong(
                        cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR));
                long total = cursor.getLong(
                        cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES));
                String state;
                if (status == DownloadManager.STATUS_SUCCESSFUL) {
                    state = "done";
                } else if (status == DownloadManager.STATUS_FAILED) {
                    state = "failed";
                } else if (status == DownloadManager.STATUS_RUNNING) {
                    state = "running";
                } else {
                    state = "pending";
                }
                return "{\"state\":\"" + state + "\",\"done\":" + Math.max(0, done)
                        + ",\"total\":" + Math.max(0, total) + "}";
            } finally {
                cursor.close();
            }
        } catch (Exception error) {
            Log.e(TAG, "media download status failed", error);
            return "{\"state\":\"failed\",\"done\":0,\"total\":0}";
        }
    }

    /** Мост window.R34Download: скачивание с процентами для кнопки «Скачать». */
    public static class DownloadBridge {
        private final MainActivity activity;

        DownloadBridge(MainActivity activity) {
            this.activity = activity;
        }

        @JavascriptInterface
        public long start(String url, String name) {
            return activity.startMediaDownload(url, name);
        }

        @JavascriptInterface
        public String status(long id) {
            return activity.mediaDownloadStatus(id);
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions,
                                           int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQUEST_WRITE_STORAGE && pendingDownload != null) {
            boolean granted = grantResults.length > 0
                    && grantResults[0] == PackageManager.PERMISSION_GRANTED;
            String[] job = pendingDownload;
            pendingDownload = null;
            if (granted) {
                enqueueDownload(job[0], job[1], job[2], job[3]);
            } else {
                Toast.makeText(this, "Нужно разрешение на запись, чтобы сохранить файл",
                        Toast.LENGTH_LONG).show();
            }
        }
    }

    // ── Полноэкранный режим (видео и просмотр медиа) ─────────────────

    private void showCustomView(View view, WebChromeClient.CustomViewCallback callback) {
        if (customView != null) {
            callback.onCustomViewHidden();
            return;
        }
        customView = view;
        customViewCallback = callback;
        fullscreenContainer.addView(view, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        fullscreenContainer.setVisibility(View.VISIBLE);
        // WebView оставляем видимым: скрытие вызывало чёрную вспышку
        // перед первым кадром полноэкранного видео.
        setImmersiveBars(true);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }

    private void hideCustomView() {
        if (customView == null) {
            return;
        }
        fullscreenContainer.removeView(customView);
        fullscreenContainer.setVisibility(View.GONE);
        customView = null;
        setImmersiveBars(false);
        pullContentInsets();
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (customViewCallback != null) {
            customViewCallback.onCustomViewHidden();
            customViewCallback = null;
        }
    }

    /** Скрывает или возвращает строку состояния и панель навигации. */
    private void setImmersiveBars(boolean on) {
        immersive = on;
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController controller = getWindow().getInsetsController();
            if (controller == null) {
                return;
            }
            if (on) {
                controller.hide(WindowInsets.Type.systemBars());
                controller.setSystemBarsBehavior(
                        WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            } else {
                controller.show(WindowInsets.Type.systemBars());
            }
        } else {
            View decor = getWindow().getDecorView();
            decor.setSystemUiVisibility(on
                    ? View.SYSTEM_UI_FLAG_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    : 0);
        }
        pullContentInsets();
    }

    private void boot() {
        File projectDir = new File(getFilesDir(), "app");
        int port;
        try {
            copyAssets(projectDir);
            ui.post(() -> status.setText("Запуск сервера…"));

            if (serverReady && runningPort > 0) {
                // Сервер уже работает в этом процессе: второй не нужен.
                port = runningPort;
            } else {
                port = fixedPort();
                String lang = Locale.getDefault().getLanguage();
                askLanguageOnce(projectDir, lang);

                int serverPort = port;
                String serverLang = lang;
                Thread python = new Thread(() -> {
                    try {
                        Python.getInstance().getModule("android_entry")
                                .callAttr("start", projectDir.getAbsolutePath(), serverPort, serverLang);
                    } catch (Throwable error) {
                        Log.e(TAG, "server stopped", error);
                        fail("Сервер остановился: " + error.getMessage());
                    }
                }, "python-server");
                python.setDaemon(true);
                python.start();
                runningPort = port;
            }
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
        serverReady = true;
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

    /**
     * Порт 8765 — основной. Другой порт значит другой адрес страницы и
     * потерю localStorage, поэтому сначала ждём освобождения основного порта.
     * Если он так и занят, берём следующий из диапазона, чтобы приложение
     * всё-таки запустилось, и говорим об этом на экране загрузки.
     */
    private int fixedPort() throws IOException {
        long deadline = System.currentTimeMillis() + 8_000;
        while (true) {
            if (canBind(FIRST_PORT)) {
                return FIRST_PORT;
            }
            if (System.currentTimeMillis() > deadline) {
                break;
            }
            try {
                Thread.sleep(250);
            } catch (InterruptedException error) {
                break;
            }
        }
        for (int port = FIRST_PORT + 1; port <= LAST_PORT; port++) {
            if (canBind(port)) {
                Log.w(TAG, "port " + FIRST_PORT + " busy, using " + port);
                final int used = port;
                ui.post(() -> {
                    status.setText("Порт " + FIRST_PORT + " занят. Запуск на " + used + ".\n"
                            + "Если что-то не так — закройте приложение и откройте снова.");
                    Toast.makeText(this, "Порт " + FIRST_PORT + " занят, запуск на " + used,
                            Toast.LENGTH_LONG).show();
                });
                return port;
            }
        }
        throw new IOException("порты " + FIRST_PORT + "–" + LAST_PORT
                + " заняты. Закройте другие копии приложения и запустите снова.");
    }

    private boolean canBind(int port) {
        try (ServerSocket socket = new ServerSocket()) {
            socket.bind(new InetSocketAddress("127.0.0.1", port));
            return true;
        } catch (IOException busy) {
            return false;
        }
    }

    // ── Выбор языка при первом запуске ───────────────────────────────

    /**
     * Один раз показывает окно выбора языка: до загрузки страницы сервер
     * не знает, какой язык ставить. Файл language.json тогда считается
     * «уже выбрано».
     */
    private void askLanguageOnce(File projectDir, String systemLang) {
        File file = new File(projectDir, "R34/.secrets/language.json");
        if (file.isFile()) {
            return;
        }
        final CountDownLatch latch = new CountDownLatch(1);
        ui.post(() -> {
            AlertDialog.Builder builder = new AlertDialog.Builder(MainActivity.this);
            builder.setTitle("Выберите язык / Choose language");
            builder.setCancelable(false);
            builder.setPositiveButton("Русский", (dialog, which) -> {
                saveLanguageFile(file, "ru");
                latch.countDown();
            });
            builder.setNegativeButton("English", (dialog, which) -> {
                saveLanguageFile(file, "en");
                latch.countDown();
            });
            builder.show();
        });
        try {
            latch.await(120, TimeUnit.SECONDS);
        } catch (InterruptedException error) {
            Log.w(TAG, "language dialog interrupted");
        }
        if (!file.isFile()) {
            saveLanguageFile(file, "ru".equals(systemLang) ? "ru" : "en");
        }
    }

    private void saveLanguageFile(File file, String lang) {
        try {
            File parent = file.getParentFile();
            if (parent != null && !parent.isDirectory() && !parent.mkdirs()) {
                return;
            }
            try (OutputStream out = new FileOutputStream(file)) {
                out.write(("{\"lang\": \"" + lang + "\"}").getBytes("UTF-8"));
            }
        } catch (IOException error) {
            Log.w(TAG, "cannot save language: " + error.getMessage());
        }
    }

    /**
     * Метка файлов проекта. Привязана к версии APK: после установки новой
     * версии файлы копируются заново даже без правки ASSET_VERSION.
     */
    private String assetMarker() {
        try {
            PackageInfo info = getPackageManager().getPackageInfo(getPackageName(), 0);
            String name = info.versionName == null ? ASSET_VERSION : info.versionName;
            return ASSET_VERSION + "/" + info.versionCode + "-" + name;
        } catch (PackageManager.NameNotFoundException error) {
            return ASSET_VERSION;
        }
    }

    private void copyAssets(File target) throws IOException {
        String wanted = assetMarker();
        File marker = new File(target, ".asset-version");
        if (marker.isFile() && readMarker(marker).equals(wanted)) {
            return;
        }

        // Ключи, настройки и избранное лежат в R34/.secrets, а в APK этого
        // каталога нет. Перед заменой файлов проекта убираем его в сторону
        // и возвращаем на место после копирования — иначе обновление
        // стирало бы вход.
        File secrets = new File(target, "R34/.secrets");
        File backup = new File(getFilesDir(), "secrets-backup");
        boolean savedSecrets = backup.exists() && !secrets.exists();
        if (secrets.exists()) {
            deleteTree(backup);
            if (!secrets.renameTo(backup)) {
                throw new IOException("не удалось сохранить пользовательские данные " + secrets);
            }
            savedSecrets = true;
        }

        try {
            deleteTree(target);
            if (!target.mkdirs() && !target.isDirectory()) {
                throw new IOException("нет папки " + target);
            }
            copyAssetDir("project", target);
        } catch (IOException | RuntimeException error) {
            if (savedSecrets) {
                try {
                    restoreSecrets(target, backup);
                } catch (IOException restoreError) {
                    error.addSuppressed(restoreError);
                }
            }
            throw error;
        }

        if (savedSecrets) {
            restoreSecrets(target, backup);
        }

        try (OutputStream out = new FileOutputStream(marker)) {
            out.write(wanted.getBytes("UTF-8"));
        }
    }

    private void restoreSecrets(File target, File backup) throws IOException {
        File restored = new File(target, "R34/.secrets");
        File parent = restored.getParentFile();
        if (parent != null && !parent.mkdirs() && !parent.isDirectory()) {
            throw new IOException("не удалось подготовить папку для пользовательских данных");
        }
        deleteTree(restored);
        if (!backup.renameTo(restored)) {
            throw new IOException("не удалось восстановить пользовательские данные из " + backup);
        }
    }

    private String readMarker(File marker) {
        try (InputStream in = new java.io.FileInputStream(marker)) {
            byte[] buffer = new byte[64];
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

    private void deleteTree(File file) throws IOException {
        if (!file.exists()) {
            return;
        }
        File[] children = file.listFiles();
        if (children != null) {
            for (File child : children) {
                deleteTree(child);
            }
        } else if (file.isDirectory()) {
            throw new IOException("не удалось прочитать папку " + file);
        }
        if (!file.delete()) {
            throw new IOException("не удалось удалить " + file);
        }
    }

    private void fail(String message) {
        ui.post(() -> {
            spinner.setVisibility(ProgressBar.GONE);
            status.setText(message);
        });
    }

    // ── Обновления: мост для страницы настроек ───────────────────────

    private String appVersion() {
        try {
            return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
        } catch (PackageManager.NameNotFoundException error) {
            return "0.0.0";
        }
    }

    private void js(String script) {
        ui.post(() -> {
            if (webView != null) {
                webView.evaluateJavascript(script, null);
            }
        });
    }

    private void sendUpdateResult(JSONObject data) {
        js("window.r34UpdateResult && window.r34UpdateResult(" + data.toString() + ");");
    }

    private void sendUpdateStatus(String state, int percent) {
        sendUpdateStatus(state, percent, null);
    }

    private void sendUpdateStatus(String state, int percent, String message) {
        JSONObject data = new JSONObject();
        try {
            data.put("state", state);
            if (percent >= 0) {
                data.put("percent", percent);
            }
            if (message != null) {
                data.put("message", message);
            }
        } catch (Exception ignored) {
            // JSONObject.put не бросает для String и int.
        }
        js("window.r34UpdateStatus && window.r34UpdateStatus(" + data.toString() + ");");
    }

    private void checkForUpdates() {
        new Thread(() -> {
            JSONObject out = new JSONObject();
            String current = appVersion();
            try {
                AppUpdate.Info info = AppUpdate.latest();
                if (info == null || info.apkUrl == null) {
                    out.put("ok", false);
                    out.put("error", "В последнем релизе нет файла APK.");
                } else {
                    out.put("ok", true);
                    out.put("current", current);
                    out.put("latest", info.tag);
                    out.put("notes", info.notes == null ? "" : info.notes);
                    out.put("url", info.apkUrl);
                    out.put("size", info.apkSize);
                    boolean newer = AppUpdate.compare(info.version,
                            AppUpdate.parse(current)) > 0;
                    out.put("update", newer);
                }
            } catch (Exception error) {
                Log.e(TAG, "update check failed", error);
                try {
                    out.put("ok", false);
                    out.put("error", error.getMessage() == null
                            ? "Не удалось проверить обновления." : error.getMessage());
                } catch (Exception ignored) {
                }
            }
            sendUpdateResult(out);
        }, "update-check").start();
    }

    private void downloadUpdate(String url) {
        sendUpdateStatus("downloading", 0);
        new Thread(() -> {
            try {
                File apk = new File(getCacheDir(), "update.apk");
                AppUpdate.download(url, apk, percent -> {
                    // Не чаще, чем раз в 5%: иначе WebView захлёбывается.
                    if (percent >= 100 || percent - updatePercent >= 5) {
                        updatePercent = percent;
                        sendUpdateStatus("downloading", percent);
                    }
                });
                updatePercent = -1;
                String problem = checkDownloadedApk(apk);
                if (problem != null) {
                    // Битый или более старый файл: установщик откажет, а без
                    // проверки пользователь видел бы только «не установлено».
                    sendUpdateStatus("error", -1, problem);
                    return;
                }
                pendingApk = apk;
                ui.post(this::installPendingApk);
            } catch (Exception error) {
                Log.e(TAG, "update download failed", error);
                updatePercent = -1;
                sendUpdateStatus("error", -1, "Ошибка загрузки: " + error.getMessage());
            }
        }, "update-download").start();
    }

    /** Проверка скачанного файла. null — всё в порядке. */
    private String checkDownloadedApk(File apk) {
        if (!apk.isFile() || apk.length() < 1024 * 1024) {
            return "Скачался пустой файл. Попробуйте ещё раз.";
        }
        PackageInfo info = getPackageManager().getPackageArchiveInfo(apk.getAbsolutePath(), 0);
        if (info == null) {
            return "Файл обновления повреждён. Попробуйте ещё раз.";
        }
        if (!getPackageName().equals(info.packageName)) {
            return "Файл принадлежит другому приложению.";
        }
        int current = 0;
        try {
            current = getPackageManager().getPackageInfo(getPackageName(), 0).versionCode;
        } catch (PackageManager.NameNotFoundException ignored) {
        }
        if (info.versionCode <= current) {
            return "В релизе нет версии новее установленной.";
        }
        return null;
    }

    private void installPendingApk() {
        if (pendingApk == null || !pendingApk.isFile()) {
            return;
        }
        if (Build.VERSION.SDK_INT >= 26 && !getPackageManager().canRequestPackageInstalls()) {
            sendUpdateStatus("need-permission", -1);
            try {
                startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + getPackageName())));
            } catch (Exception error) {
                Toast.makeText(this, "Разрешите установку приложений для этого приложения",
                        Toast.LENGTH_LONG).show();
            }
            return;
        }
        try {
            Uri uri = Uri.parse("content://" + UpdateFileProvider.AUTHORITY + "/update.apk");
            Intent intent = new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(uri, "application/vnd.android.package-archive");
            // ClipData даёт установщику право читать файл даже на старых
            // версиях Android, где одного флага мало.
            intent.setClipData(ClipData.newRawUri("update.apk", uri));
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION
                    | Intent.FLAG_ACTIVITY_NEW_TASK);
            pendingApk = null;
            startActivity(intent);
            sendUpdateStatus("installing", -1);
        } catch (Exception error) {
            Log.e(TAG, "install failed", error);
            sendUpdateStatus("error", -1);
        }
    }

    /** Мост window.R34AppUpdate для страницы настроек. */
    public static class UpdateBridge {
        private final MainActivity activity;

        UpdateBridge(MainActivity activity) {
            this.activity = activity;
        }

        @JavascriptInterface
        public String getVersion() {
            return activity.appVersion();
        }

        @JavascriptInterface
        public void checkForUpdate() {
            activity.checkForUpdates();
        }

        @JavascriptInterface
        public void downloadUpdate(String url) {
            if (url != null && url.startsWith("https://")) {
                activity.downloadUpdate(url);
            } else {
                activity.sendUpdateStatus("error", -1);
            }
        }
    }

    /**
     * Мост window.R34AppShell: полноэкранный просмотр медиа без
     * requestFullscreen. WebView рисует элемент полного экрана отдельно,
     * из-за этого была видна вспышка и дрожание. Теперь страница просто
     * растягивает свой слой, а оболочка скрывает системные полосы.
     */
    public static class FullscreenBridge {
        private final MainActivity activity;

        FullscreenBridge(MainActivity activity) {
            this.activity = activity;
        }

        @JavascriptInterface
        public void enterFullscreen() {
            activity.ui.post(() -> activity.setImmersiveBars(true));
        }

        @JavascriptInterface
        public void exitFullscreen() {
            activity.ui.post(() -> {
                activity.setImmersiveBars(false);
                activity.pullContentInsets();
            });
        }

        @JavascriptInterface
        public void keepAwake(boolean on) {
            activity.ui.post(() -> {
                if (on) {
                    activity.getWindow().addFlags(
                            WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                } else {
                    activity.getWindow().clearFlags(
                            WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                }
            });
        }
    }

    /** Мост window.R34Clipboard: буфер обмена не всегда доступен в WebView. */
    public static class ClipboardBridge {
        private final MainActivity activity;

        ClipboardBridge(MainActivity activity) {
            this.activity = activity;
        }

        @JavascriptInterface
        public boolean copyText(String text) {
            if (text == null || text.isEmpty()) {
                return false;
            }
            try {
                android.content.ClipboardManager manager =
                        (android.content.ClipboardManager) activity.getSystemService(CLIPBOARD_SERVICE);
                manager.setPrimaryClip(ClipData.newPlainText("Rule34", text));
                return true;
            } catch (Exception error) {
                return false;
            }
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        // Пользователь вернулся после выдачи разрешения на установку.
        if (pendingApk != null) {
            installPendingApk();
        }
    }

    /**
     * Кнопка «назад». На страницу входа не возвращаем: если следующая
     * запись истории — вход, приложение закрывается. Из полноэкранного
     * видео сначала выходим в обычный вид.
     */
    @Override
    public void onBackPressed() {
        if (customView != null) {
            hideCustomView();
            return;
        }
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
