package ru.rule34.gallery;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Handler;
import android.util.Log;
import android.webkit.JavascriptInterface;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/**
 * Импорт и экспорт JSON-файлов через системный выбор файлов (SAF).
 * Мост window.R34Backup; результат возвращается в JS через
 * window.r34BackupResult(id, result).
 */
public class BackupBridge {
    public interface JsChannel {
        void js(String script);
    }

    private static final String TAG = "Rule34";
    private static final int REQ_OPEN = 4301;
    private static final int REQ_SAVE = 4302;
    private static final int MAX_BYTES = 2 * 1024 * 1024;

    private final Activity activity;
    private final Handler ui;
    private final JsChannel channel;

    private String pendingOpenId;
    private String pendingSaveId;
    private String pendingSaveContent = "";

    public BackupBridge(Activity activity, Handler ui, JsChannel channel) {
        this.activity = activity;
        this.ui = ui;
        this.channel = channel;
    }

    private void sendResult(String id, boolean ok, String content, String error) {
        try {
            JSONObject out = new JSONObject();
            out.put("ok", ok);
            if (content != null) out.put("content", content);
            if (error != null) out.put("error", error);
            String script = "window.r34BackupResult && window.r34BackupResult("
                    + JSONObject.quote(id) + "," + out + ");";
            ui.post(() -> channel.js(script));
        } catch (Exception error2) {
            Log.e(TAG, "backup result failed", error2);
        }
    }

    @JavascriptInterface
    public boolean openFile(String id) {
        if (pendingOpenId != null || pendingSaveId != null) return false;
        pendingOpenId = id;
        ui.post(() -> {
            try {
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("*/*");
                intent.putExtra(Intent.EXTRA_MIME_TYPES,
                        new String[]{"application/json", "text/plain"});
                activity.startActivityForResult(intent, REQ_OPEN);
            } catch (Exception error) {
                Log.e(TAG, "backup open failed", error);
                String failedId = pendingOpenId;
                pendingOpenId = null;
                sendResult(failedId, false, null, "open failed");
            }
        });
        return true;
    }

    @JavascriptInterface
    public boolean saveFile(String id, String filename, String mime, String content) {
        if (pendingOpenId != null || pendingSaveId != null) return false;
        if (content == null || content.length() > MAX_BYTES) return false;
        pendingSaveId = id;
        pendingSaveContent = content;
        ui.post(() -> {
            try {
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType(mime == null || mime.isEmpty() ? "application/json" : mime);
                intent.putExtra(Intent.EXTRA_TITLE, filename == null ? "backup.json" : filename);
                activity.startActivityForResult(intent, REQ_SAVE);
            } catch (Exception error) {
                Log.e(TAG, "backup save failed", error);
                String failedId = pendingSaveId;
                pendingSaveId = null;
                pendingSaveContent = "";
                sendResult(failedId, false, null, "save failed");
            }
        });
        return true;
    }

    void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == REQ_OPEN) {
            String id = pendingOpenId;
            pendingOpenId = null;
            if (resultCode != Activity.RESULT_OK || data == null || data.getData() == null) {
                sendResult(id, false, null, "cancelled");
                return;
            }
            Uri uri = data.getData();
            try (InputStream in = activity.getContentResolver().openInputStream(uri)) {
                if (in == null) throw new IllegalStateException("no stream");
                ByteArrayOutputStream buffer = new ByteArrayOutputStream();
                byte[] chunk = new byte[8192];
                int total = 0;
                int read;
                while ((read = in.read(chunk)) != -1) {
                    total += read;
                    if (total > MAX_BYTES) throw new IllegalStateException("too large");
                    buffer.write(chunk, 0, read);
                }
                String text = buffer.toString(StandardCharsets.UTF_8.name());
                sendResult(id, true, text, null);
            } catch (Exception error) {
                Log.e(TAG, "backup read failed", error);
                sendResult(id, false, null, "read failed");
            }
            return;
        }
        if (requestCode == REQ_SAVE) {
            String id = pendingSaveId;
            String content = pendingSaveContent;
            pendingSaveId = null;
            pendingSaveContent = "";
            if (resultCode != Activity.RESULT_OK || data == null || data.getData() == null) {
                sendResult(id, false, null, "cancelled");
                return;
            }
            Uri uri = data.getData();
            try (OutputStream out = activity.getContentResolver().openOutputStream(uri)) {
                if (out == null) throw new IllegalStateException("no stream");
                out.write(content.getBytes(StandardCharsets.UTF_8));
                out.flush();
                sendResult(id, true, null, null);
            } catch (Exception error) {
                Log.e(TAG, "backup write failed", error);
                sendResult(id, false, null, "write failed");
            }
        }
    }
}
