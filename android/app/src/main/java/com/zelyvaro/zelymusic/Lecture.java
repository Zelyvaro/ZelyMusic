package com.zelyvaro.zelymusic;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.drawable.Icon;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.util.Base64;

import org.json.JSONObject;

/**
 * Garde la musique en vie écran éteint : service au premier plan, commandes sur l'écran verrouillé, le casque et la montre.
 * Le son vient toujours de la page ; ici, on affiche ce qu'elle joue et on lui renvoie les boutons.
 */
public class Lecture extends Service {
    private static final String CANAL = "lecture";
    private static final long OUBLI = 10 * 60_000; // en pause depuis dix minutes : la notification s'en va
    private static Lecture ici;
    private static JSONObject etat;
    private static Bitmap pochette;

    private MediaSession session;
    private PowerManager.WakeLock eveil;
    private final Handler fil = new Handler(Looper.getMainLooper());
    private final Runnable partir = this::stopSelf;
    private final BroadcastReceiver casque = new BroadcastReceiver() {
        @Override
        public void onReceive(Context c, Intent i) { Accueil.commander("pause"); }
    };

    static void raconter(Context c, JSONObject o) {
        etat = o;
        if (ici != null) { ici.peindre(); return; }
        if (!o.optBoolean("joue")) return;
        try { c.startForegroundService(new Intent(c, Lecture.class)); } catch (IllegalStateException e) { /* appli en arrière-plan : au prochain titre */ }
    }

    static void montrer(String base64) {
        byte[] b = Base64.decode(base64, Base64.DEFAULT);
        pochette = BitmapFactory.decodeByteArray(b, 0, b.length);
        if (ici != null) ici.peindre();
    }

    static void arreter() {
        if (ici != null) ici.stopSelf();
    }

    @Override
    public void onCreate() {
        ici = this;
        NotificationChannel n = new NotificationChannel(CANAL, "Lecture en cours", NotificationManager.IMPORTANCE_LOW);
        n.setShowBadge(false);
        n.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        getSystemService(NotificationManager.class).createNotificationChannel(n);
        eveil = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "ZelyMusic:lecture");
        eveil.setReferenceCounted(false);
        session = new MediaSession(this, "ZelyMusic");
        session.setCallback(new MediaSession.Callback() {
            @Override public void onPlay() { Accueil.commander("lire"); }
            @Override public void onPause() { Accueil.commander("pause"); }
            @Override public void onStop() { Accueil.commander("pause"); }
            @Override public void onSkipToNext() { Accueil.commander("suivant"); }
            @Override public void onSkipToPrevious() { Accueil.commander("precedent"); }
            @Override public void onSeekTo(long ms) { if (Accueil.ici != null) Accueil.ici.dire("{\"quoi\":\"aller\",\"a\":" + ms / 1000.0 + "}"); }
        });
        session.setSessionActivity(ouvrir());
        session.setActive(true);
        registerReceiver(casque, new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY));
    }

    private PendingIntent ouvrir() {
        return PendingIntent.getActivity(this, 0, new Intent(this, Accueil.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE);
    }

    private Notification.Action bouton(int image, String nom, String quoi) {
        PendingIntent p = PendingIntent.getService(this, quoi.hashCode(), new Intent(this, Lecture.class).setAction(quoi), PendingIntent.FLAG_IMMUTABLE);
        return new Notification.Action.Builder(Icon.createWithResource(this, image), nom, p).build();
    }

    @Override
    public int onStartCommand(Intent i, int drapeaux, int id) {
        if (i != null && "balayee".equals(i.getAction())) { Accueil.commander("pause"); stopSelf(); return START_NOT_STICKY; }
        if (i != null && i.getAction() != null) Accueil.commander(i.getAction());
        peindre();
        return START_NOT_STICKY;
    }

    private void peindre() {
        if (etat == null) return;
        boolean joue = etat.optBoolean("joue");
        long position = Math.round(etat.optDouble("position", 0) * 1000), duree = Math.round(etat.optDouble("duree", 0) * 1000);
        String titre = etat.optString("titre"), par = etat.optString("par");
        MediaMetadata.Builder m = new MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE, titre)
                .putString(MediaMetadata.METADATA_KEY_ARTIST, par)
                .putString(MediaMetadata.METADATA_KEY_ALBUM, etat.optString("contexte"))
                .putLong(MediaMetadata.METADATA_KEY_DURATION, duree);
        if (pochette != null) m.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, pochette);
        session.setMetadata(m.build());
        session.setPlaybackState(new PlaybackState.Builder()
                .setActions(PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE | PlaybackState.ACTION_STOP
                        | PlaybackState.ACTION_SKIP_TO_NEXT | PlaybackState.ACTION_SKIP_TO_PREVIOUS | PlaybackState.ACTION_SEEK_TO)
                .setState(joue ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED, position, joue ? 1 : 0, SystemClock.elapsedRealtime())
                .build());
        Notification n = new Notification.Builder(this, CANAL)
                .setSmallIcon(R.drawable.petit)
                .setLargeIcon(pochette)
                .setContentTitle(titre)
                .setContentText(par)
                .setContentIntent(ouvrir())
                .setDeleteIntent(PendingIntent.getService(this, 1, new Intent(this, Lecture.class).setAction("balayee"), PendingIntent.FLAG_IMMUTABLE))
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setCategory(Notification.CATEGORY_TRANSPORT)
                .setShowWhen(false)
                .addAction(bouton(R.drawable.precedent, "Précédent", "precedent"))
                .addAction(joue ? bouton(R.drawable.pause, "Pause", "pause") : bouton(R.drawable.lire, "Lire", "lire"))
                .addAction(bouton(R.drawable.suivant, "Suivant", "suivant"))
                .setStyle(new Notification.MediaStyle().setMediaSession(session.getSessionToken()).setShowActionsInCompactView(0, 1, 2))
                .build();
        if (Build.VERSION.SDK_INT >= 29) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        else startForeground(1, n);
        fil.removeCallbacks(partir);
        if (joue) eveil.acquire(3 * 3_600_000L);
        else { fil.postDelayed(partir, OUBLI); if (eveil.isHeld()) eveil.release(); }
    }

    /** Appli balayée des récentes : la musique s'arrête avec elle. */
    @Override
    public void onTaskRemoved(Intent i) {
        if (Accueil.ici != null) Accueil.ici.finishAndRemoveTask();
        stopSelf();
    }

    @Override
    public void onDestroy() {
        ici = null;
        fil.removeCallbacks(partir);
        unregisterReceiver(casque);
        if (eveil.isHeld()) eveil.release();
        session.release();
        stopForeground(STOP_FOREGROUND_REMOVE);
    }

    @Override
    public IBinder onBind(Intent i) { return null; }
}
