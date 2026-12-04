package com.ryonsolos.hop;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;

import androidx.annotation.NonNull;
import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Downloads a verified update APK from the release manifest and hands it to
 * the system package installer.
 */
@CapacitorPlugin(name = "HopUpdater", permissions = {
        @Permission(strings = { android.Manifest.permission.INTERNET }, alias = "internet")
})
public class HopUpdaterPlugin extends Plugin {

    private static final String APK_MIME = "application/vnd.android.package-archive";
    private final ExecutorService executor = Executors.newSingleThreadExecutor();

    @PluginMethod
    public void canAutoInstall(PluginCall call) {
        JSObject result = new JSObject();
        result.put("value", canRequestInstalls());
        call.resolve(result);
    }

    @PluginMethod
    public void openInstallSettings(PluginCall call) {
        Intent intent = new Intent(
                android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:" + getContext().getPackageName()));
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
        call.resolve();
    }

    @PluginMethod
    public void install(PluginCall call) {
        String url = call.getString("url");
        String sha256 = call.getString("sha256");
        String version = call.getString("version", "update");

        if (url == null || sha256 == null
                || !url.startsWith("https://")
                || !sha256.matches("(?i)[0-9a-f]{64}")) {
            call.reject("The update manifest entry is incomplete or insecure.");
            return;
        }

        if (!canRequestInstalls()) {
            JSObject result = new JSObject();
            result.put("ok", false);
            result.put("needsPermission", true);
            result.put("message",
                    "Allow Hop to install apps, then try the update again.");
            call.resolve(result);
            return;
        }

        executor.execute(() -> {
            File file = null;
            try {
                Context context = getContext();
                File directory = new File(context.getCacheDir(), "updates");
                if (!directory.exists() && !directory.mkdirs()) {
                    throw new IllegalStateException("Could not create the update folder.");
                }
                file = new File(directory, "Hop-" + sanitize(version) + ".apk");

                DownloadedApk apk = download(url, file, sha256);
                if (apk.expectedSize > 0 && apk.size != apk.expectedSize) {
                    throw new IllegalStateException("The downloaded update was incomplete.");
                }

                Intent intent = new Intent(Intent.ACTION_VIEW);
                Uri uri = FileProvider.getUriForFile(
                        context,
                        context.getPackageName() + ".fileprovider",
                        file);
                intent.setDataAndType(uri, APK_MIME);
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION
                        | Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(intent);

                JSObject result = new JSObject();
                result.put("ok", true);
                result.put("message", "Verified update is ready in the installer.");
                call.resolve(result);
            } catch (Exception error) {
                if (file != null) {
                    file.delete();
                }
                JSObject result = new JSObject();
                result.put("ok", false);
                result.put("message", error.getMessage() == null
                        ? "The update could not be installed."
                        : error.getMessage());
                call.resolve(result);
            }
        });
    }

    private boolean canRequestInstalls() {
        return getContext().getPackageManager().canRequestPackageInstalls();
    }

    private static String sanitize(String version) {
        return version.replaceAll("[^A-Za-z0-9._-]", "");
    }

    private DownloadedApk download(String url, File destination, String expectedSha)
            throws Exception {
        HttpURLConnection connection =
                (HttpURLConnection) new URL(url).openConnection();
        try {
            connection.setInstanceFollowRedirects(true);
            connection.setConnectTimeout(15_000);
            connection.setReadTimeout(120_000);
            int status = connection.getResponseCode();
            if (status < 200 || status >= 300) {
                throw new IllegalStateException("The update download failed with HTTP " + status + ".");
            }
            long size = connection.getContentLengthLong();
            long received = 0;
            MessageDigest digest = MessageDigest.getInstance("SHA-256");

            try (InputStream input = connection.getInputStream();
                 FileOutputStream output = new FileOutputStream(destination)) {
                byte[] buffer = new byte[64 * 1024];
                int read;
                while ((read = input.read(buffer)) != -1) {
                    received += read;
                    digest.update(buffer, 0, read);
                    output.write(buffer, 0, read);
                }
            }

            StringBuilder hex = new StringBuilder();
            for (byte b : digest.digest()) {
                hex.append(String.format("%02x", b));
            }
            if (!hex.toString().equalsIgnoreCase(expectedSha)) {
                destination.delete();
                throw new IllegalStateException(
                        "The downloaded update failed its SHA-256 verification.");
            }
            return new DownloadedApk(received, size);
        } finally {
            connection.disconnect();
        }
    }

    private record DownloadedApk(long size, long expectedSize) {
    }
}
