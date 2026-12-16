package ru.rule34.gallery;

import android.app.Activity;
import android.app.AlertDialog;
import android.util.Log;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/**
 * Выбор языка при первом запуске.
 *
 * До загрузки страницы сервер не знает, какой язык ставить. Один раз
 * показываем окно выбора и сохраняем R34/.secrets/language.json; дальше
 * файл считается «уже выбрано».
 */
public class LanguagePrompt {
    private static final String TAG = "Rule34";
    private final Activity activity;
    private final android.os.Handler ui;

    public LanguagePrompt(Activity activity, android.os.Handler ui) {
        this.activity = activity;
        this.ui = ui;
    }

    public void askOnce(File projectDir, String systemLang) {
        File file = new File(projectDir, "R34/.secrets/language.json");
        if (file.isFile()) {
            return;
        }
        final CountDownLatch latch = new CountDownLatch(1);
        ui.post(() -> {
            AlertDialog.Builder builder = new AlertDialog.Builder(activity);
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
}
