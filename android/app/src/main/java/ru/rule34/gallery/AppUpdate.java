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
import java.util.Locale;

/**
 * Проверка и скачивание новой версии с GitHub Releases.
 * Работает без сторонних библиотек: только HttpURLConnection и org.json.
 */
final class AppUpdate {

    private static final String REPO = "kusandra-afk/rule34";
    private static final String API = "https://api.github.com/repos/" + REPO + "/releases/latest";
    private static final String TAGS_API = "https://api.github.com/repos/" + REPO + "/releases/tags/";

    interface Progress {
        void onProgress(int percent);
    }

    static final class Version {
        int[] numbers = new int[3];
        String suffix = "";
    }

    static final class Info {
        String tag;
        String notes;
        String apkUrl;
        long apkSize;
        Version version;
    }

    private AppUpdate() {
    }

    /** Последний опубликованный релиз (черновики и пре-релизы не берутся). */
    static Info latest() throws Exception {
        return fetchRelease(API);
    }

    /**
     * Релиз установленной версии: нужно описание именно этой версии для
     * окна «Что нового». Тег на GitHub — «v0.1.3»; у dev-сборки суффикс
     * после дефиса отбрасывается.
     */
    static Info forVersion(String versionName) throws Exception {
        String clean = versionName == null ? "" : versionName.trim();
        if (clean.startsWith("v") || clean.startsWith("V")) {
            clean = clean.substring(1);
        }
        int dash = clean.indexOf('-');
        if (dash >= 0) {
            clean = clean.substring(0, dash);
        }
        if (clean.isEmpty()) {
            throw new IOException("неизвестная версия");
        }
        try {
            return fetchRelease(TAGS_API + "v" + clean);
        } catch (IOException withV) {
            try {
                return fetchRelease(TAGS_API + clean);
            } catch (IOException withoutV) {
                Info latest = latest();
                if (latest != null && latest.version != null
                        && compare(latest.version, parse(clean)) == 0) {
                    return latest;
                }
                throw withoutV;
            }
        }
    }

    private static Info fetchRelease(String apiUrl) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(apiUrl).openConnection();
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

    /** "v0.1.0" -> numbers [0, 1, 0], suffix ""; "0.1.3-20" -> suffix "20". */
    static Version parse(String tag) {
        String clean = tag == null ? "" : tag.trim();
        if (clean.startsWith("v") || clean.startsWith("V")) {
            clean = clean.substring(1);
        }
        int plus = clean.indexOf('+');
        if (plus >= 0) {
            clean = clean.substring(0, plus);
        }
        int dash = clean.indexOf('-');
        String base = dash >= 0 ? clean.substring(0, dash) : clean;
        Version out = new Version();
        if (dash >= 0) {
            out.suffix = clean.substring(dash + 1).trim().toLowerCase(Locale.ROOT);
        }
        String[] parts = base.split("[^0-9]+");
        int index = 0;
        for (String part : parts) {
            if (part.isEmpty() || index >= out.numbers.length) {
                continue;
            }
            try {
                out.numbers[index++] = Integer.parseInt(part);
            } catch (NumberFormatException ignored) {
                // Не число — оставляем 0.
            }
        }
        return out;
    }

    /** Версия без суффикса выше той же версии с суффиксом: 0.1.3 > 0.1.3-20. */
    static int compare(Version left, Version right) {
        for (int i = 0; i < 3; i++) {
            int a = i < left.numbers.length ? left.numbers[i] : 0;
            int b = i < right.numbers.length ? right.numbers[i] : 0;
            if (a != b) {
                return a < b ? -1 : 1;
            }
        }
        boolean leftPre = left.suffix != null && !left.suffix.isEmpty();
        boolean rightPre = right.suffix != null && !right.suffix.isEmpty();
        if (leftPre != rightPre) {
            return leftPre ? -1 : 1;
        }
        if (!leftPre) {
            return 0;
        }
        return compareSuffix(left.suffix, right.suffix);
    }

    private static int compareSuffix(String left, String right) {
        String[] a = left.split("[-._]+");
        String[] b = right.split("[-._]+");
        int count = Math.max(a.length, b.length);
        for (int i = 0; i < count; i++) {
            String x = i < a.length ? a[i] : "";
            String y = i < b.length ? b[i] : "";
            if (x.equals(y)) {
                continue;
            }
            if (x.isEmpty()) {
                return -1;
            }
            if (y.isEmpty()) {
                return 1;
            }
            Long nx = leadingNumber(x);
            Long ny = leadingNumber(y);
            if (nx != null && ny != null) {
                int cmp = nx.compareTo(ny);
                if (cmp != 0) {
                    return cmp < 0 ? -1 : 1;
                }
            }
            int cmp = x.compareTo(y);
            if (cmp != 0) {
                return cmp < 0 ? -1 : 1;
            }
        }
        return 0;
    }

    private static Long leadingNumber(String value) {
        int end = 0;
        while (end < value.length() && Character.isDigit(value.charAt(end))) {
            end++;
        }
        if (end == 0) {
            return null;
        }
        try {
            return Long.parseLong(value.substring(0, end));
        } catch (NumberFormatException ignored) {
            return null;
        }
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
