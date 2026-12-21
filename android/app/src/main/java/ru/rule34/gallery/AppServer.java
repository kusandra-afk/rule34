package ru.rule34.gallery;

import android.util.Log;

import com.chaquo.python.Python;

import java.io.File;
import java.io.IOException;
import java.net.HttpURLConnection;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.URL;

/**
 * Запуск локального Python-сервера в процессе приложения и выбор порта.
 *
 * Сервер один на процесс. Activity может создаться заново, пока старый
 * сервер жив, — второй поднимать нельзя, иначе два сервера на разных портах
 * и два разных localStorage.
 */
public class AppServer {
    private static final String TAG = "Rule34";
    // Один постоянный порт: адрес страницы не меняется, значит localStorage
    // (все настройки) живёт между запусками.
    public static final int FIRST_PORT = 8765;
    public static final int LAST_PORT = 8775;

    private static volatile int runningPort;
    private static volatile boolean serverReady;
    private static volatile String failureMessage;

    /** Куда сообщать о ходе запуска; вызовы приходят из фонового потока. */
    public interface Listener {
        void onStatus(String text);

        void onPortBusy(int busyPort, int usedPort);

        void onFailed(String message);
    }

    private final Listener listener;

    public AppServer(Listener listener) {
        this.listener = listener;
    }

    /**
     * Возвращает порт работающего сервера или запускает новый.
     * Повторный вызов при живом сервере второй сервер не поднимает.
     */
    public synchronized int ensureStarted(File projectDir, String lang) throws IOException {
        if (serverReady && runningPort > 0) {
            return runningPort;
        }
        int port = fixedPort();
        final int serverPort = port;
        failureMessage = null;
        Thread python = new Thread(() -> {
            try {
                Python.getInstance().getModule("android_entry")
                        .callAttr("start", projectDir.getAbsolutePath(), serverPort, lang);
            } catch (Throwable error) {
                Log.e(TAG, "server stopped", error);
                String message = "Сервер остановился: " + error.getMessage();
                failureMessage = message;
                listener.onFailed(message);
            }
        }, "python-server");
        python.setDaemon(true);
        python.start();
        runningPort = port;
        return port;
    }

    /** Причина сбоя запуска, если сервер упал до готовности. */
    public String failureMessage() {
        return failureMessage;
    }

    /** Ждёт ответа сервера до 60 секунд. */
    public boolean waitForServer(String base) {
        long startedAt = System.currentTimeMillis();
        long deadline = startedAt + 60_000;
        while (System.currentTimeMillis() < deadline) {
            if (failureMessage != null) {
                return false;
            }
            try {
                HttpURLConnection connection =
                        (HttpURLConnection) new URL(base + "/api/app-language").openConnection();
                connection.setConnectTimeout(1000);
                connection.setReadTimeout(1000);
                int code = connection.getResponseCode();
                connection.disconnect();
                if (code == 200) {
                    return true;
                }
            } catch (Exception ignored) {
                // Сервер ещё поднимается.
            }
            long elapsed = System.currentTimeMillis() - startedAt;
            long sleepMs = elapsed < 2_000 ? 50 : (elapsed < 5_000 ? 100 : 250);
            try {
                Thread.sleep(sleepMs);
            } catch (InterruptedException error) {
                return false;
            }
        }
        return false;
    }

    public void markReady() {
        serverReady = true;
    }

    /**
     * Порт 8765 — основной. Другой порт значит другой адрес страницы и
     * потерю localStorage, поэтому сначала ждём освобождения основного порта.
     * Если он так и занят, берём следующий из диапазона, чтобы приложение
     * всё-таки запустилось, и говорим об этом на экране загрузки.
     */
    private int fixedPort() throws IOException {
        long deadline = System.currentTimeMillis() + 8_000;
        while (true) {
            if (canBind(FIRST_PORT)) {
                return FIRST_PORT;
            }
            if (System.currentTimeMillis() > deadline) {
                break;
            }
            try {
                Thread.sleep(250);
            } catch (InterruptedException error) {
                break;
            }
        }
        for (int port = FIRST_PORT + 1; port <= LAST_PORT; port++) {
            if (canBind(port)) {
                Log.w(TAG, "port " + FIRST_PORT + " busy, using " + port);
                listener.onPortBusy(FIRST_PORT, port);
                return port;
            }
        }
        throw new IOException("порты " + FIRST_PORT + "–" + LAST_PORT
                + " заняты. Закройте другие копии приложения и запустите снова.");
    }

    private boolean canBind(int port) {
        try (ServerSocket socket = new ServerSocket()) {
            socket.bind(new InetSocketAddress("127.0.0.1", port));
            return true;
        } catch (IOException busy) {
            return false;
        }
    }
}
