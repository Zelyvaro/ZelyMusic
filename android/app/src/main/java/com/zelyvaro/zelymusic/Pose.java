package com.zelyvaro.zelymusic;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;

/** Réponse d'Android pendant une mise à jour : ouvre sa fenêtre de confirmation. */
public class Pose extends BroadcastReceiver {
    @Override
    @SuppressWarnings("deprecation")
    public void onReceive(Context c, Intent i) {
        if (i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE) != PackageInstaller.STATUS_PENDING_USER_ACTION) return;
        Intent demande = i.getParcelableExtra(Intent.EXTRA_INTENT);
        if (demande != null) c.startActivity(demande.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
    }
}
