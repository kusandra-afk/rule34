# Keep AndroidManifest entry points
-keep public class ru.rule34.gallery.MainActivity
-keep public class ru.rule34.gallery.UpdateFileProvider

# Keep WebView JavaScript interfaces and annotations
-keepattributes JavascriptInterface
-keepattributes *Annotation*
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-keep class ru.rule34.gallery.BackupBridge { public *; }
-keep class ru.rule34.gallery.ClipboardBridge { public *; }
-keep class ru.rule34.gallery.UpdateManager$UpdateBridge { public *; }
-keep class ru.rule34.gallery.FullscreenController$FullscreenBridge { public *; }
-keep class ru.rule34.gallery.MediaDownloads$DownloadBridge { public *; }

# Keep Chaquopy Python runtime and JNI bridges
-keep class com.chaquo.python.** { *; }
-dontwarn com.chaquo.python.**
