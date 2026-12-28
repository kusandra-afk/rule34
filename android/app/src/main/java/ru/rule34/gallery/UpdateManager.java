package ru.rule34.gallery;

import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.provider.Settings;
import android.util.Log;
import android.webkit.JavascriptInterface;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.File;

/**
 * Обновление приложения: проверка релиза на GitHub, скачивание APK,
 * проверка файла и передача установщику. Мост window.R34AppUpdate.
 */
public class UpdateManager {
    private static final String TAG = "Rule34";

    /** Канал в страницу для ответов window.r34UpdateResult/Status. */
    public interface JsChannel {
        void js(String script);
    }

    private final Activity activity;
    private final Handler ui;
    private final JsChannel channel;
    private final WhatsNew whatsNew;
    private int updatePercent = -1;
    private volatile boolean downloading;
    private File pendingApk;

    public UpdateManager(Activity activity, Handler ui, JsChannel channel, WhatsNew whatsNew) {
        this.activity = activity;
        this.ui = ui;
        this.channel = channel;
        this.whatsNew = whatsNew;
    }

    /**
     * Прислать в страницу описание релиза для окна «Что нового».
     * Работает только после обновления APK; первую установку пропускает.
     */
    public void checkWhatsNew() {
        if (whatsNew == null) {
            return;
        }
        new Thread(() -> {
            if (!whatsNew.showAfterUpdate()) {
                return;
            }
            String version = appVersion();
            try {
                AppUpdate.Info info = AppUpdate.forVersion(version);
                String notes = info == null || info.notes == null ? "" : info.notes.trim();
                if (notes.isEmpty()) {
                    return;
                }
                JSONObject out = new JSONObject();
                out.put("ok", true);
                out.put("version", version);
                out.put("notes", notes);
                channel.js("window.r34WhatsNew && window.r34WhatsNew(" + out + ");");
            } catch (Exception error) {
                // Нет сети или релиза — не помечаем показанным, попробуем
                // при следующем запуске.
                Log.e(TAG, "whats-new fetch failed", error);
            }
        }, "whats-new").start();
    }

    public void markWhatsNewShown(String version) {
        if (whatsNew != null && version != null && version.equals(appVersion())) {
            whatsNew.markShown();
        }
    }

    public String appVersion() {
        try {
            return activity.getPackageManager()
                    .getPackageInfo(activity.getPackageName(), 0).versionName;
        } catch (PackageManager.NameNotFoundException error) {
            return "0.0.0";
        }
    }

    private void sendUpdateResult(JSONObject data) {
        channel.js("window.r34UpdateResult && window.r34UpdateResult(" + data + ");");
    }

    void sendUpdateStatus(String state, int percent) {
        sendUpdateStatus(state, percent, null);
    }

    void sendUpdateStatus(String state, int percent, String message) {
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
        channel.js("window.r34UpdateStatus && window.r34UpdateStatus(" + data + ");");
    }

    public void checkForUpdates() {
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

    /** Официальные хосты GitHub Releases: только с них качаем APK. */
    private static boolean allowedUpdateUrl(String url) {
        if (url == null || !url.startsWith("https://")) {
            return false;
        }
        try {
            String host = new java.net.URI(url).getHost();
            if (host == null) {
                return false;
            }
            return host.equals("github.com")
                    || host.equals("objects.githubusercontent.com")
                    || host.equals("github-releases.githubusercontent.com")
                    || host.equals("release-assets.githubusercontent.com");
        } catch (Exception error) {
            return false;
        }
    }

    public void downloadUpdate(String url) {
        if (!allowedUpdateUrl(url)) {
            sendUpdateStatus("error", -1, "Ссылка обновления не разрешена.");
            return;
        }
        synchronized (this) {
            if (downloading) {
                return;
            }
            downloading = true;
        }
        updatePercent = -1;
        sendUpdateStatus("downloading", 0);
        new Thread(() -> {
            try {
                File apk = new File(activity.getCacheDir(), "update.apk");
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
            } finally {
                downloading = false;
            }
        }, "update-download").start();
    }

    /** Проверка скачанного файла. null — всё в порядке. */
    private String checkDownloadedApk(File apk) {
        if (!apk.isFile() || apk.length() < 1024 * 1024) {
            return "Скачался пустой файл. Попробуйте ещё раз.";
        }
        PackageInfo info = activity.getPackageManager()
                .getPackageArchiveInfo(apk.getAbsolutePath(), 0);
        if (info == null) {
            return "Файл обновления повреждён. Попробуйте ещё раз.";
        }
        if (!activity.getPackageName().equals(info.packageName)) {
            return "Файл принадлежит другому приложению.";
        }
        PackageInfo currentInfo = null;
        try {
            currentInfo = activity.getPackageManager()
                    .getPackageInfo(activity.getPackageName(), 0);
        } catch (PackageManager.NameNotFoundException ignored) {
        }
        if (currentInfo != null) {
            boolean newerName = AppUpdate.compare(
                    AppUpdate.parse(info.versionName),
                    AppUpdate.parse(currentInfo.versionName)) > 0;
            if (!newerName) {
                return "В релизе нет версии новее установленной.";
            }
        }
        return null;
    }

    public void installPendingApk() {
        if (pendingApk == null || !pendingApk.isFile()) {
            return;
        }
        if (Build.VERSION.SDK_INT >= 26
                && !activity.getPackageManager().canRequestPackageInstalls()) {
            sendUpdateStatus("need-permission", -1);
            try {
                activity.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + activity.getPackageName())));
            } catch (Exception error) {
                Toast.makeText(activity,
                        "Разрешите установку приложений для этого приложения",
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
            activity.startActivity(intent);
            sendUpdateStatus("installing", -1);
        } catch (Exception error) {
            Log.e(TAG, "install failed", error);
            sendUpdateStatus("error", -1);
        }
    }

    /** Пользователь вернулся после выдачи разрешения на установку. */
    public void onResume() {
        if (pendingApk != null) {
            installPendingApk();
        }
    }

    /** Мост window.R34AppUpdate для страницы настроек. */
    public static class UpdateBridge {
        private final UpdateManager updates;

        public UpdateBridge(UpdateManager updates) {
            this.updates = updates;
        }

        @JavascriptInterface
        public String getVersion() {
            return updates.appVersion();
        }

        @JavascriptInterface
        public void checkWhatsNew() {
            updates.checkWhatsNew();
        }

        @JavascriptInterface
        public void markWhatsNewShown(String version) {
            updates.markWhatsNewShown(version);
        }

        @JavascriptInterface
        public void checkForUpdate() {
            updates.checkForUpdates();
        }

        @JavascriptInterface
        public void downloadUpdate(String url) {
            if (url != null && url.startsWith("https://")) {
                updates.downloadUpdate(url);
            } else {
                updates.sendUpdateStatus("error", -1);
            }
        }
    }
}
