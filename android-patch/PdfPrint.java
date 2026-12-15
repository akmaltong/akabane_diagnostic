package android.print;

import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;

import java.io.File;

/**
 * Пишет PrintDocumentAdapter (из WebView) прямо в PDF-файл без системного окна печати.
 * Лежит в пакете android.print, потому что колбэки печати создаются только оттуда.
 * Если на каком-то Android это не сработает, MainActivity открывает обычное окно «Сохранить как PDF».
 */
public class PdfPrint {
    public interface Callback {
        void onDone(File file);
        void onError(String message);
    }

    public static void write(final PrintDocumentAdapter adapter, PrintAttributes attrs, final File file, final Callback cb) {
        adapter.onStart();
        adapter.onLayout(null, attrs, new CancellationSignal(), new PrintDocumentAdapter.LayoutResultCallback() {
            @Override
            public void onLayoutFinished(PrintDocumentInfo info, boolean changed) {
                try {
                    final ParcelFileDescriptor pfd = ParcelFileDescriptor.open(file,
                            ParcelFileDescriptor.MODE_CREATE | ParcelFileDescriptor.MODE_TRUNCATE | ParcelFileDescriptor.MODE_READ_WRITE);
                    adapter.onWrite(new PageRange[]{PageRange.ALL_PAGES}, pfd, new CancellationSignal(),
                            new PrintDocumentAdapter.WriteResultCallback() {
                                @Override
                                public void onWriteFinished(PageRange[] pages) {
                                    try { pfd.close(); } catch (Exception ignored) {}
                                    adapter.onFinish();
                                    cb.onDone(file);
                                }

                                @Override
                                public void onWriteFailed(CharSequence error) {
                                    try { pfd.close(); } catch (Exception ignored) {}
                                    adapter.onFinish();
                                    cb.onError(error == null ? "write failed" : error.toString());
                                }

                                @Override
                                public void onWriteCancelled() {
                                    try { pfd.close(); } catch (Exception ignored) {}
                                    cb.onError("cancelled");
                                }
                            });
                } catch (Throwable t) {
                    cb.onError(String.valueOf(t));
                }
            }

            @Override
            public void onLayoutFailed(CharSequence error) {
                cb.onError(error == null ? "layout failed" : error.toString());
            }
        }, null);
    }
}
