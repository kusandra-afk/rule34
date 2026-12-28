package ru.rule34.gallery;

import android.app.Activity;
import android.content.Context;
import android.os.Build;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.widget.FrameLayout;

/**
 * Полноэкранный просмотр медиа: отдельный контейнер поверх WebView,
 * скрытие системных полос и мост window.R34AppShell.
 */
public class FullscreenController {
    private static final String LAUNCHER_ICON_PREFERENCES = "launcher_icon";
    private static final String KEY_WINTER_ICON = "winter";

    private final Activity activity;
    private final FrameLayout container;
    private final Runnable onInsetsChanged;
    private View customView;
    private WebChromeClient.CustomViewCallback customViewCallback;
    private boolean immersive;

    public FullscreenController(Activity activity, FrameLayout container, Runnable onInsetsChanged) {
        this.activity = activity;
        this.container = container;
        this.onInsetsChanged = onInsetsChanged;
    }

    /** Пока скрыты системные полосы, отступы не нужны: страница на весь экран. */
    public boolean isImmersive() {
        return immersive;
    }

    public boolean hasCustomView() {
        return customView != null;
    }

    public void showCustomView(View view, WebChromeClient.CustomViewCallback callback) {
        if (customView != null) {
            callback.onCustomViewHidden();
            return;
        }
        customView = view;
        customViewCallback = callback;
        container.addView(view, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        container.setVisibility(View.VISIBLE);
        // WebView оставляем видимым: скрытие вызывало чёрную вспышку
        // перед первым кадром полноэкранного видео.
        setImmersiveBars(true);
        activity.getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }

    public void hideCustomView() {
        if (customView == null) {
            return;
        }
        container.removeView(customView);
        container.setVisibility(View.GONE);
        customView = null;
        setImmersiveBars(false);
        onInsetsChanged.run();
        activity.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (customViewCallback != null) {
            customViewCallback.onCustomViewHidden();
            customViewCallback = null;
        }
    }

    /** Скрывает или возвращает строку состояния и панель навигации. */
    public void setImmersiveBars(boolean on) {
        immersive = on;
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController controller = activity.getWindow().getInsetsController();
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
            View decor = activity.getWindow().getDecorView();
            decor.setSystemUiVisibility(on
                    ? View.SYSTEM_UI_FLAG_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    : 0);
        }
        onInsetsChanged.run();
    }

    public void keepAwake(boolean on) {
        if (on) {
            activity.getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        } else {
            activity.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        }
    }

    void applyLauncherIconPreference() {
        boolean winter = activity.getSharedPreferences(
                LAUNCHER_ICON_PREFERENCES, Context.MODE_PRIVATE)
                .getBoolean(KEY_WINTER_ICON, false);
        LauncherIcon.apply(activity.getApplicationContext(), winter);
    }

    /**
     * Мост window.R34AppShell: полноэкранный просмотр медиа без
     * requestFullscreen. WebView рисует элемент полного экрана отдельно,
     * из-за этого была видна вспышка и дрожание. Теперь страница просто
     * растягивает свой слой, а оболочка скрывает системные полосы.
     */
    public static class FullscreenBridge {
        private final FullscreenController controller;
        private final android.os.Handler ui;
        private final Context appContext;

        public FullscreenBridge(FullscreenController controller, android.os.Handler ui, Context appContext) {
            this.controller = controller;
            this.ui = ui;
            this.appContext = appContext.getApplicationContext();
        }

        @JavascriptInterface
        public void enterFullscreen() {
            ui.post(() -> controller.setImmersiveBars(true));
        }

        @JavascriptInterface
        public void exitFullscreen() {
            ui.post(() -> {
                controller.setImmersiveBars(false);
                controller.onInsetsChanged.run();
            });
        }

        @JavascriptInterface
        public void keepAwake(boolean on) {
            ui.post(() -> controller.keepAwake(on));
        }

        @JavascriptInterface
        public void setLauncherIcon(String variant) {
            appContext.getSharedPreferences(LAUNCHER_ICON_PREFERENCES, Context.MODE_PRIVATE)
                    .edit()
                    .putBoolean(KEY_WINTER_ICON, "winter".equals(variant))
                    .apply();
        }
    }
}
