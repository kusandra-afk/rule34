package ru.rule34.gallery;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.net.Uri;
import android.os.Handler;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.DownloadListener;
import android.webkit.JsResult;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.LinearLayout;

/**
 * Настройка WebView: безопасные параметры, JS-мосты, внешние ссылки,
 * окна alert/confirm и обработчик скачивания.
 */
public class WebViewHost {
    /** Базовый адрес локального сервера; нужен для allowlist навигации. */
    public interface UrlProvider {
        String get();
    }

    private final Activity activity;
    private final Handler ui;

    public WebViewHost(Activity activity, Handler ui) {
        this.activity = activity;
        this.ui = ui;
    }

    public void configure(WebView webView, View overlay, FullscreenController fullscreen,
                          MediaDownloads downloads, UpdateManager updates, BackupBridge backup,
                          UrlProvider baseUrl, Runnable onRendererGone) {
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setDomStorageEnabled(true);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        settings.setMediaPlaybackRequiresUserGesture(false);
        // Страница локальная: доступ к файлам и content:// не нужен.
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        CookieManager cookieManager = CookieManager.getInstance();
        cookieManager.setAcceptCookie(true);
        // Cookie сессии должна пережить закрытие приложения: иначе вход
        // спрашивается заново.
        cookieManager.setAcceptThirdPartyCookies(webView, true);

        // Классы моста должны быть public: методы private-класса WebView
        // не отдаёт в JavaScript, и вызовы молча падают.
        webView.addJavascriptInterface(new UpdateManager.UpdateBridge(updates), "R34AppUpdate");
        webView.addJavascriptInterface(
                new FullscreenController.FullscreenBridge(fullscreen, ui, activity.getApplicationContext()), "R34AppShell");
        webView.addJavascriptInterface(new ClipboardBridge(activity), "R34Clipboard");
        webView.addJavascriptInterface(new MediaDownloads.DownloadBridge(downloads), "R34Download");
        webView.addJavascriptInterface(backup, "R34Backup");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String base = baseUrl.get();
                String target = uri == null ? null : uri.toString();
                // Внутри WebView ходим только по своему локальному серверу:
                // любой другой 127.0.0.1-порт — уже чужое приложение.
                if (base != null && target != null
                        && (target.equals(base) || target.startsWith(base + "/")
                        || target.startsWith(base + "?") || target.startsWith(base + "#"))) {
                    return false;
                }
                if (uri == null) {
                    return true;
                }
                // Любой другой локальный адрес не открываем и в браузере.
                String host = uri.getHost();
                if ("127.0.0.1".equals(host) || "localhost".equalsIgnoreCase(host)) {
                    return true;
                }
                // Внешние ссылки (посты rule34) открываем в браузере.
                // Только http/https: javascript:, file:, intent: и другие схемы
                // не передаём во внешние приложения.
                String scheme = uri.getScheme();
                if ("http".equalsIgnoreCase(scheme) || "https".equalsIgnoreCase(scheme)) {
                    try {
                        activity.startActivity(new Intent(Intent.ACTION_VIEW, uri));
                    } catch (Exception ignored) {
                        // Подходящего приложения нет — остаёмся в WebView.
                    }
                }
                return true;
            }

            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                // Рендерер WebView убит системой (обычно OOM на слабом телефоне).
                // Без true приложение падает целиком; оболочка пересоздаст страницу.
                try {
                    ViewGroup parent = view.getParent() instanceof ViewGroup
                            ? (ViewGroup) view.getParent() : null;
                    if (parent != null) {
                        parent.removeView(view);
                    }
                    view.destroy();
                } catch (Exception ignored) {
                    // Уже отсоединён или уничтожен.
                }
                if (onRendererGone != null) {
                    onRendererGone.run();
                }
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                overlay.setVisibility(LinearLayout.GONE);
                // Отступ от строки состояния уже даёт оболочка (applyInsets).
                // Вместо инъекции <style> с !important помечаем платформу:
                // правило html[data-platform="android"] .search-container { top: 0; }
                // живёт в frontend/src/styles/search.css.
                view.evaluateJavascript(
                        "(function(){document.documentElement.dataset.platform='android';})();",
                        null);
            }
        });

        // Без WebChromeClient WebView не умеет ни полноэкранный режим
        // (onShowCustomView), ни всплывающие окна alert/confirm — кнопка
        // «на весь экран» показывала ошибку.
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onShowCustomView(View view, CustomViewCallback callback) {
                fullscreen.showCustomView(view, callback);
            }

            @Override
            public void onHideCustomView() {
                fullscreen.hideCustomView();
            }

            @Override
            public boolean onJsAlert(WebView view, String url, String message, JsResult result) {
                new AlertDialog.Builder(activity)
                        .setMessage(message)
                        .setPositiveButton(android.R.string.ok, (d, w) -> result.confirm())
                        .setOnCancelListener(d -> result.cancel())
                        .show();
                return true;
            }

            @Override
            public boolean onJsConfirm(WebView view, String url, String message, JsResult result) {
                new AlertDialog.Builder(activity)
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
                if (downloads.isDownloadAllowed(url)) {
                    downloads.startDownload(url, userAgent, contentDisposition, mimeType);
                }
            }
        });
    }
}
