package ru.rule34.gallery;

import android.app.Activity;
import android.content.ComponentCallbacks2;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Insets;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.webkit.WebHistoryItem;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import com.chaquo.python.Python;
import com.chaquo.python.android.AndroidPlatform;

import java.io.File;
import java.util.Locale;

/**
 * Оболочка приложения: собирает экран, компоненты и запускает сервер.
 *
 * Сам MainActivity отвечает только за жизненный цикл и сборку частей:
 * файлы проекта — AssetSync, сервер и порт — AppServer, WebView — WebViewHost,
 * скачивание — MediaDownloads, обновления — UpdateManager, полный экран —
 * FullscreenController, выбор языка — LanguagePrompt.
 */
public class MainActivity extends Activity {

    private static final String TAG = "Rule34";
    // Меняйте при обновлении файлов проекта: тогда они копируются заново.
    private static final String ASSET_VERSION = "31";
    private static final long EXIT_BACK_INTERVAL_MS = 2000;
    private long lastBackPressAt = 0;

    private WebView webView;
    private FrameLayout content;
    private FrameLayout fullscreenContainer;
    private LinearLayout overlay;
    private TextView status;
    private ProgressBar spinner;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private String baseUrl;

    private AssetSync assetSync;
    private AppServer appServer;
    private LanguagePrompt languagePrompt;
    private FullscreenController fullscreen;
    private MediaDownloads mediaDownloads;
    private UpdateManager updateManager;
    private WhatsNew whatsNew;
    private BackupBridge backupBridge;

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

    private AppServer.Listener serverListener() {
        return new AppServer.Listener() {
            @Override
            public void onStatus(String text) {
                ui.post(() -> status.setText(text));
            }

            @Override
            public void onPortBusy(int busyPort, int usedPort) {
                ui.post(() -> {
                    status.setText("Порт " + busyPort + " занят. Запуск на " + usedPort + ".\n"
                            + "Если что-то не так — закройте приложение и откройте снова.");
                    Toast.makeText(MainActivity.this,
                            "Порт " + busyPort + " занят, запуск на " + usedPort,
                            Toast.LENGTH_LONG).show();
                });
            }

            @Override
            public void onFailed(String message) {
                fail(message);
            }
        };
    }

