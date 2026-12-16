package ru.rule34.gallery;

import android.app.Activity;
import android.content.ClipData;
import android.webkit.JavascriptInterface;

/** Мост window.R34Clipboard: буфер обмена не всегда доступен в WebView. */
public class ClipboardBridge {
    private final Activity activity;

    public ClipboardBridge(Activity activity) {
        this.activity = activity;
    }

    @JavascriptInterface
    public boolean copyText(String text) {
        if (text == null || text.isEmpty()) {
            return false;
        }
        try {
            android.content.ClipboardManager manager =
                    (android.content.ClipboardManager) activity.getSystemService(Activity.CLIPBOARD_SERVICE);
            manager.setPrimaryClip(ClipData.newPlainText("Rule34", text));
            return true;
        } catch (Exception error) {
            return false;
        }
    }
}
