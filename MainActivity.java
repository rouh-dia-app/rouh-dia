package com.almushaf.app;

import android.app.Activity;
import android.graphics.Color;
import android.media.MediaPlayer;
import android.media.audiofx.Equalizer;
import android.os.Build;
import android.view.View;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebChromeClient;
import android.webkit.GeolocationPermissions;
import android.content.Intent;
import android.content.pm.PackageManager;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ConcurrentHashMap;

public class MainActivity extends Activity {
    private WebView web;
    private final Handler main = new Handler(Looper.getMainLooper());
    private MediaPlayer player;
    private String playerKey = null;
    private float wantSpeed = 1f;
    private volatile boolean ready = false;
    private android.speech.tts.TextToSpeech tts;
    private boolean ttsOk = false;
    private String pendingSpeak = null;

    private void ttsDoSpeak() {
        try {
            if (tts != null && ttsOk && pendingSpeak != null) {
                tts.speak(pendingSpeak, android.speech.tts.TextToSpeech.QUEUE_FLUSH, null, "u1");
            }
        } catch (Exception e) { js("window.App && App.ttsFail && App.ttsFail()"); }
    }

    private void applySpeed() {
        if (player == null || !ready) return;
        try {
            if (!player.isPlaying()) return;
            android.media.PlaybackParams pp = player.getPlaybackParams();
            if (pp == null) pp = new android.media.PlaybackParams();
            if (pp.getSpeed() == wantSpeed) return;
            pp.setSpeed(wantSpeed);
            player.setPlaybackParams(pp);
        } catch (Exception ignored) {}
    }
    private Equalizer equalizer;
    private String eqCfgJson = null;
    private final ConcurrentHashMap<String, Thread> dlThreads = new ConcurrentHashMap<>();

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // edge-to-edge: let the reader draw behind the gesture/nav bar;
        // the page keeps its footer above it via env(safe-area-inset-bottom)
        getWindow().setNavigationBarColor(Color.TRANSPARENT);
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        if (Build.VERSION.SDK_INT >= 29) {
            getWindow().setNavigationBarContrastEnforced(false);
        }
        web = new WebView(this);
        WebSettings ws = web.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setAllowFileAccess(true);
        ws.setMediaPlaybackRequiresUserGesture(false);
        ws.setCacheMode(WebSettings.LOAD_DEFAULT);
        web.setWebViewClient(new WebViewClient());
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
                callback.invoke(origin, true, false);
            }
        });
        if (Build.VERSION.SDK_INT >= 23
            && checkSelfPermission(android.Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{
                android.Manifest.permission.ACCESS_FINE_LOCATION,
                android.Manifest.permission.ACCESS_COARSE_LOCATION}, 7);
        }
        web.addJavascriptInterface(new Bridge(), "Native");
        setContentView(web);
        web.loadUrl("file:///android_asset/www/index.html");
    }

    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        try { if (tts != null) { tts.stop(); tts.shutdown(); } } catch (Exception ignored) {}
        stopPlayer();
        super.onDestroy();
    }

    private File audioFile(String id) {
        File dir = new File(getFilesDir(), "audio");
        if (!dir.exists()) dir.mkdirs();
        return new File(dir, id + ".mp3");
    }

    private Runnable watchdog = null;

    private void cancelWatchdog() {
        if (watchdog != null) { main.removeCallbacks(watchdog); watchdog = null; }
    }

    private static final String UA = "Mozilla/5.0 (Linux; Android 9; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/110.0 Mobile Safari/537.36";

    // Streams over Java HttpURLConnection with Range requests; used as a fallback on devices where
    // MediaPlayer's own network stack hangs on https (seen on an old OPPO).
    private static boolean audioHost(String host) {
        if (host == null) return false;
        host = host.toLowerCase();
        return host.endsWith("mp3quran.net") || host.endsWith("way2quran.com") || host.endsWith("everyayah.com") || host.endsWith("archive.org");
    }

    private void tuneSsl(HttpURLConnection h) {
        try {
            if (h instanceof javax.net.ssl.HttpsURLConnection) {
                javax.net.ssl.SSLSocketFactory f = sslFactory();
                if (f != null) ((javax.net.ssl.HttpsURLConnection) h).setSSLSocketFactory(f);
            }
        } catch (Exception ignored) {}
    }

    private volatile String lastNetErr = "";
    private javax.net.ssl.SSLSocketFactory sslFactory = null;

    private synchronized javax.net.ssl.SSLSocketFactory sslFactory() {
        if (sslFactory != null) return sslFactory;
        try {
            javax.net.ssl.TrustManagerFactory tf0 = javax.net.ssl.TrustManagerFactory.getInstance(javax.net.ssl.TrustManagerFactory.getDefaultAlgorithm());
            tf0.init((java.security.KeyStore) null);
            final javax.net.ssl.X509TrustManager sys = (javax.net.ssl.X509TrustManager) tf0.getTrustManagers()[0];
            java.security.KeyStore ks = java.security.KeyStore.getInstance(java.security.KeyStore.getDefaultType());
            ks.load(null, null);
            java.security.cert.CertificateFactory cf = java.security.cert.CertificateFactory.getInstance("X.509");
            InputStream is = getResources().openRawResource(R.raw.extraroots);
            int i = 0;
            for (java.security.cert.Certificate c : cf.generateCertificates(is)) ks.setCertificateEntry("x" + (i++), c);
            is.close();
            javax.net.ssl.TrustManagerFactory tf1 = javax.net.ssl.TrustManagerFactory.getInstance(javax.net.ssl.TrustManagerFactory.getDefaultAlgorithm());
            tf1.init(ks);
            final javax.net.ssl.X509TrustManager ext = (javax.net.ssl.X509TrustManager) tf1.getTrustManagers()[0];
            javax.net.ssl.X509TrustManager both = new javax.net.ssl.X509TrustManager() {
                @Override public void checkClientTrusted(java.security.cert.X509Certificate[] c, String a) throws java.security.cert.CertificateException { sys.checkClientTrusted(c, a); }
                @Override public void checkServerTrusted(java.security.cert.X509Certificate[] c, String a) throws java.security.cert.CertificateException {
                    try { sys.checkServerTrusted(c, a); } catch (java.security.cert.CertificateException e) { ext.checkServerTrusted(c, a); }
                }
                @Override public java.security.cert.X509Certificate[] getAcceptedIssuers() { return sys.getAcceptedIssuers(); }
            };
            javax.net.ssl.SSLContext sc = javax.net.ssl.SSLContext.getInstance("TLS");
            sc.init(null, new javax.net.ssl.TrustManager[]{both}, null);
            sslFactory = sc.getSocketFactory();
        } catch (Exception e) { lastNetErr = "ssl-init " + e; }
        return sslFactory;
    }

    class HttpSource extends android.media.MediaDataSource {
        private final String url;
        private long size = Long.MIN_VALUE;
        private HttpURLConnection conn;
        private InputStream in;
        private long pos = -1;
        HttpSource(String u) { url = u; }

        private HttpURLConnection open(long from) throws java.io.IOException {
            HttpURLConnection h = (HttpURLConnection) new URL(url).openConnection();
            tuneSsl(h);
            h.setConnectTimeout(12000);
            h.setReadTimeout(20000);
            h.setInstanceFollowRedirects(true);
            h.setRequestProperty("User-Agent", UA);
            h.setRequestProperty("Accept", "*/*");
            h.setRequestProperty("Range", "bytes=" + from + "-");
            return h;
        }

        private void closeConn() {
            try { if (in != null) in.close(); } catch (Exception ignored) {}
            try { if (conn != null) conn.disconnect(); } catch (Exception ignored) {}
            in = null; conn = null; pos = -1;
        }

        private void connect(long from) throws java.io.IOException {
            try { connect2(from); } catch (java.io.IOException e) { lastNetErr = e.getClass().getSimpleName() + ":" + String.valueOf(e.getMessage()); throw e; }
        }

        private void connect2(long from) throws java.io.IOException {
            closeConn();
            HttpURLConnection h = open(from);
            int code = h.getResponseCode();
            if (code != 200 && code != 206) { h.disconnect(); throw new java.io.IOException("http " + code); }
            InputStream is = h.getInputStream();
            if (code == 200 && from > 0) {
                long left = from;
                while (left > 0) { long k = is.skip(left); if (k <= 0) break; left -= k; }
            }
            if (size == Long.MIN_VALUE) {
                size = -1;
                String cr = h.getHeaderField("Content-Range");
                if (code == 206 && cr != null && cr.contains("/")) {
                    try { size = Long.parseLong(cr.substring(cr.lastIndexOf('/') + 1).trim()); } catch (Exception ignored) {}
                } else if (code == 200) {
                    size = h.getContentLength();
                }
            }
            conn = h; in = is; pos = from;
        }

        @Override public synchronized long getSize() throws java.io.IOException {
            if (size == Long.MIN_VALUE) connect(0);
            return size;
        }

        @Override public synchronized int readAt(long position, byte[] buffer, int offset, int sz) throws java.io.IOException {
            if (size == Long.MIN_VALUE) connect(0);
            if (size > 0 && position >= size) return -1;
            if (in == null || pos != position) connect(position);
            int n = in.read(buffer, offset, sz);
            if (n < 0) return -1;
            pos += n;
            return n;
        }

        @Override public void close() { closeConn(); }
    }

    private void startUrl(final String key, final String url, final int mode) {
        cancelWatchdog();
        if (equalizer != null) { try { equalizer.release(); } catch (Exception ignored) {} equalizer = null; }
        if (player != null) {
            try { player.stop(); } catch (Exception ignored) {}
            player.release();
            player = null;
        }
        ready = false;
        playerKey = key;
        final MediaPlayer mp = new MediaPlayer();
        player = mp;
        try {
            if (mode == 0) mp.setDataSource(url); else mp.setDataSource(new HttpSource(url));
            mp.setOnPreparedListener(m -> {
                if (m != player) return;
                cancelWatchdog();
                m.start(); ready = true; applySpeed();
            });
            mp.setOnCompletionListener(m -> {
                if (m != player) return;
                js("window.App && App.onAudioEnd(" + JSONObject.quote(key) + ")");
            });
            mp.setOnErrorListener((m, what, extra) -> {
                if (m != player) return true;
                cancelWatchdog();
                if (mode == 0) { startUrl(key, url, 1); return true; }
                js("window.App && App.onAudioError(" + JSONObject.quote(key) + "," + JSONObject.quote("play2") + "," + JSONObject.quote(what + "/" + extra + " " + lastNetErr) + ")");
                stopPlayer();
                return true;
            });
            attachEqualizer();
            mp.prepareAsync();
            watchdog = () -> {
                if (mp != player || ready) return;
                if (mode == 0) { startUrl(key, url, 1); return; }
                js("window.App && App.onAudioError(" + JSONObject.quote(key) + "," + JSONObject.quote("timeout") + "," + JSONObject.quote("no response " + lastNetErr) + ")");
                stopPlayer();
            };
            main.postDelayed(watchdog, mode == 0 ? 8000 : 25000);
        } catch (Exception e) {
            if (mode == 0) { startUrl(key, url, 1); return; }
            js("window.App && App.onAudioError(" + JSONObject.quote(key) + "," + JSONObject.quote("setup") + "," + JSONObject.quote(String.valueOf(e)) + ")");
        }
    }

    private void stopPlayer() {
        cancelWatchdog();
        if (equalizer != null) {
            try { equalizer.release(); } catch (Exception ignored) {}
            equalizer = null;
        }
        if (player != null) {
            try { player.stop(); } catch (Exception ignored) {}
            player.release();
            player = null;
        }
        playerKey = null;
        ready = false;
    }

    private void attachEqualizer() {
        try {
            equalizer = new Equalizer(0, player.getAudioSessionId());
        } catch (Exception e) {
            equalizer = null;
            return;
        }
        applyEqCfg();
    }

    private void applyEqCfg() {
        if (equalizer == null || eqCfgJson == null) return;
        try {
            JSONObject c = new JSONObject(eqCfgJson);
            try { equalizer.setEnabled(c.optBoolean("enabled", false)); } catch (Exception ignored) {}
            if (c.has("preset")) {
                int p = c.optInt("preset", -1);
                if (p >= 0 && p < equalizer.getNumberOfPresets()) {
                    try { equalizer.usePreset((short) p); } catch (Exception ignored) {}
                }
            }
            if (c.has("levels")) {
                JSONArray lv = c.getJSONArray("levels");
                short bands = equalizer.getNumberOfBands();
                for (int i = 0; i < bands && i < lv.length(); i++) {
                    try { equalizer.setBandLevel((short) i, (short) lv.getInt(i)); } catch (Exception ignored) {}
                }
            }
        } catch (Exception ignored) {}
    }

    private void js(final String code) {
        main.post(() -> { if (web != null) web.evaluateJavascript(code, null); });
    }

    class Bridge {
        @JavascriptInterface
        public void share(String text) {
            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType("text/plain");
            send.putExtra(Intent.EXTRA_TEXT, text);
            startActivity(Intent.createChooser(send, "مشاركة التطبيق"));
        }

        @JavascriptInterface
        public void openUrl(String url) {
            try {
                Intent i = new Intent(Intent.ACTION_VIEW, android.net.Uri.parse(url));
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(i);
            } catch (Exception ignored) {}
        }

        @JavascriptInterface
        public String listDownloads() {
            JSONArray arr = new JSONArray();
            File dir = new File(getFilesDir(), "audio");
            File[] files = dir.listFiles();
            if (files != null) {
                for (File f : files) {
                    if (!f.getName().endsWith(".mp3")) continue;
                    try {
                        JSONObject o = new JSONObject();
                        o.put("id", f.getName().replace(".mp3", ""));
                        o.put("bytes", f.length());
                        arr.put(o);
                    } catch (Exception ignored) {}
                }
            }
            return arr.toString();
        }

        @JavascriptInterface
        public void download(final String id, final String url) {
            final File out = audioFile(id);
            final File tmp = new File(out.getParentFile(), id + ".part");
            Thread t = new Thread(() -> {
                HttpURLConnection c = null;
                try {
                    c = (HttpURLConnection) new URL(url).openConnection();
                    c.setConnectTimeout(15000);
                    c.setReadTimeout(30000);
                    c.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android) Almushaf/1.0");
                    c.connect();
                    if (c.getResponseCode() != 200) throw new Exception("http " + c.getResponseCode());
                    long total = c.getContentLength();
                    try (InputStream in = c.getInputStream(); FileOutputStream fos = new FileOutputStream(tmp)) {
                        byte[] buf = new byte[64 * 1024];
                        long done = 0;
                        int r;
                        long lastPost = 0;
                        while ((r = in.read(buf)) != -1) {
                            fos.write(buf, 0, r);
                            done += r;
                            long now = System.currentTimeMillis();
                            if (now - lastPost > 400) {
                                lastPost = now;
                                final int pct = total > 0 ? (int) (done * 100 / total) : 0;
                                js("window.App && App.onDlProgress(" + JSONObject.quote(id) + "," + pct + ")");
                            }
                        }
                    }
                    try (java.io.RandomAccessFile raf = new java.io.RandomAccessFile(tmp, "r")) {
                        if (raf.length() < 100000) throw new Exception("audio too small: " + raf.length());
                        byte[] h = new byte[3]; raf.readFully(h);
                        boolean looksMp3 = (h[0] == 'I' && h[1] == 'D' && h[2] == '3') || ((h[0] & 0xFF) == 0xFF && (h[1] & 0xE0) == 0xE0);
                        if (!looksMp3) throw new Exception("downloaded file is not mp3 (blocked page?)");
                    }
                    if (out.exists()) out.delete();
                    tmp.renameTo(out);
                    js("window.App && App.onDlDone(" + JSONObject.quote(id) + ",true)");
                } catch (Exception e) {
                    if (tmp.exists()) tmp.delete();
                    js("window.App && App.onDlDone(" + JSONObject.quote(id) + ",false)");
                } finally {
                    dlThreads.remove(id);
                    if (c != null) c.disconnect();
                }
            });
            dlThreads.put(id, t);
            t.start();
        }

        @JavascriptInterface
        public void deleteAudio(String id) {
            File f = audioFile(id);
            if (f.exists()) f.delete();
            if (id.equals(playerKey)) stopPlayer();
        }

        @JavascriptInterface
        public void play(final String key, final String kind, final String url) {
            main.post(() -> {
                stopPlayer();
                playerKey = key;
                ready = false;
                if ("url".equals(kind)) { startUrl(key, url, 0); return; }
                player = new MediaPlayer();
                try {
                    if ("file".equals(kind)) {
                        java.io.FileInputStream fis = new java.io.FileInputStream(audioFile(key));
                        player.setDataSource(fis.getFD());
                        fis.close();
                    } else if ("res".equals(kind)) {
                        android.content.res.AssetFileDescriptor afd = getResources().openRawResourceFd(R.raw.ruqyah);
                        player.setDataSource(afd.getFileDescriptor(), afd.getStartOffset(), afd.getLength());
                        afd.close();
                    } else {
                        player.setDataSource(url);
                        player.setOnPreparedListener(mp -> { mp.start(); ready = true; applySpeed(); });
                    }
                    player.setOnCompletionListener(mp -> {
                        js("window.App && App.onAudioEnd(" + JSONObject.quote(key) + ")");
                    });
                    player.setOnErrorListener((mp, what, extra) -> {
                        if (mp != player) return true;
                        js("window.App && App.onAudioError(" + JSONObject.quote(key) + "," + JSONObject.quote("play") + "," + JSONObject.quote(what + "/" + extra) + ")");
                        stopPlayer();
                        return true;
                    });
                    attachEqualizer();
                    if ("url".equals(kind)) player.prepareAsync();
                    else { player.prepare(); player.start(); ready = true; applySpeed(); }
                } catch (Exception e) {
                    js("window.App && App.onAudioError(" + JSONObject.quote(key) + "," + JSONObject.quote("setup") + "," + JSONObject.quote(String.valueOf(e)) + ")");
                }
            });
        }

        @JavascriptInterface
        public void speak(final String text) {
            main.post(() -> {
                pendingSpeak = text;
                if (tts == null) {
                    tts = new android.speech.tts.TextToSpeech(MainActivity.this, status -> {
                        if (status != android.speech.tts.TextToSpeech.SUCCESS) { ttsOk = false; js("window.App && App.ttsFail && App.ttsFail()"); return; }
                        int r = tts.setLanguage(new java.util.Locale("ar"));
                        ttsOk = r != android.speech.tts.TextToSpeech.LANG_MISSING_DATA && r != android.speech.tts.TextToSpeech.LANG_NOT_SUPPORTED;
                        if (!ttsOk) { js("window.App && App.ttsFail && App.ttsFail()"); return; }
                        tts.setSpeechRate(0.7f);
                        ttsDoSpeak();
                    });
                    return;
                }
                if (!ttsOk) { js("window.App && App.ttsFail && App.ttsFail()"); return; }
                ttsDoSpeak();
            });
        }

        @JavascriptInterface
        public String version() {
            try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; } catch (Exception e) { return "?"; }
        }

        @JavascriptInterface
        public void pause() {
            if (player != null && ready) { try { if (player.isPlaying()) player.pause(); } catch (Exception ignored) {} }
        }

        @JavascriptInterface
        public void resume() {
            if (player != null && ready) { try { player.start(); } catch (Exception ignored) {} main.post(() -> applySpeed()); }
        }

        @JavascriptInterface
        public void seekTo(int ms) {
            if (player != null && ready) { try { player.seekTo(ms); } catch (Exception ignored) {} }
        }

        @JavascriptInterface
        public void setSpeed(final float spd) {
            main.post(() -> { wantSpeed = spd; applySpeed(); });
        }

        @JavascriptInterface
        public void eqApply(String cfgJson) {
            eqCfgJson = cfgJson;
            main.post(() -> applyEqCfg());
        }

        @JavascriptInterface
        public void eqSetBand(final int band, final int levelMb) {
            main.post(() -> {
                if (equalizer != null) {
                    try { equalizer.setBandLevel((short) band, (short) levelMb); } catch (Exception ignored) {}
                }
            });
        }

        @JavascriptInterface
        public void eqSetEnabled(final boolean on) {
            main.post(() -> {
                if (equalizer != null) {
                    try { equalizer.setEnabled(on); } catch (Exception ignored) {}
                }
            });
        }

        @JavascriptInterface
        public String eqInfo() {
            JSONObject o = new JSONObject();
            try {
                if (equalizer == null) { o.put("supported", false); return o.toString(); }
                o.put("supported", true);
                o.put("enabled", equalizer.getEnabled());
                o.put("bands", equalizer.getNumberOfBands());
                JSONArray range = new JSONArray();
                short[] r = equalizer.getBandLevelRange();
                range.put((int) r[0]); range.put((int) r[1]);
                o.put("range", range);
                JSONArray freqs = new JSONArray();
                JSONArray levels = new JSONArray();
                for (short i = 0; i < equalizer.getNumberOfBands(); i++) {
                    freqs.put(equalizer.getCenterFreq(i) / 1000);
                    levels.put((int) equalizer.getBandLevel(i));
                }
                o.put("freqs", freqs);
                o.put("levels", levels);
                JSONArray presets = new JSONArray();
                for (short i = 0; i < equalizer.getNumberOfPresets(); i++) presets.put(equalizer.getPresetName(i));
                o.put("presets", presets);
                o.put("curPreset", (int) equalizer.getCurrentPreset());
            } catch (Exception e) {
                try { o.put("supported", false); } catch (Exception ignored) {}
            }
            return o.toString();
        }

        @JavascriptInterface
        public String audioState() {
            try {
                JSONObject o = new JSONObject();
                o.put("key", playerKey == null ? JSONObject.NULL : playerKey);
                if (player != null && ready) {
                    o.put("playing", player.isPlaying());
                    o.put("pos", player.getCurrentPosition());
                    o.put("dur", player.getDuration());
                } else if (player != null) {
                    o.put("playing", true);
                    o.put("pos", 0);
                    o.put("dur", 0);
                } else {
                    o.put("playing", false);
                    o.put("pos", 0);
                    o.put("dur", 0);
                }
                return o.toString();
            } catch (Exception e) {
                return "{\"key\":null,\"playing\":false,\"pos\":0,\"dur\":0}";
            }
        }
    }
}
