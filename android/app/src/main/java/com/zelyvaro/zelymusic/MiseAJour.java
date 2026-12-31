package com.zelyvaro.zelymusic;

import android.app.PendingIntent;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInstaller;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Nouvelle version sur GitHub : téléchargée avec une carte dans la page, posée au clic sur « Installer ». Le site, lui, est toujours à jour. */
final class MiseAJour {
    private static final String FICHIER = "ZelyMusic.apk";
    private static final long CADENCE = 3 * 3_600_000L;

    private final Accueil ecran;
    private final File apk;
    private final SharedPreferences notes;
    private final ExecutorService fil = Executors.newSingleThreadExecutor();
    private final Handler principal = new Handler(Looper.getMainLooper());
    private final Runnable tour = this::chercher;
    private String api = "https://api.github.com/repos/Zelyvaro/ZelyMusic/releases/latest";
    private String etat, version;
    private boolean lancee, attendDroit;

    MiseAJour(Accueil a) {
        ecran = a;
        apk = new File(a.getCacheDir(), FICHIER);
        notes = a.getSharedPreferences("maj", 0);
        if (BuildConfig.DEBUG && a.getIntent().hasExtra("api")) api = a.getIntent().getStringExtra("api");
    }

    void pageOuverte() {
        String avant = notes.getString("version", null);
        notes.edit().putString("version", BuildConfig.VERSION_NAME).apply();
        if (avant != null && !avant.equals(BuildConfig.VERSION_NAME))
            principal.postDelayed(() -> ecran.dire("{\"quoi\":\"faite\",\"de\":\"" + avant + "\",\"vers\":\"" + BuildConfig.VERSION_NAME + "\"}"), 1500);
        if (etat != null) ecran.dire(etat);
        if (lancee) return;
        lancee = true;
        principal.postDelayed(tour, 6000);
    }

    private void dire(String quoi, double part) {
        etat = "{\"quoi\":\"maj\",\"etat\":\"" + quoi + "\",\"version\":\"" + version + "\",\"part\":" + part + "}";
        ecran.dire(etat);
    }

    private void chercher() {
        fil.execute(() -> {
            try { if (telecharger()) return; } catch (Exception e) { if (etat != null) dire("rien", 0); etat = null; }
            principal.postDelayed(tour, CADENCE);
        });
    }

    private static HttpURLConnection joindre(String u) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(u).openConnection();
        c.setRequestProperty("User-Agent", "ZelyMusic/" + BuildConfig.VERSION_NAME);
        c.setConnectTimeout(15_000);
        c.setReadTimeout(30_000);
        if (c.getResponseCode() != 200) throw new IOException("HTTP " + c.getResponseCode());
        return c;
    }

    private static int rang(String v) {
        String[] m = v.split("\\.");
        return Integer.parseInt(m[0]) * 10_000 + Integer.parseInt(m[1]) * 100 + Integer.parseInt(m[2]);
    }

    private boolean telecharger() throws Exception {
        ByteArrayOutputStream texte = new ByteArrayOutputStream();
        try (InputStream s = joindre(api).getInputStream()) { copier(s, texte, null, 1); }
        JSONObject r = new JSONObject(texte.toString("UTF-8"));
        if (r.optBoolean("draft") || r.optBoolean("prerelease")) return false;
        version = r.getString("tag_name").replaceFirst("^v", "");
        if (rang(version) <= rang(BuildConfig.VERSION_NAME)) { apk.delete(); return false; }
        JSONArray l = r.getJSONArray("assets");
        for (int i = 0; i < l.length(); i++) {
            JSONObject a = l.getJSONObject(i);
            String empreinte = a.optString("digest");
            if (!FICHIER.equals(a.getString("name")) || !empreinte.startsWith("sha256:")) continue;
            empreinte = empreinte.substring(7);
            if (!apk.exists() || !empreinte.equalsIgnoreCase(empreinte(apk))) {
                dire("cours", 0);
                try (InputStream s = joindre(a.getString("browser_download_url")).getInputStream(); OutputStream f = new FileOutputStream(apk)) { copier(s, f, p -> dire("cours", p), a.getLong("size")); }
                if (!empreinte.equalsIgnoreCase(empreinte(apk))) { apk.delete(); throw new IOException("empreinte différente"); }
            }
            dire("prete", 1);
            return true;
        }
        return false;
    }

    private interface Suivi { void part(double p); }

    private static void copier(InputStream s, OutputStream c, Suivi suivi, long total) throws IOException {
        byte[] t = new byte[1 << 15];
        long fait = 0, dernier = 0;
        for (int n; (n = s.read(t)) > 0; ) {
            c.write(t, 0, n);
            fait += n;
            if (suivi != null && System.currentTimeMillis() - dernier > 120) { dernier = System.currentTimeMillis(); suivi.part(Math.min(1, (double) fait / total)); }
        }
    }

    private static String empreinte(File f) throws Exception {
        MessageDigest h = MessageDigest.getInstance("SHA-256");
        byte[] t = new byte[1 << 15];
        try (InputStream s = new FileInputStream(f)) { for (int n; (n = s.read(t)) > 0; ) h.update(t, 0, n); }
        StringBuilder x = new StringBuilder();
        for (byte b : h.digest()) x.append(String.format("%02x", b));
        return x.toString();
    }

    void installer() {
        if (!apk.exists()) return;
        // Android demande une fois l'autorisation d'installer depuis ZelyMusic
        if (!ecran.getPackageManager().canRequestPackageInstalls()) {
            attendDroit = true;
            ecran.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + ecran.getPackageName())));
            return;
        }
        fil.execute(() -> {
            try {
                PackageInstaller p = ecran.getPackageManager().getPackageInstaller();
                PackageInstaller.SessionParams o = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
                o.setAppPackageName(ecran.getPackageName());
                int id = p.createSession(o);
                try (PackageInstaller.Session s = p.openSession(id)) {
                    try (InputStream f = new FileInputStream(apk); OutputStream c = s.openWrite("zelymusic", 0, apk.length())) { copier(f, c, null, 1); s.fsync(c); }
                    s.commit(PendingIntent.getBroadcast(ecran, id, new Intent(ecran, Pose.class), PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0)).getIntentSender());
                }
            } catch (Exception e) { dire("echec", 0); }
        });
    }

    void reprendre() {
        if (!attendDroit) return;
        attendDroit = false;
        if (ecran.getPackageManager().canRequestPackageInstalls()) installer();
    }

    void fermer() {
        principal.removeCallbacksAndMessages(null);
        fil.shutdownNow();
    }
}
