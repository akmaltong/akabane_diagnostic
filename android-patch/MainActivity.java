package com.akmal.akabane;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.ContentValues;
import android.os.Build;
import android.os.Environment;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.webkit.WebViewClient;
import androidx.core.content.FileProvider;
import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.io.OutputStream;
import android.net.Uri;
import android.os.Bundle;
import android.os.SystemClock;
import android.speech.RecognizerIntent;
import android.speech.tts.TextToSpeech;
import android.view.KeyEvent;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.Toast;

import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;

import com.getcapacitor.BridgeActivity;

import org.json.JSONObject;

import java.util.ArrayList;

import java.util.Locale;

/**
 * Акабане: Bluetooth-пульт от штатива (он шлёт «громкость +/-»),
 * озвучка точек, экран без затухания во время диагностики
 * и диктовка заметок голосом (системное распознавание речи).
 * Файл копируется поверх сгенерированного Capacitor (см. build-apk.yml).
 */
public class MainActivity extends BridgeActivity {
    private volatile boolean remoteActive = false;
    private TextToSpeech tts;
    private boolean ttsReady = false;
    private ActivityResultLauncher<Intent> dictationLauncher;
    private long lastBackAt = 0;
    private final android.os.Handler ui = new android.os.Handler(android.os.Looper.getMainLooper());
    private WebView pdfView; // держим ссылку, пока печатается PDF

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        dictationLauncher = registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), result -> {
            String text = "";
            if (result.getResultCode() == RESULT_OK && result.getData() != null) {
                ArrayList<String> list = result.getData().getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
                if (list != null && !list.isEmpty()) text = list.get(0);
            }
            sendDictation(text, null);
        });
        tts = new TextToSpeech(this, status -> {
            if (status == TextToSpeech.SUCCESS) {
                tts.setLanguage(new Locale("ru", "RU"));
                ttsReady = true;
            }
        });
        WebView wv = getBridge() != null ? getBridge().getWebView() : null;
        if (wv != null) wv.addJavascriptInterface(new NativeApi(), "AkabaneNative");
        // Жест/кнопка «назад»: не закрываем приложение, а возвращаемся по шагам
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() { handleBack(); }
        });
    }

    /**
     * 1) страница сама закрывает окно/экран (window.akabaneBack);
     * 2) шаг назад по истории WebView;
     * 3) если мы не на главной — открываем главное меню;
     * 4) на главной — двойное «назад» сворачивает приложение (не убивает его).
     */
    private void handleBack() {
        final WebView wv = getBridge() != null ? getBridge().getWebView() : null;
        if (wv == null) { moveTaskToBack(true); return; }
        wv.evaluateJavascript(
            "(function(){try{return !!(window.akabaneBack&&window.akabaneBack());}catch(e){return false;}})()",
            result -> {
                if ("true".equals(result)) return;
                if (wv.canGoBack()) { wv.goBack(); return; }
                String url = wv.getUrl();
                Uri uri = url == null ? null : Uri.parse(url);
                String path = uri == null || uri.getPath() == null ? "/" : uri.getPath();
                if (uri != null && !path.equals("/") && !path.equals("/index.html")) {
                    wv.loadUrl(uri.getScheme() + "://" + uri.getAuthority() + "/index.html");
                    return;
                }
                long now = SystemClock.uptimeMillis();
                if (now - lastBackAt < 2000) {
                    moveTaskToBack(true);
                } else {
                    lastBackAt = now;
                    Toast.makeText(MainActivity.this, "Ещё раз «назад» — свернуть приложение", Toast.LENGTH_SHORT).show();
                }
            });
    }

    @Override
    public void onResume() {
        super.onResume();
        WebView wv = getBridge() != null ? getBridge().getWebView() : null;
        if (wv != null) { wv.onResume(); wv.resumeTimers(); }
    }

    @Override
    public void onDestroy() {
        if (tts != null) { tts.stop(); tts.shutdown(); }
        super.onDestroy();
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        int code = event.getKeyCode();
        boolean remoteKey = code == KeyEvent.KEYCODE_VOLUME_UP || code == KeyEvent.KEYCODE_VOLUME_DOWN
                || code == KeyEvent.KEYCODE_CAMERA || code == KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE
                || code == KeyEvent.KEYCODE_HEADSETHOOK;
        if (!remoteKey) return super.dispatchKeyEvent(event);
        if (event.getAction() == KeyEvent.ACTION_DOWN && event.getRepeatCount() == 0) {
            long lag = Math.max(0, SystemClock.uptimeMillis() - event.getEventTime());
            String name = KeyEvent.keyCodeToString(code).replace("KEYCODE_", "");
            WebView wv = getBridge() != null ? getBridge().getWebView() : null;
            if (wv != null) {
                wv.evaluateJavascript("window.akabaneRemoteNative && window.akabaneRemoteNative('" + name + "'," + lag + ")", null);
            }
        }
        // Во время диагностики громкость не меняем — кнопка работает только как старт/стоп
        if (remoteActive) return true;
        return super.dispatchKeyEvent(event);
    }

    private void sendDictation(String text, String error) {
        WebView wv = getBridge() != null ? getBridge().getWebView() : null;
        if (wv == null) return;
        String js = "window.akabaneDictationResult && window.akabaneDictationResult("
                + JSONObject.quote(text == null ? "" : text) + ","
                + (error == null ? "null" : JSONObject.quote(error)) + ")";
        runOnUiThread(() -> wv.evaluateJavascript(js, null));
    }

    private class NativeApi {
        @JavascriptInterface
        public void dictate() {
            runOnUiThread(() -> {
                Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "ru-RU");
                i.putExtra(RecognizerIntent.EXTRA_PROMPT, "Говорите — текст попадёт в заметку");
                try {
                    dictationLauncher.launch(i);
                } catch (ActivityNotFoundException e) {
                    sendDictation("", "на телефоне нет распознавания речи Google");
                }
            });
        }

        @JavascriptInterface
        public void setRemoteActive(boolean on) { remoteActive = on; }

        @JavascriptInterface
        public void keepScreenOn(final boolean on) {
            runOnUiThread(() -> {
                if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
        }

        @JavascriptInterface
        public void speak(String text) {
            if (tts != null && ttsReady && text != null) tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "akabane");
        }

        /** Готовый PDF (base64 из страницы) → файл → копия в «Загрузки/Akabane» + окно «Поделиться». */
        @JavascriptInterface
        public void savePdf(final String base64, final String fileName, final String mode) {
            final boolean share = !"save".equals(mode);
            final String name = safeName(fileName);
            try {
                byte[] data = android.util.Base64.decode(base64, android.util.Base64.DEFAULT);
                File dir = new File(getCacheDir(), "pdf");
                //noinspection ResultOfMethodCallIgnored
                dir.mkdirs();
                final File out = new File(dir, name);
                try (java.io.FileOutputStream fos = new java.io.FileOutputStream(out)) { fos.write(data); }
                runOnUiThread(() -> {
                    if (share) { sharePdf(out); return; }
                    String saved = saveToDownloads(out);
                    if (saved != null) pdfResult(true, "PDF сохранён в " + saved);
                    else { pdfResult(true, "Выберите, куда сохранить PDF"); sharePdf(out); }
                });
            } catch (Throwable t) {
                pdfResult(false, "Не получилось сохранить PDF: " + t.getMessage());
            }
        }

        /** Запасной путь: системное окно печати с «Сохранить как PDF». */
        @JavascriptInterface
        public void printPdf(final String html, final String fileName) {
            runOnUiThread(() -> printViaSystem(html, safeName(fileName)));
        }
    }

    private String safeName(String name) {
        String n = (name == null || name.trim().isEmpty()) ? "Akabane.pdf" : name.trim();
        n = n.replaceAll("[\\\\/:*?\"<>|\\s]+", "_");
        if (!n.toLowerCase(Locale.ROOT).endsWith(".pdf")) n += ".pdf";
        return n;
    }

    private void pdfResult(boolean ok, String message) {
        WebView wv = getBridge() != null ? getBridge().getWebView() : null;
        if (wv == null) return;
        String js = "window.akabanePdfResult && window.akabanePdfResult(" + ok + "," + JSONObject.quote(message == null ? "" : message) + ")";
        runOnUiThread(() -> wv.evaluateJavascript(js, null));
    }

    private void printViaSystem(String html, String name) {
        final WebView v = new WebView(this);
        pdfView = v;
        v.getSettings().setJavaScriptEnabled(false);
        final boolean[] done = {false};
        final Runnable go = () -> {
            if (done[0]) return;
            done[0] = true;
            try {
                PrintManager pm = (PrintManager) getSystemService(PRINT_SERVICE);
                pm.print(name, v.createPrintDocumentAdapter(name), new PrintAttributes.Builder()
                        .setMediaSize(PrintAttributes.MediaSize.ISO_A4).build());
            } catch (Throwable t) {
                pdfResult(false, "Не получилось открыть печать: " + t.getMessage());
            }
        };
        v.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) { ui.postDelayed(go, 800); }
        });
        v.loadDataWithBaseURL("https://akabane.app/", html, "text/html", "UTF-8", null);
        // если страница так и не сообщила о загрузке — всё равно открываем печать
        ui.postDelayed(go, 8000);
    }

    private String saveToDownloads(File file) {
        if (Build.VERSION.SDK_INT < 29) return null;
        try {
            ContentValues cv = new ContentValues();
            cv.put(MediaStore.MediaColumns.DISPLAY_NAME, file.getName());
            cv.put(MediaStore.MediaColumns.MIME_TYPE, "application/pdf");
            cv.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Akabane");
            Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
            if (uri == null) return null;
            try (InputStream in = new FileInputStream(file); OutputStream os = getContentResolver().openOutputStream(uri)) {
                byte[] buf = new byte[8192];
                int r;
                while ((r = in.read(buf)) > 0) os.write(buf, 0, r);
            }
            return "Загрузки/Akabane";
        } catch (Throwable t) {
            return null;
        }
    }

    private void sharePdf(File file) {
        try {
            Uri uri = FileProvider.getUriForFile(this, getPackageName() + ".fileprovider", file);
            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType("application/pdf");
            send.putExtra(Intent.EXTRA_STREAM, uri);
            send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            Intent chooser = Intent.createChooser(send, "Отправить отчёт");
            chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivity(chooser);
        } catch (Throwable t) {
            pdfResult(false, "Не удалось открыть «Поделиться»: " + t.getMessage());
        }
    }
}
