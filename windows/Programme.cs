using System;
using System.IO;
using System.Reflection;
using System.Threading;
using System.Windows;

namespace ZelyMusic;

/// <summary>Départ : une seule fenêtre à la fois, et la mise à jour déjà téléchargée se pose avant d'ouvrir.</summary>
static class Programme
{
    /// <summary>Essais isolés : ZELYMUSIC_DATA (dossier), ZELYMUSIC_URL (site local), ZELYMUSIC_ARGS (moteur web), ZELYMUSIC_API (fausse release).</summary>
    public static string Reglage(string nom, string sinon) => Environment.GetEnvironmentVariable("ZELYMUSIC_" + nom) is { Length: > 0 } v ? v : sinon;

    public static readonly string Dossier = Reglage("DATA", Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "ZelyMusic"));
    public static readonly string Site = Reglage("URL", "https://zelyvaro.github.io/ZelyMusic/");
    public static readonly bool Discret = Reglage("DISCRET", "") != "";
    public static readonly string Version = Assembly.GetExecutingAssembly().GetName().Version.ToString(3);

    [STAThread]
    static void Main()
    {
        var cle = "ZelyMusic-" + (uint)Dossier.ToLowerInvariant().GetHashCode();
        using var verrou = new Mutex(true, cle, out bool premiere);
        using var appel = new EventWaitHandle(false, EventResetMode.AutoReset, cle + "-appel");
        if (!premiere) { appel.Set(); return; }
        Directory.CreateDirectory(Dossier);
        if (MiseAJour.PoserAuDepart()) return;

        var app = new Application { ShutdownMode = ShutdownMode.OnMainWindowClose };
        var fenetre = new Fenetre();
        var attente = ThreadPool.RegisterWaitForSingleObject(appel, (_, _) => fenetre.Dispatcher.BeginInvoke(new Action(fenetre.Montrer)), null, -1, false);
        app.Run(fenetre);
        attente.Unregister(null);
    }
}
