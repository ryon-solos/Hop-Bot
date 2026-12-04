package com.ryonsolos.hop;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import androidx.annotation.NonNull;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.time.Instant;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * Stores the Gemini API key in Android Keystore-encrypted storage and mints
 * short-lived Live tokens for the web view. The key never crosses into JS.
 */
@CapacitorPlugin(name = "HopCredentials")
public class HopCredentialsPlugin extends Plugin {

    private static final String PREFS_NAME = "hop.secure.v1";
    private static final String PREF_KEY = "apiKey";
    private static final String KEY_ALIAS = "hop.gemini.key";
    private static final String TOKEN_ENDPOINT =
            "https://generativelanguage.googleapis.com/v1beta/auth_tokens";
    private static final int TOKEN_TTL_SECONDS = 30 * 60;
    private static final int NEW_SESSION_TTL_SECONDS = 2 * 60;

    private final ExecutorService executor = Executors.newSingleThreadExecutor();

    @PluginMethod
    public void getStatus(PluginCall call) {
        call.resolve(statusResult());
    }

    @PluginMethod
    public void setApiKey(PluginCall call) {
        String key = call.getString("key");
        if (key == null) {
            call.reject("The API key is required.");
            return;
        }
        key = key.trim();
        if (key.length() < 10 || key.length() > 300) {
            call.reject("That does not look like a Gemini API key.");
            return;
        }
        try {
            preferences().edit()
                    .putString(PREF_KEY, encrypt(key))
                    .apply();
            call.resolve(statusResult());
        } catch (Exception error) {
            call.reject("The key could not be stored securely.", error);
        }
    }

    @PluginMethod
    public void clearApiKey(PluginCall call) {
        preferences().edit().remove(PREF_KEY).apply();
        call.resolve(statusResult());
    }

    @PluginMethod
    public void getLiveToken(PluginCall call) {
        String apiKey;
        try {
            apiKey = decryptStoredKey();
        } catch (Exception error) {
            resolve(call, failure("TOKEN_ERROR",
                    "The stored key could not be decrypted. Re-save it in Settings."));
            return;
        }

        if (apiKey == null || apiKey.isEmpty()) {
            resolve(call, failure("NO_KEY",
                    "No Gemini API key is configured. Add one in Settings."));
            return;
        }

        executor.execute(() -> {
            try {
                resolve(call, createLiveToken(apiKey));
            } catch (Exception error) {
                resolve(call, failure("TOKEN_ERROR", describe(error)));
            }
        });
    }

    private JSObject createLiveToken(String apiKey) throws Exception {
        String body = new JSONObject()
                .put("uses", 1)
                .put("expireTime", Instant.now().plusSeconds(TOKEN_TTL_SECONDS).toString())
                .put("newSessionExpireTime",
                        Instant.now().plusSeconds(NEW_SESSION_TTL_SECONDS).toString())
                .toString();

        HttpURLConnection connection = (HttpURLConnection) new URL(TOKEN_ENDPOINT).openConnection();
        try {
            connection.setRequestMethod("POST");
            connection.setConnectTimeout(10_000);
            connection.setReadTimeout(15_000);
            connection.setDoOutput(true);
            connection.setRequestProperty("Content-Type", "application/json");
            connection.setRequestProperty("x-goog-api-key", apiKey);
            try (OutputStream stream = connection.getOutputStream()) {
                stream.write(body.getBytes(StandardCharsets.UTF_8));
            }

            int status = connection.getResponseCode();
            String response = readStream(status >= 400
                    ? connection.getErrorStream()
                    : connection.getInputStream());
            if (status < 200 || status >= 300) {
                String message = response == null || response.isEmpty()
                        ? "Gemini answered " + status + "."
                        : response;
                throw new IllegalStateException(message);
            }

            JSONObject json = new JSONObject(response);
            String token = json.optString("name", null);
            if (token == null || token.isEmpty()) {
                throw new IllegalStateException(
                        "The token response had no token name. Check that the key has Live API access.");
            }
            String expiresAt = json.optString("expireTime",
                    Instant.now().plusSeconds(TOKEN_TTL_SECONDS).toString());

            JSObject result = new JSObject();
            result.put("ok", true);
            result.put("token", token);
            result.put("expiresAt", expiresAt);
            return result;
        } finally {
            connection.disconnect();
        }
    }

    private JSObject statusResult() {
        JSObject status = new JSObject();
        boolean configured;
        try {
            configured = decryptStoredKey() != null;
        } catch (Exception error) {
            configured = false;
        }
        status.put("configured", configured);
        status.put("secure", true);
        return status;
    }

    private SharedPreferences preferences() {
        return getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    private String decryptStoredKey() throws Exception {
        String payload = preferences().getString(PREF_KEY, null);
        if (payload == null || payload.isEmpty()) return null;

        String[] pieces = payload.split(":", 2);
        if (pieces.length != 2) {
            preferences().edit().remove(PREF_KEY).apply();
            return null;
        }
        byte[] iv = Base64.decode(pieces[0], Base64.NO_WRAP);
        byte[] encrypted = Base64.decode(pieces[1], Base64.NO_WRAP);

        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, iv));
        return new String(cipher.doFinal(encrypted), StandardCharsets.UTF_8);
    }

    private String encrypt(String value) throws Exception {
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, key());
        String iv = Base64.encodeToString(cipher.getIV(), Base64.NO_WRAP);
        String encrypted = Base64.encodeToString(
                cipher.doFinal(value.getBytes(StandardCharsets.UTF_8)), Base64.NO_WRAP);
        return iv + ":" + encrypted;
    }

    private SecretKey key() throws Exception {
        KeyStore keyStore = KeyStore.getInstance("AndroidKeyStore");
        keyStore.load(null);
        if (keyStore.containsAlias(KEY_ALIAS)) {
            return ((KeyStore.SecretKeyEntry) keyStore.getEntry(KEY_ALIAS, null)).getSecretKey();
        }

        KeyGenerator generator = KeyGenerator.getInstance(
                KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(KEY_ALIAS,
                KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setRandomizedEncryptionRequired(true)
                .build());
        return generator.generateKey();
    }

    private void resolve(PluginCall call, JSObject result) {
        getActivity().runOnUiThread(() -> call.resolve(result));
    }

    private static JSObject failure(String code, String message) {
        JSObject result = new JSObject();
        result.put("ok", false);
        result.put("code", code);
        result.put("message", message);
        return result;
    }

    private static String describe(Exception error) {
        String message = error.getMessage();
        if (message == null || message.isEmpty()) {
            return "Could not create a Gemini Live session.";
        }
        return message;
    }

    private static String readStream(@NonNull InputStream stream) throws Exception {
        try (BufferedReader reader = new BufferedReader(
                new InputStreamReader(stream, StandardCharsets.UTF_8))) {
            StringBuilder builder = new StringBuilder();
            String line;
            while ((line = reader.readLine()) != null) {
                builder.append(line);
            }
            return builder.toString();
        } finally {
            stream.close();
        }
    }
}
