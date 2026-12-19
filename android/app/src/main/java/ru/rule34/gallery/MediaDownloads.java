package ru.rule34.gallery;

import android.Manifest;
import android.app.Activity;
import android.app.DownloadManager;
import android.content.Context;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.util.Log;
import android.webkit.JavascriptInterface;
import android.webkit.URLUtil;
import android.widget.Toast;

/**
 * Скачивание файлов через системный DownloadManager и мост window.R34Download.
 *
 * Картинки и видео попадают в общую «Галерею» телефона (Pictures/Movies),
 * уведомление показывает ход загрузки, а страница спрашивает проценты по id.
 */
public class MediaDownloads {
    private static final String TAG = "Rule34";
    // Android 9 и ниже пишет в общую папку «Загрузки» только с разрешением.
    public static final int REQUEST_WRITE_STORAGE = 41;
    public static final int REQUEST_NOTIFICATIONS = 42;

    /** Откуда брать базовый адрес локального сервера (заполняется после запуска). */
    public interface BaseUrlProvider {
        String get();
    }

    private final Activity activity;
    private final BaseUrlProvider baseUrl;
    private String[] pendingDownload;

    public MediaDownloads(Activity activity, BaseUrlProvider baseUrl) {
        this.activity = activity;
        this.baseUrl = baseUrl;
    }

    public void startDownload(String url, String userAgent, String contentDisposition,
                              String mimeType) {
        // Android 13+: без разрешения не будет уведомления о загрузке.
        if (Build.VERSION.SDK_INT >= 33
                && activity.checkSelfPermission("android.permission.POST_NOTIFICATIONS")
                != PackageManager.PERMISSION_GRANTED) {
            activity.requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"},
                    REQUEST_NOTIFICATIONS);
        }
        if (Build.VERSION.SDK_INT < 29
                && activity.checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE)
                != PackageManager.PERMISSION_GRANTED) {
            pendingDownload = new String[]{url, userAgent, contentDisposition, mimeType};
            activity.requestPermissions(
                    new String[]{Manifest.permission.WRITE_EXTERNAL_STORAGE},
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
            DownloadManager manager =
                    (DownloadManager) activity.getSystemService(Context.DOWNLOAD_SERVICE);
            manager.enqueue(request);
            Toast.makeText(activity, toast + name, Toast.LENGTH_SHORT).show();
        } catch (Exception error) {
            Log.e(TAG, "download failed", error);
            Toast.makeText(activity, "Не удалось начать скачивание", Toast.LENGTH_SHORT).show();
        }
    }

    // ── Скачивание с показом процентов ──────────────────────────────
    //
    // Страница просит скачать файл и потом спрашивает, сколько байт уже
    // получено. Качает по-прежнему DownloadManager: файл попадает в общую
    // галерею и появляется в уведомлениях, а память приложения не растёт.

    /** Путь к файлу должен быть локальным путём сервера, не чужим URL. */
    static boolean safeLocalPath(String url) {
        return url != null && url.startsWith("/") && !url.startsWith("//")
                && !url.contains("\\") && !url.contains("\n") && !url.contains("\r");
    }

    /** Имя файла без каталогов и перехода вверх. */
    static boolean safeName(String name) {
        if (name == null || name.isEmpty() || name.length() > 160) {
            return false;
        }
        if (name.startsWith(".") || name.contains("..")) {
            return false;
        }
        return !name.contains("/") && !name.contains("\\")
                && !name.contains("\n") && !name.contains("\r");
    }

    /** Скачивание из WebView разрешено только с локального сервера. */
    public boolean isDownloadAllowed(String url) {
        String base = baseUrl.get();
        return base != null && url != null && url.startsWith(base + "/");
    }

    long startMediaDownload(String url, String name) {
        if (!safeLocalPath(url) || !safeName(name)) {
            return -1;
        }
        String base = baseUrl.get();
        if (base == null) {
            return -1;
        }
        // Метод вызывается из JS-моста на фоновом потоке: requestPermissions
        // обязан идти из главного потока, иначе Android роняет приложение.
        boolean needWrite = Build.VERSION.SDK_INT < 29
                && activity.checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE)
                != PackageManager.PERMISSION_GRANTED;
        if (needWrite || (Build.VERSION.SDK_INT >= 33
                && activity.checkSelfPermission("android.permission.POST_NOTIFICATIONS")
                != PackageManager.PERMISSION_GRANTED)) {
            activity.runOnUiThread(() -> {
                if (needWrite) {
                    activity.requestPermissions(
                            new String[]{Manifest.permission.WRITE_EXTERNAL_STORAGE},
                            REQUEST_WRITE_STORAGE);
                }
                if (Build.VERSION.SDK_INT >= 33
                        && activity.checkSelfPermission("android.permission.POST_NOTIFICATIONS")
                        != PackageManager.PERMISSION_GRANTED) {
                    activity.requestPermissions(
                            new String[]{"android.permission.POST_NOTIFICATIONS"},
                            REQUEST_NOTIFICATIONS);
                }
            });
            if (needWrite) {
                return -1;
            }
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
                    new DownloadManager.Request(Uri.parse(base + url));
            request.setNotificationVisibility(
                    DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            request.setDestinationInExternalPublicDir(dir, name);
            DownloadManager manager =
                    (DownloadManager) activity.getSystemService(Context.DOWNLOAD_SERVICE);
            return manager.enqueue(request);
        } catch (Exception error) {
            Log.e(TAG, "media download failed", error);
            return -1;
        }
    }

    /** Отмена скачивания, начатого через мост. */
    boolean cancelMediaDownload(long id) {
        try {
            DownloadManager manager =
                    (DownloadManager) activity.getSystemService(Context.DOWNLOAD_SERVICE);
            return manager.remove(id) > 0;
        } catch (Exception error) {
            Log.e(TAG, "media download cancel failed", error);
            return false;
        }
    }

    /** Состояние загрузки в виде JSON: state, done, total. */
    String mediaDownloadStatus(long id) {
        try {
            DownloadManager manager =
                    (DownloadManager) activity.getSystemService(Context.DOWNLOAD_SERVICE);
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

    /** Обработка ответа на разрешение записи; true — запрос был наш. */
    public boolean onRequestPermissionsResult(int requestCode, int[] grantResults) {
        if (requestCode != REQUEST_WRITE_STORAGE || pendingDownload == null) {
            return false;
        }
        boolean granted = grantResults.length > 0
                && grantResults[0] == PackageManager.PERMISSION_GRANTED;
        String[] job = pendingDownload;
        pendingDownload = null;
        if (granted) {
            enqueueDownload(job[0], job[1], job[2], job[3]);
        } else {
            Toast.makeText(activity, "Нужно разрешение на запись, чтобы сохранить файл",
                    Toast.LENGTH_LONG).show();
        }
        return true;
    }

    /** Мост window.R34Download: скачивание с процентами для кнопки «Скачать». */
    public static class DownloadBridge {
        private final MediaDownloads downloads;

        public DownloadBridge(MediaDownloads downloads) {
            this.downloads = downloads;
        }

        @JavascriptInterface
        public long start(String url, String name) {
            return downloads.startMediaDownload(url, name);
        }

        @JavascriptInterface
        public String status(long id) {
            return downloads.mediaDownloadStatus(id);
        }

        @JavascriptInterface
        public boolean cancel(long id) {
            return downloads.cancelMediaDownload(id);
        }
    }
}
