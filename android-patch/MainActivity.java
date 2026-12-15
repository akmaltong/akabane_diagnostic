package com.akmal.akabane;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.ContentValues;
import android.os.Build;
import android.os.Environment;
import android.print.PageRange;
import android.print.PdfPrint;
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

        /** Отчёт (HTML) → PDF-файл → копия в «Загрузки/Akabane» + окно «Поделиться» (Telegram, WhatsApp…). */
        @JavascriptInterface
        public void makePdf(final String html, final String fileName) {
            runOnUiThread(() -> createPdf(html, fileName));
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

    private void createPdf(String html, String fileName) {
        final String name = safeName(fileName);
        final WebView v = new WebView(this);
        pdfView = v;
        v.getSettings().setJavaScriptEnabled(false);
        v.getSettings().setLoadsImagesAutomatically(true);
        v.setWebViewClient(new WebViewClient() {
            private boolean started = false;
            @Override
            public void onPageFinished(WebView view, String url) {
                if (started) return;
                started = true;
                // даём картинкам точек догрузиться
                view.postDelayed(() -> printToPdf(view, name), 1200);
            }
        });
        v.loadDataWithBaseURL("https://akabane.app/", html, "text/html", "UTF-8", null);
    }

    private void printToPdf(WebView view, String name) {
        final PrintAttributes attrs = new PrintAttributes.Builder()
                .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                .setResolution(new PrintAttributes.Resolution("pdf", "pdf", 300, 300))
                .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
                .build();
        final PrintDocumentAdapter adapter = view.createPrintDocumentAdapter(name);
        File dir = new File(getCacheDir(), "pdf");
        //noinspection ResultOfMethodCallIgnored
        dir.mkdirs();
        final File out = new File(dir, name);
        try {
            PdfPrint.write(adapter, attrs, out, new PdfPrint.Callback() {
                @Override
                public void onDone(File file) {
                    runOnUiThread(() -> {
                        pdfView = null;
                        String saved = saveToDownloads(file);
                        sharePdf(file);
                        pdfResult(true, saved != null ? "PDF сохранён в " + saved : "PDF готов");
                    });
                }

                @Override
                public void onError(String message) {
                    runOnUiThread(() -> fallbackPrint(view, name, message));
                }
            });
        } catch (Throwable t) {
            fallbackPrint(view, name, String.valueOf(t));
        }
    }

    /** Если прямую запись PDF система не дала — обычное окно печати с «Сохранить как PDF». */
    private void fallbackPrint(WebView view, String name, String reason) {
        try {
            PrintManager pm = (PrintManager) getSystemService(PRINT_SERVICE);
            pm.print(name, view.createPrintDocumentAdapter(name), new PrintAttributes.Builder()
                    .setMediaSize(PrintAttributes.MediaSize.ISO_A4).build());
            pdfResult(true, "Выберите «Сохранить как PDF»");
        } catch (Throwable t) {
            pdfResult(false, "Не получилось создать PDF: " + reason);
        }
        pdfView = null;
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
