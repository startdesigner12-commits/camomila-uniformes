package br.com.camomila.uniformes;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import androidx.core.content.FileProvider;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

/** App da Camomila Uniformes para Android: abre o sistema publicado numa janela própria (com cache para funcionar sem internet). */
public class MainActivity extends Activity {
    static final String APP_URL = "https://startdesigner12-commits.github.io/camomila-uniformes/";
    static final String APP_HOST = "startdesigner12-commits.github.io";
    static final int PICK_FILE = 42;

    WebView web;
    ValueCallback<Uri[]> fileCallback;
    WebView printView;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        web = new WebView(this);
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setSupportMultipleWindows(false);
        s.setJavaScriptCanOpenWindowsAutomatically(true);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setUserAgentString(s.getUserAgentString() + " CamomilaAndroid/1.0");
        web.addJavascriptInterface(new Bridge(), "CamomilaAndroid");

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri u = req.getUrl();
                String scheme = u.getScheme() == null ? "" : u.getScheme();
                if ((scheme.equals("https") || scheme.equals("http")) && APP_HOST.equals(u.getHost())) return false;
                if (scheme.equals("blob") || scheme.equals("data") || scheme.equals("about")) return false;
                openExternal(u);
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = cb;
                Intent i = params.createIntent();
                try { startActivityForResult(i, PICK_FILE); } catch (ActivityNotFoundException e) { fileCallback = null; return false; }
                return true;
            }
        });
        if (savedInstanceState != null) web.restoreState(savedInstanceState); else web.loadUrl(APP_URL);
    }

    void openExternal(Uri u) {
        try {
            Intent i = new Intent(Intent.ACTION_VIEW, u);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
        } catch (ActivityNotFoundException e) {
            // whatsapp:// sem o WhatsApp instalado: tenta pelo site
            if ("whatsapp".equals(u.getScheme())) {
                String phone = u.getQueryParameter("phone"), text = u.getQueryParameter("text");
                String url = "https://wa.me/" + (phone == null ? "" : phone) + (text == null ? "" : "?text=" + Uri.encode(text));
                try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); } catch (Exception ignored) {}
            } else {
                Toast.makeText(this, "Não encontrei um app para abrir isso.", Toast.LENGTH_SHORT).show();
            }
        }
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        if (req == PICK_FILE && fileCallback != null) {
            fileCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(res, data));
            fileCallback = null;
            return;
        }
        super.onActivityResult(req, res, data);
    }

    @Override
    public void onBackPressed() {
        // Fecha janela aberta no app (modal / pré-visualização) ou volta a página; senão sai.
        web.evaluateJavascript("(function(){var b=document.querySelector('.preview [data-a=back]')||document.querySelector('.modal [data-x=cancel]')||document.querySelector('.modal .close, .modal [aria-label=Fechar]');if(b){b.click();return 'ok';}return '';})()", r -> {
            if (r != null && r.contains("ok")) return;
            if (web.canGoBack()) web.goBack(); else MainActivity.super.onBackPressed();
        });
    }

    @Override
    protected void onSaveInstanceState(Bundle out) { super.onSaveInstanceState(out); web.saveState(out); }

    File writeCache(String name, byte[] bytes) throws Exception {
        File dir = new File(getCacheDir(), "share");
        dir.mkdirs();
        File f = new File(dir, name.replaceAll("[\\\\/:*?\"<>|]+", "-"));
        try (FileOutputStream o = new FileOutputStream(f)) { o.write(bytes); }
        return f;
    }

    void toast(String t) { runOnUiThread(() -> Toast.makeText(this, t, Toast.LENGTH_LONG).show()); }

    /** Ponte usada pelo site: salvar arquivo, compartilhar (WhatsApp etc.) e imprimir / salvar como PDF. */
    class Bridge {
        @JavascriptInterface
        public void saveFile(String name, String mime, String b64, boolean openAfter) {
            try {
                byte[] bytes = Base64.decode(b64, Base64.DEFAULT);
                Uri uri;
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues cv = new ContentValues();
                    cv.put(MediaStore.Downloads.DISPLAY_NAME, name);
                    cv.put(MediaStore.Downloads.MIME_TYPE, mime);
                    cv.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Camomila");
                    uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
                    try (OutputStream o = getContentResolver().openOutputStream(uri)) { o.write(bytes); }
                } else {
                    File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "Camomila");
                    dir.mkdirs();
                    File f = new File(dir, name);
                    try (FileOutputStream o = new FileOutputStream(f)) { o.write(bytes); }
                    uri = FileProvider.getUriForFile(MainActivity.this, "br.com.camomila.uniformes.files", writeCache(name, bytes));
                }
                toast("Salvo em Downloads/Camomila: " + name);
                if (openAfter) shareFile(name, mime, b64);
            } catch (Exception e) {
                toast("Não consegui salvar: " + e.getMessage());
            }
        }

        @JavascriptInterface
        public void shareFile(String name, String mime, String b64) {
            try {
                File f = writeCache(name, Base64.decode(b64, Base64.DEFAULT));
                Uri uri = FileProvider.getUriForFile(MainActivity.this, "br.com.camomila.uniformes.files", f);
                Intent i = new Intent(Intent.ACTION_SEND);
                i.setType(mime);
                i.putExtra(Intent.EXTRA_STREAM, uri);
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                runOnUiThread(() -> startActivity(Intent.createChooser(i, "Enviar " + name)));
            } catch (Exception e) {
                toast("Não consegui compartilhar: " + e.getMessage());
            }
        }

        @JavascriptInterface
        public void printHtml(String html, String title) {
            runOnUiThread(() -> {
                printView = new WebView(MainActivity.this);
                printView.getSettings().setJavaScriptEnabled(false);
                printView.setWebViewClient(new WebViewClient() {
                    @Override
                    public void onPageFinished(WebView v, String url) {
                        v.postDelayed(() -> {
                            PrintManager pm = (PrintManager) getSystemService(PRINT_SERVICE);
                            String job = (title == null || title.isEmpty()) ? "Camomila Uniformes" : title;
                            pm.print(job, v.createPrintDocumentAdapter(job), new PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build());
                        }, 600);
                    }
                });
                printView.loadDataWithBaseURL(APP_URL, html, "text/html", "UTF-8", null);
            });
        }
    }
}
