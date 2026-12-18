package ru.rule34.gallery;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.os.Build;

/**
 * Решение, показывать ли окно «Что нового».
 *
 * Окно нужно только после обновления APK, а не после первой установки.
 * Версия последнего показанного обновления хранится в SharedPreferences.
 * Если записи ещё нет (первый запуск сборки с этим окном), обновлением
 * считается пакет, который уже обновлялся: lastUpdateTime больше
 * firstInstallTime.
 */
public class WhatsNew {
    private static final String PREFS = "r34_whats_new";
    private static final String KEY_VERSION = "last_version_code";

    private final Activity activity;

    public WhatsNew(Activity activity) {
        this.activity = activity;
    }

    /**
     * true — приложение обновлено, и окно для этой версии ещё не показано.
     * Для первой установки сразу запоминает текущую версию, чтобы потом
     * следующее обновление определилось правильно.
     */
    public boolean showAfterUpdate() {
        int current = currentVersionCode();
        if (current <= 0) {
            return false;
        }
        SharedPreferences prefs = prefs();
        int last = prefs.getInt(KEY_VERSION, -1);
        if (last >= 0) {
            return current > last;
        }
        if (!wasUpdatedBefore()) {
            prefs.edit().putInt(KEY_VERSION, current).apply();
            return false;
        }
        return true;
    }

    /** Запомнить, что окно для текущей версии уже показано. */
    public void markShown() {
        int current = currentVersionCode();
        if (current > 0) {
            prefs().edit().putInt(KEY_VERSION, current).apply();
        }
    }

    private SharedPreferences prefs() {
        return activity.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private int currentVersionCode() {
        PackageInfo info = packageInfo();
        if (info == null) {
            return -1;
        }
        if (Build.VERSION.SDK_INT >= 28) {
            return (int) info.getLongVersionCode();
        }
        return info.versionCode;
    }

    private boolean wasUpdatedBefore() {
        PackageInfo info = packageInfo();
        return info != null && info.lastUpdateTime > info.firstInstallTime;
    }

    private PackageInfo packageInfo() {
        try {
            return activity.getPackageManager()
                    .getPackageInfo(activity.getPackageName(), 0);
        } catch (PackageManager.NameNotFoundException error) {
            return null;
        }
    }
}
