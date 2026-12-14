package ru.rule34.gallery;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/**
 * Проверка и скачивание новой версии с GitHub Releases.
 * Работает без сторонних библиотек: только HttpURLConnection и org.json.
 */
final class AppUpdate {

    private static final String REPO = "kusandra-afk/rule34";
    private static final String API = "https://api.github.com/repos/" + REPO + "/releases/latest";

    interface Progress {
        void onProgress(int percent);
    }

    static final class Info {
        String tag;
        String notes;
        String apkUrl;
        long apkSize;
        int[] version;
    }

    private AppUpdate() {
    }

    /** Последний опубликованный релиз (черновики и пре-релизы не берутся). */
    static Info latest() throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(API).openConnection();
        connection.setRequestProperty("Accept", "application/vnd.github+json");
        connection.setRequestProperty("User-Agent", "R34Gallery-Android");
        connection.setConnectTimeout(15000);
        connection.setReadTimeout(20000);
        int code = connection.getResponseCode();
        if (code != 200) {
            connection.disconnect();
            throw new IOException("GitHub ответил " + code);
        }
        String body = readAll(connection.getInputStream());
        connection.disconnect();

        JSONObject release = new JSONObject(body);
        Info info = new Info();
        info.tag = release.optString("tag_name").trim();
        info.notes = release.optString("body", "");
        info.version = parse(info.tag);

        JSONArray assets = release.optJSONArray("assets");
        if (assets != null) {
            for (int i = 0; i < assets.length(); i++) {
                JSONObject asset = assets.optJSONObject(i);
                if (asset == null) {
                    continue;
                }
                String name = asset.optString("name", "");
                if (!name.toLowerCase().endsWith(".apk")) {
                    continue;
                }
                info.apkUrl = asset.optString("browser_download_url", null);
                info.apkSize = asset.optLong("size", 0);
                break;
            }
        }
        return info;
    }

    /** "v0.1.0" -> [0, 1, 0]. */
    static int[] parse(String tag) {
        String clean = tag == null ? "" : tag.trim();
        if (clean.startsWith("v") || clean.startsWith("V")) {
            clean = clean.substring(1);
        }
        String[] parts = clean.split("[^0-9]+");
        int[] out = new int[3];
        int index = 0;
        for (String part : parts) {
            if (part.isEmpty() || index >= out.length) {
                continue;
            }
            try {
                out[index++] = Integer.parseInt(part);
            } catch (NumberFormatException ignored) {
                // Не число — оставляем 0.
            }
        }
        return out;
    }

    static int compare(int[] left, int[] right) {
        for (int i = 0; i < 3; i++) {
            int a = i < left.length ? left[i] : 0;
            int b = i < right.length ? right[i] : 0;
            if (a != b) {
                return a < b ? -1 : 1;
            }
        }
        return 0;
    }

    /** Скачивает APK в target и сообщает процент. */
    static File download(String url, File target, Progress progress) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
        connection.setRequestProperty("User-Agent", "R34Gallery-Android");
        connection.setConnectTimeout(15000);
        connection.setReadTimeout(60000);
        connection.setInstanceFollowRedirects(true);
        int code = connection.getResponseCode();
        if (code != 200) {
            connection.disconnect();
            throw new IOException("GitHub ответил " + code);
        }
        long total = connection.getContentLengthLong();
        File parent = target.getParentFile();
        if (parent != null && !parent.isDirectory() && !parent.mkdirs()) {
            connection.disconnect();
            throw new IOException("нет папки " + parent);
        }
        long done = 0;
        try (InputStream in = connection.getInputStream();
             OutputStream out = new FileOutputStream(target)) {
            byte[] buffer = new byte[64 * 1024];
            int read;
            while ((read = in.read(buffer)) != -1) {
                out.write(buffer, 0, read);
                done += read;
                if (progress != null && total > 0) {
                    progress.onProgress((int) Math.min(100, done * 100 / total));
                }
            }
        } finally {
            connection.disconnect();
        }
        if (progress != null) {
            progress.onProgress(100);
        }
        return target;
    }

    private static String readAll(InputStream in) throws IOException {
        try (InputStream stream = in; ByteArrayOutputStream buffer = new ByteArrayOutputStream()) {
            byte[] chunk = new byte[16 * 1024];
            int read;
            while ((read = stream.read(chunk)) != -1) {
                buffer.write(chunk, 0, read);
            }
            return new String(buffer.toByteArray(), StandardCharsets.UTF_8);
        }
    }
}
