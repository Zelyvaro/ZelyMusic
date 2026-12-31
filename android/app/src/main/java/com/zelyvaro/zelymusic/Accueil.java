package com.zelyvaro.zelymusic;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.window.OnBackInvokedDispatcher;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

/** L'écran : le site ZelyMusic plein cadre. Lecture.java garde la musique en vie écran éteint, MiseAJour.java s'occupe des versions. */
public class Accueil extends Activity {
    static final String EN_LIGNE = "https://zelyvaro.github.io/ZelyMusic/";
    @SuppressLint("StaticFieldLeak") static Accueil ici;

    String site = EN_LIGNE;
    private WebView vue;
    private MiseAJour maj;
    private volatile String marges = "{\"haut\":0,\"bas\":0}";
    private volatile boolean chezNous;
    private String connexion; // rendue par le navigateur, gardée jusqu'à ce que la page soit prête
    private boolean pagePrete;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        ici = this;
        // Version d'essai seulement : autre adresse, son coupé
        if (BuildConfig.DEBUG && getIntent().hasExtra("site")) site = getIntent().getStringExtra("site");
        if (Build.VERSION.SDK_INT >= 30) getWindow().setDecorFitsSystemWindows(false);
        else getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        if (Build.VERSION.SDK_INT >= 29) getWindow().setNavigationBarContrastEnforced(false);
        maj = new MiseAJour(this);
        lireConnexion(getIntent());
        monter();
        if (Build.VERSION.SDK_INT >= 33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::reculer);
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void monter() {
        vue = new WebView(this);
        vue.setBackgroundColor(Color.BLACK);
        vue.setOverScrollMode(View.OVER_SCROLL_NEVER);
        vue.setHapticFeedbackEnabled(false);
        // La musique continue écran éteint : le moteur ne doit pas passer après les autres
        vue.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);
        WebSettings s = vue.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setSupportZoom(false);
        s.setTextZoom(100);
        s.setMixedContentMode(BuildConfig.DEBUG ? WebSettings.MIXED_CONTENT_ALWAYS_ALLOW : WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG);
        vue.addJavascriptInterface(new Pont(), "ZelyAndroid");
        vue.setOnApplyWindowInsetsListener((v, i) -> { mesurer(i); return Build.VERSION.SDK_INT >= 30 ? WindowInsets.CONSUMED : i.consumeSystemWindowInsets(); });
        vue.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                String u = r.getUrl().toString();
                if (u.startsWith(site)) return false;
                if (u.startsWith("https://") || u.startsWith("http://")) try { startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl())); } catch (Exception e) { /* aucun navigateur */ }
                return true;
            }

            @Override
            public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (!r.isForMainFrame()) return;
                chezNous = false;
                v.loadDataWithBaseURL("about:blank", lire("sans-reseau.html"), "text/html", "utf-8", null);
            }

            @Override
            public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
                // Moteur fermé par Android faute de mémoire : on repart d'une page neuve, qui reprend au même endroit
                Lecture.arreter();
                v.destroy();
                monter();
                return true;
            }
        });
        setContentView(vue);
        charger();
    }

    private void charger() {
        chezNous = true;
        pagePrete = false;
        vue.loadUrl(site);
    }

    private String lire(String nom) {
        try (InputStream f = getAssets().open(nom)) {
            byte[] t = new byte[f.available()];
            int n = 0;
            for (int k; n < t.length && (k = f.read(t, n, t.length - n)) > 0; ) n += k;
            return new String(t, 0, n, StandardCharsets.UTF_8);
        } catch (IOException e) {
            return "";
        }
    }

    /** Hauteur de la barre d'état et de la barre du bas, pour que le site dessine derrière elles. */
    private void mesurer(WindowInsets i) {
        float d = getResources().getDisplayMetrics().density;
        int haut, bas, clavier = 0;
        if (Build.VERSION.SDK_INT >= 30) {
            Insets b = i.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
            clavier = i.getInsets(WindowInsets.Type.ime()).bottom;
            haut = b.top;
            bas = b.bottom;
            vue.setPadding(0, 0, 0, 0);
            getWindow().getDecorView().findViewById(android.R.id.content).setPadding(b.left, 0, b.right, clavier);
        } else {
            haut = i.getSystemWindowInsetTop();
            bas = i.getSystemWindowInsetBottom();
        }
        String m = "{\"haut\":" + Math.round(haut / d) + ",\"bas\":" + (clavier > 0 ? 0 : Math.round(bas / d)) + "}";
        if (m.equals(marges)) return;
        marges = m;
        dire("{\"quoi\":\"marges\"," + m.substring(1));
    }

    /** Envoie un événement « appli » à la page (voir site/js/appli.js). */
    void dire(String json) {
        runOnUiThread(() -> { if (vue != null && chezNous) vue.evaluateJavascript("dispatchEvent(new CustomEvent('appli',{detail:" + json + "}))", null); });
    }

    /** Google refuse les fenêtres intégrées : la connexion se fait dans le navigateur du téléphone, sur site/connexion.html. */
    private void connecter(String etat) {
        if (!etat.matches("[a-f0-9]{32}")) return;
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(site + "connexion.html?app=android&etat=" + etat)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (Exception e) {
            dire("{\"quoi\":\"connexion-ratee\"}");
        }
    }

    private void lireConnexion(Intent i) {
        Uri u = i == null ? null : i.getData();
        if (u == null || !"zelymusic".equals(u.getScheme()) || !"connexion".equals(u.getHost())) return;
        i.setData(null);
        String etat = u.getQueryParameter("etat"), jeton = u.getQueryParameter("jeton");
        if (etat == null || jeton == null || jeton.length() > 8000) return;
        try {
            connexion = new JSONObject().put("quoi", "connexion").put("etat", etat).put("jeton", jeton).toString();
        } catch (JSONException e) { /* impossible avec des textes */ }
    }

    private void rendreConnexion() {
        if (connexion == null || !pagePrete) return;
        dire(connexion);
        connexion = null;
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        lireConnexion(i);
        rendreConnexion();
    }

    static void commander(String quoi) {
        if (ici != null) ici.dire("{\"quoi\":\"" + quoi + "\"}");
    }

    private void reculer() {
        if (chezNous) commander("retour"); else moveTaskToBack(true);
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        reculer();
    }

    /** Ce que la page peut demander. Seules nos pages sont ouvertes dans cette vue. */
    private final class Pont {
        @JavascriptInterface
        public String version() { return BuildConfig.VERSION_NAME; }

        @JavascriptInterface
        public String marges() { return marges; }

        @JavascriptInterface
        public void recevoir(String texte) {
            runOnUiThread(() -> {
                try {
                    JSONObject o = new JSONObject(texte);
                    switch (o.getString("quoi")) {
                        case "pret": pagePrete = true; maj.pageOuverte(); rendreConnexion(); break;
                        case "connexion": connecter(o.getString("etat")); break;
                        case "installer": maj.installer(); break;
                        case "recharger": charger(); break;
                        case "quitter": moveTaskToBack(true); break;
                        case "lecture": Lecture.raconter(Accueil.this, o); break;
                        case "pochette": Lecture.montrer(o.getString("image")); break;
                        case "partager": startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_SUBJECT, o.optString("titre")).putExtra(Intent.EXTRA_TEXT, o.getString("url")), null)); break;
                    }
                } catch (JSONException e) { /* message inconnu */ }
            });
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        maj.reprendre();
    }

    @Override
    protected void onDestroy() {
        if (ici == this) ici = null;
        Lecture.arreter();
        maj.fermer();
        if (vue != null) { vue.destroy(); vue = null; }
        super.onDestroy();
    }
}
