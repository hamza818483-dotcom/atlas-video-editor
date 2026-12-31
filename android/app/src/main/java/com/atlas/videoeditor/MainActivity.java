package com.atlas.videoeditor;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.DownloadManager;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.Settings;
import android.database.Cursor;
import android.provider.MediaStore.Files;
import android.util.Base64;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import java.io.BufferedReader;
import java.io.File;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.util.HashMap;
import java.util.Map;

/**
 * ATLAS Video Editor — professional APK shell.
 * Live editor WebView-e chole; Send Gemini/ChatGPT/Claude native
 * bridge diye direct oi app-e audio attached + prompt lekha jay.
 */
public class MainActivity extends Activity {
    private static final String EDITOR_URL = "https://atlas-video-editor.pages.dev/";
    private static final int REQ_FILE = 1001;

    private WebView web;
    private ProgressBar progress;
    private LinearLayout errorView;
    private ValueCallback<Uri[]> fileCallback;
    private Uri cameraUri;
    private String pendingUpdateUrl = null;
    private boolean awaitingInstallPermission = false;
    private LinearLayout pullIndicator;
    private TextView pullText;
    private boolean pullRefreshing = false;
    private volatile boolean pageAtTop = true;
    private volatile float noPullL, noPullT, noPullR, noPullB; // px, video/canvas area

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        PullLayout root = new PullLayout(this);

        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        s.setSupportZoom(false);           // editor-er moto zoom lock
        s.setBuiltInZoomControls(false);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setUserAgentString(s.getUserAgentString() + " AtlasVideoEditorApp/1.9");
        web.addJavascriptInterface(new Bridge(), "AtlasNative");
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new Chrome());
        web.setDownloadListener(this::onDownload);
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));

        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progress.setMax(100);
        FrameLayout.LayoutParams pp = new FrameLayout.LayoutParams(-1, dp(3));
        pp.gravity = Gravity.TOP;
        root.addView(progress, pp);

        // Pull-to-refresh indicator pill (PullLayout niche).
        pullIndicator = new LinearLayout(this);
        pullIndicator.setOrientation(LinearLayout.HORIZONTAL);
        pullIndicator.setGravity(Gravity.CENTER);
        pullIndicator.setPadding(dp(14), dp(8), dp(14), dp(8));
        GradientDrawable pill = new GradientDrawable();
        pill.setColor(Color.WHITE);
        pill.setCornerRadius(dp(999));
        pill.setStroke(dp(1), Color.rgb(229, 231, 235));
        pullIndicator.setBackground(pill);
        pullIndicator.setElevation(dp(6));
        ProgressBar spin = new ProgressBar(this);
        pullIndicator.addView(spin, new LinearLayout.LayoutParams(dp(18), dp(18)));
        pullText = new TextView(this);
        pullText.setText("Niche tanun refresh-er jonno");
        pullText.setTextSize(13);
        pullText.setTextColor(Color.rgb(17, 24, 39));
        pullText.setPadding(dp(8), 0, 0, 0);
        pullIndicator.addView(pullText);
        pullIndicator.setVisibility(View.GONE);
        FrameLayout.LayoutParams pullLp = new FrameLayout.LayoutParams(-2, -2);
        pullLp.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
        pullLp.topMargin = dp(10);
        root.addView(pullIndicator, pullLp);

        errorView = buildErrorView();
        errorView.setVisibility(View.GONE);
        root.addView(errorView, new FrameLayout.LayoutParams(-1, -1));

        setContentView(root);
        if (saved != null) web.restoreState(saved); else web.loadUrl(EDITOR_URL);
    }


    /* ---------------- In-app update (smooth banner) ----------------
     * App khulle blocking popup na (user 2026-12-31, LMS-er moto):
     * web banner niche thin bar-e dekhay, close chaple oi version-er
     * jonno chup. Native dialog nai — banner Update chaple bridge
     * updateApp() diye download+install flow chole. */

    private int installedVersionCode() {
        try {
            PackageInfo info = getPackageManager().getPackageInfo(getPackageName(), 0);
            return (int) (Build.VERSION.SDK_INT >= 28
                    ? info.getLongVersionCode() : info.versionCode);
        } catch (Exception e) { return 0; }
    }

    @Override protected void onResume() {
        super.onResume();
        // Background theke khulle onCreate chole na — prottek foreground-e
        // update check, na hole popup miss hoy.
        if (web != null) web.evaluateJavascript(
                "window.dispatchEvent(new Event('atlas-check-update'))", null);
        if (awaitingInstallPermission && pendingUpdateUrl != null) {
            awaitingInstallPermission = false;
            String url = pendingUpdateUrl;
            pendingUpdateUrl = null;
            if (Build.VERSION.SDK_INT < 26
                    || getPackageManager().canRequestPackageInstalls()) {
                startUpdateDownload(url);
            } else {
                toast("Install permission na dile update install hobe na — Update abar chapben");
            }
        }
    }

    /* LMS-er moto update system (user order 2026-12-31): Update chaple
     * download, download sesh holei install popup auto. LMS theke neya
     * lesson: Intent.createChooser() FLAG_GRANT_READ_URI_PERMISSION
     * propagate kore na, Samsung installer chup kore bondho hoye jay —
     * tai direct ACTION_VIEW + ClipData grant, chooser na. Install
     * intent fail hole LMS-er external browser flow fallback. */
    private void downloadAndInstall(String apkUrl) {
        if (apkUrl == null || apkUrl.isEmpty()) apkUrl = EDITOR_URL + "atlas-video-editor.apk";
        // Unknown sources permission na thakle install intent chup kore
        // fail kore (popup ashe na) — age settings-e niye permission nao,
        // fire ashle onResume theke download+install cholbe.
        if (Build.VERSION.SDK_INT >= 26
                && !getPackageManager().canRequestPackageInstalls()) {
            pendingUpdateUrl = apkUrl;
            awaitingInstallPermission = true;
            toast("Install permission din — settings khulche, Allow kore fire ashun");
            try {
                Intent s = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + getPackageName()));
                startActivity(s);
            } catch (ActivityNotFoundException e) {
                awaitingInstallPermission = false;
                openExternalDownload(apkUrl);
            }
            return;
        }
        startUpdateDownload(apkUrl);
    }

    private void startUpdateDownload(String apkUrl) {
        try {
            File dir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
            if (dir == null) dir = new File(getCacheDir(), "shared");
            //noinspection ResultOfMethodCallIgnored
            dir.mkdirs();
            File dest = new File(dir, "atlas-video-editor-update.apk");
            //noinspection ResultOfMethodCallIgnored
            if (dest.exists()) dest.delete(); // purono file-e rename/atka na
            DownloadManager.Request r = new DownloadManager.Request(Uri.parse(apkUrl));
            r.setMimeType("application/vnd.android.package-archive");
            r.setTitle("ATLAS Video Editor update");
            r.setNotificationVisibility(
                    DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            r.setDestinationUri(Uri.fromFile(dest));
            DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
            long id = dm.enqueue(r);
            toast("Update download hocche — sesh holei install popup ashbe");
            android.content.BroadcastReceiver rcv = new android.content.BroadcastReceiver() {
                @Override public void onReceive(Context c, Intent in) {
                    if (in.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1) != id) return;
                    try { unregisterReceiver(this); } catch (Exception ignored) { }
                    int status = -1;
                    try (Cursor cur = dm.query(new DownloadManager.Query().setFilterById(id))) {
                        if (cur != null && cur.moveToFirst()) {
                            status = cur.getInt(cur.getColumnIndexOrThrow(
                                    DownloadManager.COLUMN_STATUS));
                        }
                    } catch (Exception ignored) { }
                    if (status == DownloadManager.STATUS_SUCCESSFUL
                            && dest.exists() && dest.length() > 10000) {
                        installApk(dest, apkUrl);
                    } else {
                        runOnUiThread(() -> new AlertDialog.Builder(MainActivity.this)
                                .setTitle("Update download hoy ni")
                                .setMessage("Internet check kore abar try korun.")
                                .setPositiveButton("Abar try", (d, w) -> downloadAndInstall(apkUrl))
                                .setNegativeButton("Pore", null)
                                .show());
                    }
                }
            };
            if (Build.VERSION.SDK_INT >= 33) {
                registerReceiver(rcv, new android.content.IntentFilter(
                        DownloadManager.ACTION_DOWNLOAD_COMPLETE), Context.RECEIVER_EXPORTED);
            } else {
                registerReceiver(rcv, new android.content.IntentFilter(
                        DownloadManager.ACTION_DOWNLOAD_COMPLETE));
            }
        } catch (Exception e) {
            openExternalDownload(apkUrl);
        }
    }

    private void installApk(File apk, String apkUrl) {
        // ShareProvider cache/shared charao external Downloads theke pore.
        Uri uri = Uri.parse("content://com.atlas.videoeditor.share/" + apk.getName());
        Intent install = new Intent(Intent.ACTION_VIEW);
        install.setDataAndType(uri, "application/vnd.android.package-archive");
        install.setClipData(new ClipData("ATLAS update",
                new String[]{"application/vnd.android.package-archive"},
                new ClipData.Item(uri)));
        install.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION
                | Intent.FLAG_ACTIVITY_NEW_TASK);
        try { startActivity(install); }
        catch (ActivityNotFoundException e) { openExternalDownload(apkUrl); }
    }

    /** LMS-er proven fallback: external browser-e download, seshe
     *  notification/file tap kore install. */
    private void openExternalDownload(String apkUrl) {
        toast("Browser-e download khulche — sesh hole file tap kore Install korun");
        try {
            Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(apkUrl));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
        } catch (ActivityNotFoundException e) { toast("Download khula jay ni"); }
    }

    /* Proper pull-to-refresh (user 2026-12-31 19:35: ager header-zone
     * version phone-e kaj kore nai). SwipeRefreshLayout androidx chara
     * nai, tai eki behaviour nijer layout-e: page scroll top-e thakle
     * screen-er JE KONO jayga theke niche tan dile indicator + refresh.
     * Shudhu video/canvas area theke tanle na (frame drag conflict) —
     * web touchstart-e oi rect bridge diye pathay. Refresh-e state
     * localStorage theke restore hoy, kaj hare na. */
    private class PullLayout extends FrameLayout {
        private float downX, downY;
        private boolean canPull, pulling;
        PullLayout(Context c) { super(c); }

        @Override public boolean onInterceptTouchEvent(MotionEvent e) {
            switch (e.getActionMasked()) {
                case MotionEvent.ACTION_DOWN:
                    downX = e.getX(); downY = e.getY(); pulling = false;
                    canPull = !pullRefreshing
                            && (pageAtTop || web.getScrollY() <= 1)
                            && !inNoPull(e.getX(), e.getY());
                    break;
                case MotionEvent.ACTION_MOVE:
                    if (canPull) {
                        float dy = e.getY() - downY;
                        float dx = Math.abs(e.getX() - downX);
                        if (dy > dp(18) && dy > dx * 1.4f) {
                            pulling = true;
                            return true; // WebView CANCEL pabe, pull amader
                        }
                        if (dy < -dp(8) || dx > dp(24)) canPull = false;
                    }
                    break;
                case MotionEvent.ACTION_UP:
                case MotionEvent.ACTION_CANCEL:
                case MotionEvent.ACTION_POINTER_DOWN:
                    canPull = false;
                    break;
            }
            return false;
        }

        @Override public boolean onTouchEvent(MotionEvent e) {
            if (!pulling) return super.onTouchEvent(e);
            switch (e.getActionMasked()) {
                case MotionEvent.ACTION_MOVE: {
                    float dy = Math.max(0, e.getY() - downY);
                    float shift = Math.min(dy * 0.4f, dp(72));
                    web.setTranslationY(shift);
                    pullIndicator.setVisibility(View.VISIBLE);
                    pullIndicator.setTranslationY(Math.min(dy * 0.5f, dp(80)));
                    pullIndicator.setAlpha(Math.min(1f, dy / dp(64)));
                    pullText.setText(dy > dp(72)
                            ? "Chere din \u2014 refresh hobe"
                            : "Niche tanun refresh-er jonno");
                    return true;
                }
                case MotionEvent.ACTION_UP: {
                    float dy = e.getY() - downY;
                    pulling = false; canPull = false;
                    web.setTranslationY(0);
                    if (dy > dp(72)) {
                        pullRefreshing = true;
                        pullText.setText("Refresh hocche...");
                        pullIndicator.setVisibility(View.VISIBLE);
                        pullIndicator.setAlpha(1f);
                        pullIndicator.setTranslationY(dp(28));
                        web.reload();
                    } else {
                        pullIndicator.setVisibility(View.GONE);
                    }
                    return true;
                }
                default:
                    pulling = false; canPull = false;
                    web.setTranslationY(0);
                    if (!pullRefreshing) pullIndicator.setVisibility(View.GONE);
                    return true;
            }
        }

        private boolean inNoPull(float x, float y) {
            return noPullR > noPullL && x >= noPullL && x <= noPullR
                    && y >= noPullT && y <= noPullB;
        }
    }

    private int dp(int v) { return (int) (v * getResources().getDisplayMetrics().density); }

    private LinearLayout buildErrorView() {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setBackgroundColor(Color.WHITE);
        box.setPadding(dp(32), dp(32), dp(32), dp(32));
        TextView title = new TextView(this);
        title.setText("ATLAS Video Editor");
        title.setTextSize(20);
        title.setTextColor(Color.rgb(17, 24, 39));
        title.setGravity(Gravity.CENTER);
        TextView msg = new TextView(this);
        msg.setText("Internet connection paoa jacche na.\nConnection thik kore abar try korun.");
        msg.setTextSize(15);
        msg.setTextColor(Color.rgb(75, 85, 99));
        msg.setGravity(Gravity.CENTER);
        msg.setPadding(0, dp(12), 0, dp(20));
        Button retry = new Button(this);
        retry.setText("Retry");
        retry.setOnClickListener(v -> {
            errorView.setVisibility(View.GONE);
            web.setVisibility(View.VISIBLE);
            web.reload();
        });
        box.addView(title);
        box.addView(msg);
        box.addView(retry);
        return box;
    }

    private class Client extends WebViewClient {
        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
            Uri url = req.getUrl();
            String scheme = url.getScheme() == null ? "" : url.getScheme();
            if (scheme.equals("intent")) {
                try {
                    Intent i = Intent.parseUri(url.toString(), Intent.URI_INTENT_SCHEME);
                    String fallback = i.getStringExtra("browser_fallback_url");
                    try { startActivity(i); }
                    catch (ActivityNotFoundException e) {
                        if (fallback != null) view.loadUrl(fallback);
                    }
                } catch (Exception ignored) { }
                return true;
            }
            if (scheme.equals("http") || scheme.equals("https")) {
                String host = url.getHost() == null ? "" : url.getHost();
                if (host.endsWith("atlas-video-editor.pages.dev")) return false;
                // AI Studio / onno site browser-e khulbe
                try { startActivity(new Intent(Intent.ACTION_VIEW, url)); }
                catch (ActivityNotFoundException ignored) { }
                return true;
            }
            return false;
        }

        @Override public void onPageFinished(WebView view, String url) {
            pullRefreshing = false;
            if (pullIndicator != null) pullIndicator.setVisibility(View.GONE);
        }

        @Override public void onReceivedError(WebView view, WebResourceRequest req,
                                              WebResourceError err) {
            if (req.isForMainFrame()) {
                web.setVisibility(View.GONE);
                errorView.setVisibility(View.VISIBLE);
            }
        }
    }

    private class Chrome extends WebChromeClient {
        @Override public void onProgressChanged(WebView view, int p) {
            progress.setProgress(p);
            progress.setVisibility(p >= 100 ? View.GONE : View.VISIBLE);
        }

        @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> cb,
                                                   FileChooserParams params) {
            if (fileCallback != null) fileCallback.onReceiveValue(null);
            fileCallback = cb;
            Intent pick = new Intent(Intent.ACTION_GET_CONTENT);
            pick.addCategory(Intent.CATEGORY_OPENABLE);
            String[] types = params.getAcceptTypes();
            pick.setType(types != null && types.length > 0 && !types[0].isEmpty()
                    ? types[0] : "*/*");
            if (types != null && types.length > 1) pick.putExtra(Intent.EXTRA_MIME_TYPES, types);

            Intent camera = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
            try {
                File dir = new File(getCacheDir(), "shared");
                //noinspection ResultOfMethodCallIgnored
                dir.mkdirs();
                File photo = new File(dir, "camera-" + System.currentTimeMillis() + ".jpg");
                //noinspection ResultOfMethodCallIgnored
                photo.createNewFile();
                cameraUri = Uri.parse("content://com.atlas.videoeditor.share/" + photo.getName());
                camera.putExtra(MediaStore.EXTRA_OUTPUT, cameraUri);
                camera.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                        | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            } catch (Exception e) { cameraUri = null; }

            Intent chooser = Intent.createChooser(pick, "Video / file choose korun");
            if (cameraUri != null && camera.resolveActivity(getPackageManager()) != null) {
                chooser.putExtra(Intent.EXTRA_INITIAL_INTENTS, new Intent[]{camera});
            }
            try {
                startActivityForResult(chooser, REQ_FILE);
            } catch (ActivityNotFoundException e) {
                fileCallback = null;
                return false;
            }
            return true;
        }
    }

    @Override protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req != REQ_FILE || fileCallback == null) return;
        Uri[] result = null;
        if (res == RESULT_OK) {
            if (data != null && data.getData() != null) result = new Uri[]{data.getData()};
            else if (cameraUri != null) result = new Uri[]{cameraUri};
        }
        fileCallback.onReceiveValue(result);
        fileCallback = null;
    }

    @Override public void onBackPressed() {
        if (errorView.getVisibility() == View.VISIBLE) { super.onBackPressed(); return; }
        if (web.canGoBack()) web.goBack(); else super.onBackPressed();
    }

    @Override protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    /* ---------------- Download (MP4 / audio) ---------------- */

    private void onDownload(String url, String ua, String disposition, String mime, long len) {
        // APK download hole plain download na — download seshe install
        // popup auto (website popup-er Update button-o ei route-e pore).
        if (url != null && (url.contains(".apk")
                || "application/vnd.android.package-archive".equals(mime))) {
            downloadAndInstall(url);
            return;
        }
        String name = URLUtil.guessFileName(url, disposition, mime);
        if (url.startsWith("blob:") || url.startsWith("data:")) {
            // Blob bytes JS diye chunk-e bridge-e ene Downloads-e save
            String js = "(async()=>{try{const r=await fetch(" + jsStr(url) + ");"
                    + "const b=new Uint8Array(await r.arrayBuffer());"
                    + "AtlasNative.saveStart(" + jsStr(name) + "," + jsStr(mime == null ? "" : mime) + ");"
                    + "for(let i=0;i<b.length;i+=262143){let s='';"
                    + "const c=b.subarray(i,i+262143);for(let j=0;j<c.length;j+=8192)"
                    + "s+=String.fromCharCode.apply(null,c.subarray(j,j+8192));"
                    + "AtlasNative.saveChunk(btoa(s));}"
                    + "AtlasNative.saveEnd();}catch(e){AtlasNative.saveFail(String(e));}})()";
            web.evaluateJavascript(js, null);
            toast("Download hocche...");
            return;
        }
        try {
            DownloadManager.Request r = new DownloadManager.Request(Uri.parse(url));
            r.setMimeType(mime);
            r.setTitle(name);
            r.setNotificationVisibility(
                    DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            r.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name);
            ((DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE)).enqueue(r);
            toast("Download shuru hoyeche");
        } catch (Exception e) {
            toast("Download hoy ni");
        }
    }

    private static String jsStr(String v) {
        return "'" + v.replace("\\", "\\\\").replace("'", "\\'") + "'";
    }

    private void toast(String msg) {
        runOnUiThread(() -> Toast.makeText(this, msg, Toast.LENGTH_LONG).show());
    }

    /* ---------------- JS bridge ---------------- */

    public class Bridge {
        private final Map<String, File> saving = new HashMap<>();
        private File currentSave;
        private String currentMime;

        @JavascriptInterface public boolean isNative() { return true; }

        @JavascriptInterface public int appVersionCode() { return installedVersionCode(); }

        /** Web scroll top-e ache kina — pull-to-refresh gate. */
        @JavascriptInterface public void setPageAtTop(boolean top) { pageAtTop = top; }

        /** Video/canvas rect (CSS px): oi area theke tanle refresh na,
         *  frame drag cholbe. Baki screen jekhan thekei hobe. */
        @JavascriptInterface public void setNoPullRect(
                float l, float t, float r, float b) {
            float d = getResources().getDisplayMetrics().density;
            noPullL = l * d; noPullT = t * d; noPullR = r * d; noPullB = b * d;
        }

        /** Website update popup-er Update button: native download +
         *  seshe install popup auto (plain browser download na). */
        @JavascriptInterface public boolean updateApp(String apkUrl) {
            runOnUiThread(() -> downloadAndInstall(apkUrl));
            return true;
        }

        /** Send: audio attached + prompt lekha, direct oi app-e.
         *  Gemini share payload majhe majhe fele dey (stream thakle
         *  EXTRA_TEXT ignore, audio/wav filter-e na pora, ClipData
         *  grant chara URI porte na para) — tai robust route:
         *  ACTION_SEND_MULTIPLE generic type, audio + prompt.txt dui file,
         *  EXTRA_TEXT/SUBJECT/TITLE prompt, ClipData-te dui URI +
         *  explicit grantUriPermission, prompt clipboard-eo copy,
         *  audio Downloads-eo save (app-er + diye attach fallback). */
        private File sendFile; private String sendPkg, sendPrompt, sendMime;

        /** Chunked send: boro audio base64 ekbare bridge-e dile call
         *  atke jay (app khule na, shudhu clipboard copy hoy) — tai
         *  tukro tukro kore file-e likhe sheshe launch. */
        @JavascriptInterface public synchronized boolean sendStart(
                String pkg, String prompt, String filename, String mime) {
            try {
                File dir = new File(getCacheDir(), "shared"); dir.mkdirs();
                String safe = new File(filename == null ? "atlas-reel-audio.wav" : filename).getName();
                sendFile = new File(dir, safe);
                new FileOutputStream(sendFile).close();
                sendPkg = pkg; sendPrompt = prompt; sendMime = mime;
                toast("Audio pathano hocche...");
                return true;
            } catch (Exception e) { toast("Send shuru hoy ni"); return false; }
        }

        @JavascriptInterface public synchronized boolean sendChunk(String b64) {
            if (sendFile == null) return false;
            try (FileOutputStream out = new FileOutputStream(sendFile, true)) {
                out.write(Base64.decode(b64, Base64.DEFAULT)); return true;
            } catch (Exception e) { return false; }
        }

        @JavascriptInterface public synchronized boolean sendEnd() {
            if (sendFile == null) { toast("Send hoy ni — abar try korun"); return false; }
            File f = sendFile; sendFile = null;
            return launchSend(sendPkg, sendPrompt, f, sendMime);
        }

        @JavascriptInterface
        public boolean sendToApp(String pkg, String prompt, String audioBase64,
                                 String filename, String mime) {
            try {
                File dir = new File(getCacheDir(), "shared");
                //noinspection ResultOfMethodCallIgnored
                dir.mkdirs();
                String safe = new File(filename == null ? "atlas-reel-audio.wav" : filename).getName();
                File f = new File(dir, safe);
                byte[] audio = Base64.decode(audioBase64, Base64.DEFAULT);
                if (audio.length < 1000) { toast("Audio ready hoy ni — abar Send chapben"); return false; }
                try (FileOutputStream out = new FileOutputStream(f)) { out.write(audio); }
                return launchSend(pkg, prompt, f, mime);
            } catch (Exception e) {
                toast("Send hoy ni — abar try korun");
                return false;
            }
        }

        private boolean launchSend(String pkg, String prompt, File f, String mime) {
            try {
                if (f == null || f.length() < 1000) { toast("Audio ready hoy ni — abar Send chapben"); return false; }
                File pf = new File(f.getParentFile(), "prompt.txt");
                try (FileOutputStream out = new FileOutputStream(pf)) {
                    out.write((prompt == null ? "" : prompt).getBytes("UTF-8"));
                }
                Uri uri = Uri.parse("content://com.atlas.videoeditor.share/" + f.getName());
                Uri puri = Uri.parse("content://com.atlas.videoeditor.share/prompt.txt");
                runOnUiThread(() -> {
                    ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                    if (cm != null) cm.setPrimaryClip(ClipData.newPlainText("ATLAS prompt", prompt));
                });
                saveToDownloads(f, mime == null || mime.isEmpty() ? "audio/wav" : mime);
                // Primary: ACTION_SEND_MULTIPLE audio + prompt.txt dui
                // file eksathe — website share sheet-e hubuhu ei payload
                // Gemini-te geche (user proof 2026-12-31 18:59).
                // Single-audio route-e prompt hariye jeto, tai multiple
                // primary, single shudhu fallback.
                java.util.ArrayList<Uri> streams = new java.util.ArrayList<>();
                streams.add(uri); streams.add(puri);
                Intent i = new Intent(Intent.ACTION_SEND_MULTIPLE);
                i.setType("*/*");
                i.putParcelableArrayListExtra(Intent.EXTRA_STREAM, streams);
                i.putExtra(Intent.EXTRA_TEXT, prompt);
                i.putExtra(Intent.EXTRA_SUBJECT, prompt);
                i.putExtra(Intent.EXTRA_TITLE, "ATLAS reel audio + prompt");
                i.putExtra(Intent.EXTRA_HTML_TEXT, prompt);
                // ClipData-te text + dui file: grant + kichu app
                // EXTRA_TEXT na porleo ClipData pore.
                ClipData clip = ClipData.newPlainText("ATLAS prompt", prompt);
                clip.addItem(new ClipData.Item(uri));
                clip.addItem(new ClipData.Item(puri));
                i.setClipData(clip);
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                if (pkg != null && !pkg.isEmpty()) {
                    i.setPackage(pkg);
                    try {
                        grantUriPermission(pkg, uri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        grantUriPermission(pkg, puri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    } catch (Exception ignored) { }
                }
                String mb = String.format(java.util.Locale.US, "%.1f", f.length() / 1048576.0);
                runOnUiThread(() -> {
                    toast("Audio + prompt.txt attached. Tarpor Send chapben");
                    try { startActivity(i); }
                    catch (ActivityNotFoundException e) {
                        try {
                            // Fallback: single audio + prompt text.
                            Intent single = new Intent(Intent.ACTION_SEND);
                            single.setType("audio/*");
                            single.putExtra(Intent.EXTRA_STREAM, uri);
                            single.putExtra(Intent.EXTRA_TEXT, prompt);
                            single.putExtra(Intent.EXTRA_SUBJECT, prompt);
                            ClipData c2 = ClipData.newPlainText("ATLAS prompt", prompt);
                            c2.addItem(new ClipData.Item(uri));
                            single.setClipData(c2);
                            single.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                            if (pkg != null && !pkg.isEmpty()) single.setPackage(pkg);
                            startActivity(single);
                        } catch (ActivityNotFoundException e2) {
                            try {
                                Intent any = new Intent(i); any.setPackage(null);
                                startActivity(Intent.createChooser(any, "Kon app-e pathaben?"));
                            } catch (ActivityNotFoundException e3) {
                                toast("App ta phone-e nai — install kore abar try korun");
                            }
                        }
                    } catch (Exception e) {
                        toast("App khula jay ni: " + e.getClass().getSimpleName());
                    }
                });
                return true;
            } catch (Exception e) {
                toast("Send hoy ni: " + e.getClass().getSimpleName());
                return false;
            }
        }

        @JavascriptInterface public synchronized void saveStart(String name, String mime) {
            try {
                File dir = new File(getCacheDir(), "shared");
                //noinspection ResultOfMethodCallIgnored
                dir.mkdirs();
                currentSave = new File(dir, new File(name).getName());
                currentMime = mime;
                //noinspection ResultOfMethodCallIgnored
                new FileOutputStream(currentSave).close();
            } catch (Exception ignored) { currentSave = null; }
        }

        @JavascriptInterface public synchronized void saveChunk(String b64) {
            if (currentSave == null) return;
            try (FileOutputStream out = new FileOutputStream(currentSave, true)) {
                out.write(Base64.decode(b64, Base64.DEFAULT));
            } catch (Exception ignored) { }
        }

        @JavascriptInterface public synchronized void saveEnd() {
            if (currentSave == null) return;
            File f = currentSave;
            String mime = currentMime == null || currentMime.isEmpty()
                    ? "application/octet-stream" : currentMime;
            currentSave = null;
            Uri saved = saveToDownloads(f, mime);
            runOnUiThread(() -> {
                if (saved == null) { toast("Download save hoy ni"); return; }
                toast("Downloads-e save hoyeche: " + f.getName());
                // Share option
                new AlertDialog.Builder(MainActivity.this)
                        .setTitle(f.getName())
                        .setMessage("Downloads-e save hoyeche.")
                        .setPositiveButton("Share", (d, w) -> {
                            Intent share = new Intent(Intent.ACTION_SEND);
                            share.setType(mime);
                            share.putExtra(Intent.EXTRA_STREAM, saved);
                            share.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                            try {
                                startActivity(Intent.createChooser(share, "Share korun"));
                            } catch (ActivityNotFoundException ignored) { }
                        })
                        .setNegativeButton("OK", null)
                        .show();
            });
        }

        @JavascriptInterface public void saveFail(String err) {
            currentSave = null;
            toast("Download hoy ni");
        }

        private Uri saveToDownloads(File f, String mime) {
            try {
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues v = new ContentValues();
                    v.put(Files.FileColumns.DISPLAY_NAME, f.getName());
                    v.put(Files.FileColumns.MIME_TYPE, mime);
                    v.put(Files.FileColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                    Uri uri = getContentResolver().insert(
                            MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                    if (uri == null) return null;
                    try (OutputStream out = getContentResolver().openOutputStream(uri);
                         java.io.FileInputStream in = new java.io.FileInputStream(f)) {
                        byte[] buf = new byte[65536];
                        int n;
                        while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                    }
                    return uri;
                }
                File dest = new File(
                        Environment.getExternalStoragePublicDirectory(
                                Environment.DIRECTORY_DOWNLOADS), f.getName());
                try (OutputStream out = new FileOutputStream(dest);
                     java.io.FileInputStream in = new java.io.FileInputStream(f)) {
                    byte[] buf = new byte[65536];
                    int n;
                    while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                }
                return Uri.parse("content://com.atlas.videoeditor.share/" + f.getName());
            } catch (Exception e) {
                return null;
            }
        }
    }
}