    private void buildUi() {
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#1B1B1F"));

        // content получает отступы системных полос, а полноэкранное видео
        // показывается во fullscreenContainer поверх всего — без отступов.
        content = new FrameLayout(this);
        root.addView(content, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        fullscreenContainer = new FrameLayout(this);
        fullscreenContainer.setBackgroundColor(Color.BLACK);
        fullscreenContainer.setVisibility(View.GONE);
        root.addView(fullscreenContainer, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        fullscreen = new FullscreenController(this, fullscreenContainer, this::pullContentInsets);
        whatsNew = new WhatsNew(this);
        updateManager = new UpdateManager(this, ui, this::js, whatsNew);
        backupBridge = new BackupBridge(this, ui, this::js);
        mediaDownloads = new MediaDownloads(this, () -> baseUrl);
        assetSync = new AssetSync(this, ASSET_VERSION);
        languagePrompt = new LanguagePrompt(this, ui);
        appServer = new AppServer(serverListener());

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
        overlay = box;

        webView = createWebView();
        content.addView(webView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        content.addView(box, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        setContentView(root);
        applyInsets(content);

        // Тёмный фон: белые значки часов и батареи видно на нём.
        if (Build.VERSION.SDK_INT >= 23) {
            getWindow().getDecorView().setSystemUiVisibility(0);
        }
    }

    private WebView createWebView() {
        WebView view = new WebView(this);
        view.setBackgroundColor(Color.parseColor("#1B1B1F"));
        new WebViewHost(this, ui).configure(view, overlay, fullscreen,
                mediaDownloads, updateManager, backupBridge,
                () -> baseUrl, this::recoverWebView);
        return view;
    }

    /** WebView-рендерер умер из-за памяти: пересоздаём страницу на том же адресе. */
    private void recoverWebView() {
        ui.postDelayed(() -> {
            if (isFinishing() || isDestroyed()) {
                return;
            }
            try {
                if (webView != null) {
                    ViewGroup parent = webView.getParent() instanceof ViewGroup
                            ? (ViewGroup) webView.getParent() : null;
                    if (parent != null) {
                        parent.removeView(webView);
                    }
                    webView.destroy();
                }
            } catch (Exception ignored) {
                // Старый WebView уже мог быть уничтожен системой.
            }
            webView = null;
            if (baseUrl == null) {
                return;
            }
            webView = createWebView();
            content.addView(webView, 0, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            spinner.setVisibility(ProgressBar.VISIBLE);
            status.setText("Перезапуск страницы…");
            overlay.setVisibility(View.VISIBLE);
            webView.loadUrl(baseUrl + "/");
        }, 300);
    }

    /**
     * Android 15 рисует приложение под строкой состояния и панелью навигации.
     * Добавляем отступ, чтобы страница не уходила под них.
     */
    private void applyInsets(View root) {
        if (Build.VERSION.SDK_INT >= 30) {
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                if (fullscreen.isImmersive()) {
                    view.setPadding(0, 0, 0, 0);
                    return insets;
                }
                // На Android 15 (edge-to-edge) окно не сжимается под клавиатуру
                // само: добавляем IME к отступам, иначе поле поиска уходит под неё.
                int types = WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout();
                if (Build.VERSION.SDK_INT >= 35) {
                    types |= WindowInsets.Type.ime();
                }
                Insets bars = insets.getInsets(types);
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return insets;
            });
        } else {
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                if (fullscreen.isImmersive()) {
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

    private void boot() {
        File projectDir = new File(getFilesDir(), "app");
        int port;
        try {
            assetSync.sync(projectDir);
            ui.post(() -> status.setText("Запуск сервера…"));

            String lang = Locale.getDefault().getLanguage();
            languagePrompt.askOnce(projectDir, lang);
            port = appServer.ensureStarted(projectDir, lang);
        } catch (Exception error) {
            Log.e(TAG, "boot failed", error);
            fail("Не удалось подготовить приложение: " + error.getMessage());
            return;
        }

        baseUrl = "http://127.0.0.1:" + port;
        if (!appServer.waitForServer(baseUrl)) {
            String cause = appServer.failureMessage();
            fail(cause != null ? cause : "Сервер не ответил за 60 секунд.");
            return;
        }
        appServer.markReady();
        // Открываем корень, а не /login: адрес /login всегда показывает форму
        // входа, поэтому сохранённые ключи не использовались и вход
        // спрашивался при каждом запуске.
        ui.post(() -> webView.loadUrl(baseUrl + "/"));
    }

    private void fail(String message) {
        ui.post(() -> {
            spinner.setVisibility(ProgressBar.GONE);
            status.setText(message);
        });
    }

    /** Выполнить скрипт в странице из главного потока. */
    private void js(String script) {
        ui.post(() -> {
            if (webView != null && !isDestroyed() && !isFinishing()) {
                webView.evaluateJavascript(script, null);
            }
        });
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions,
                                           int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        mediaDownloads.onRequestPermissionsResult(requestCode, grantResults);
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (backupBridge != null) {
            backupBridge.onActivityResult(requestCode, resultCode, data);
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) {
            webView.onResume();
            webView.resumeTimers();
        }
        updateManager.onResume();
    }

    @Override
    protected void onPause() {
        // Останавливаем JS-таймеры и рендер WebView в фоне, чтобы не тратить заряд батареи.
        if (webView != null) {
            webView.onPause();
            webView.pauseTimers();
        }
        CookieManager.getInstance().flush();
        super.onPause();
    }

    @Override
    protected void onStop() {
        super.onStop();
        if (fullscreen != null) {
            fullscreen.applyLauncherIconPreference();
        }
    }

    @Override
    public void onTrimMemory(int level) {
        super.onTrimMemory(level);
        if (webView != null && level >= ComponentCallbacks2.TRIM_MEMORY_RUNNING_LOW) {
            // Освобождаем кэш памяти WebView при нехватке RAM или сворачивании без удаления кэша на диске.
            webView.clearCache(false);
        }
    }

    /**
     * Кнопка «назад». Сначала спрашиваем веб-интерфейс: он закрывает модалки,
     * выходит из игр/лобби и возвращает из избранного в галерею. На главной
     * галерее первое нажатие показывает подсказку, второе за 2 секунды
     * закрывает приложение. На страницу входа не возвращаем; из
     * полноэкранного видео сначала выходим в обычный вид.
     */
    @Override
    public void onBackPressed() {
        if (fullscreen.hasCustomView()) {
            fullscreen.hideCustomView();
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
        String script = "(function(){try{return window.r34HandleBack?String(window.r34HandleBack()):'exit';}catch(e){return 'exit';}})()";
        webView.evaluateJavascript(script, value -> {
            if (isFinishing() || isDestroyed()) {
                return;
            }
            String result = value == null ? "" : value.replace("\"", "");
            if ("handled".equals(result)) {
                lastBackPressAt = 0;
                return;
            }
            handleExitBack();
        });
    }

    /** Веб-интерфейс не обработал «назад»: история WebView или двойное нажатие. */
    private void handleExitBack() {
        if (webView == null) {
            finish();
            return;
        }
        if (webView.canGoBack()) {
            WebHistoryItem previous = previousItem();
            if (previous != null && previous.getUrl() != null
                    && previous.getUrl().contains("/login")) {
                confirmExit();
                return;
            }
            webView.goBack();
            return;
        }
        confirmExit();
    }

    private void confirmExit() {
        long now = SystemClock.uptimeMillis();
        if (now - lastBackPressAt <= EXIT_BACK_INTERVAL_MS) {
            lastBackPressAt = 0;
            finish();
            return;
        }
        lastBackPressAt = now;
        String message = Locale.getDefault().getLanguage().startsWith("ru")
                ? "\u041d\u0430\u0436\u043c\u0438\u0442\u0435 \u00ab\u041d\u0430\u0437\u0430\u0434\u00bb \u0435\u0449\u0451 \u0440\u0430\u0437, \u0447\u0442\u043e\u0431\u044b \u0432\u044b\u0439\u0442\u0438"
                : "Press back again to exit";
        Toast.makeText(this, message, Toast.LENGTH_SHORT).show();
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
        ui.removeCallbacksAndMessages(null);
        if (webView != null) {
            try {
                webView.stopLoading();
                ViewGroup parent = webView.getParent() instanceof ViewGroup
                        ? (ViewGroup) webView.getParent() : null;
                if (parent != null) {
                    parent.removeView(webView);
                }
                webView.destroy();
            } catch (Exception ignored) {
                // WebView уже уничтожен.
            }
            webView = null;
        }
        // Сбрасываем cookie на диск: без этого WebView может потерять
        // сессию при следующем запуске.
        CookieManager.getInstance().flush();
        super.onDestroy();
    }
}
