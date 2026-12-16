package ru.rule34.gallery;

import android.app.Activity;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;

/**
 * Переносит файлы веб-проекта из APK во внутреннюю папку приложения.
 *
 * Пользовательские данные (R34/.secrets) при обновлении переносятся в
 * сторону и возвращаются только после успешного копирования. Метка версии
 * пишется последней, поэтому неудачное обновление повторится при следующем
 * запуске, а не останется наполовину применённым.
 */
public class AssetSync {
    private final Activity activity;
    private final String assetVersion;

    public AssetSync(Activity activity, String assetVersion) {
        this.activity = activity;
        this.assetVersion = assetVersion;
    }

    /**
     * Метка файлов проекта. Привязана к версии APK: после установки новой
     * версии файлы копируются заново даже без правки ASSET_VERSION.
     */
    String assetMarker() {
        try {
            PackageInfo info = activity.getPackageManager()
                    .getPackageInfo(activity.getPackageName(), 0);
            String name = info.versionName == null ? assetVersion : info.versionName;
            return assetVersion + "/" + info.versionCode + "-" + name;
        } catch (PackageManager.NameNotFoundException error) {
            return assetVersion;
        }
    }

    /** Копирует assets/project в target, если метка версии не совпадает. */
    public void sync(File target) throws IOException {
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
        File backup = new File(activity.getFilesDir(), "secrets-backup");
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
        try (InputStream in = new FileInputStream(marker)) {
            byte[] buffer = new byte[64];
            int read = in.read(buffer);
            return read > 0 ? new String(buffer, 0, read, "UTF-8") : "";
        } catch (IOException error) {
            return "";
        }
    }

    private void copyAssetDir(String assetPath, File target) throws IOException {
        String[] children = activity.getAssets().list(assetPath);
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
        try (InputStream in = activity.getAssets().open(assetPath);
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
}
