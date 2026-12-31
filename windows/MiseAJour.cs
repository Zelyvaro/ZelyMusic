using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Security.Cryptography;
using System.Threading.Tasks;
using System.Web.Script.Serialization;

namespace ZelyMusic;

/// <summary>
/// Mise à jour depuis les releases GitHub, toujours visible et jamais pendant un jeu ni au milieu d'un titre :
/// elle se télécharge avec une carte dans la fenêtre, puis se pose au clic sur « Installer » ou à la prochaine ouverture,
/// avec la fenêtre de l'installateur, qui rouvre ZelyMusic. Le site, lui, est toujours à jour : seule la coquille change ici.
/// </summary>
sealed class MiseAJour
{
    const string Fichier = "ZelyMusic-Setup.exe";
    static readonly string Api = Programme.Reglage("API", "https://api.github.com/repos/Zelyvaro/ZelyMusic/releases/latest");
    static readonly string Dossier = Path.Combine(Programme.Dossier, "maj"), Fiche = Path.Combine(Dossier, "maj.txt"), Vue = Path.Combine(Programme.Dossier, "version.txt");

    readonly Fenetre fenetre;
    object etat;
    string de;
    bool lancee;

    public MiseAJour(Fenetre f)
    {
        fenetre = f;
        try { if (File.Exists(Vue)) { var v = File.ReadAllText(Vue).Trim(); if (v != Programme.Version) de = v; } File.WriteAllText(Vue, Programme.Version); } catch { }
    }

    public static void Noter(string ligne)
    {
        try { File.AppendAllText(Path.Combine(Programme.Dossier, "journal.log"), $"{DateTime.Now:yyyy-MM-dd HH:mm:ss} [{Programme.Version}] {ligne}{Environment.NewLine}"); } catch { }
    }

    /// <summary>La page est là : on lui redit où on en est, et la surveillance commence.</summary>
    public void PageOuverte()
    {
        if (de != null) { var avant = de; de = null; _ = Task.Delay(1500).ContinueWith(_ => Dire(new { quoi = "faite", de = avant, vers = Programme.Version })); }
        if (etat != null) Dire(etat);
        if (lancee) return;
        lancee = true;
        Task.Run(Surveiller);
    }

    void Dire(object o) => fenetre.Dispatcher.BeginInvoke(new Action(() => fenetre.Dire(o)));
    void Etat(string e, string version, double part = 1) => Dire(etat = new { quoi = "maj", etat = e, version, part });

    async Task Surveiller()
    {
        await Task.Delay(6000);
        while (true)
        {
            try { if (await Chercher()) return; }
            catch (Exception e) { Noter("mise à jour : " + e.Message); if (etat != null) Dire(new { quoi = "maj", etat = "rien" }); etat = null; }
            await Task.Delay(TimeSpan.FromHours(1));
        }
    }

    async Task<bool> Chercher()
    {
        ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12;
        using var web = new HttpClient { Timeout = TimeSpan.FromMinutes(10) };
        web.DefaultRequestHeaders.UserAgent.ParseAdd("ZelyMusic/" + Programme.Version);
        var r = (Dictionary<string, object>)new JavaScriptSerializer().DeserializeObject(await web.GetStringAsync(Api));
        if (r["draft"] is true || r["prerelease"] is true) return false;
        if (!Version.TryParse(((string)r["tag_name"]).TrimStart('v'), out var v) || v <= Version.Parse(Programme.Version)) return false;
        var a = ((object[])r["assets"]).Cast<Dictionary<string, object>>().FirstOrDefault(x => (string)x["name"] == Fichier);
        var empreinte = a != null && a.TryGetValue("digest", out var g) ? g as string : null;
        if (empreinte == null || !empreinte.StartsWith("sha256:")) return false;
        empreinte = empreinte.Substring(7);
        var version = v.ToString(3);
        if (Prete(out var deja, out _, out var essais) && deja == version) { if (essais < 2) { Etat("prete", version); return true; } return false; }

        Directory.CreateDirectory(Dossier);
        var f = Path.Combine(Dossier, Fichier);
        Etat("cours", version, 0);
        using (var rep = await web.GetAsync((string)a["browser_download_url"], HttpCompletionOption.ResponseHeadersRead))
        {
            rep.EnsureSuccessStatusCode();
            double total = Convert.ToDouble(a["size"]), recu = 0;
            using var source = await rep.Content.ReadAsStreamAsync();
            using var cible = File.Create(f);
            var tampon = new byte[1 << 16];
            var dernier = Environment.TickCount;
            for (int n; (n = await source.ReadAsync(tampon, 0, tampon.Length)) > 0;)
            {
                await cible.WriteAsync(tampon, 0, n);
                recu += n;
                if (Environment.TickCount - dernier > 120) { dernier = Environment.TickCount; Etat("cours", version, Math.Min(1, recu / total)); }
            }
        }
        if (!Empreinte(f).Equals(empreinte, StringComparison.OrdinalIgnoreCase)) { File.Delete(f); throw new InvalidDataException("empreinte différente"); }
        File.WriteAllLines(Fiche, new[] { version, empreinte, "0" });
        Noter(version + " prête");
        Etat("prete", version);
        return true;
    }

    static string Empreinte(string f)
    {
        using var s = File.OpenRead(f);
        using var h = SHA256.Create();
        return BitConverter.ToString(h.ComputeHash(s)).Replace("-", "");
    }

    static bool Prete(out string version, out string empreinte, out int essais)
    {
        version = empreinte = null; essais = 0;
        try
        {
            var l = File.ReadAllLines(Fiche);
            version = l[0]; empreinte = l[1]; essais = int.Parse(l[2]);
            return File.Exists(Path.Combine(Dossier, Fichier));
        }
        catch { return false; }
    }

    /// <summary>Lance l'installateur téléchargé, s'il est intact et plus récent. Deux essais au plus par version.</summary>
    static bool Poser()
    {
        if (!Prete(out var version, out var empreinte, out var essais)) return false;
        var f = Path.Combine(Dossier, Fichier);
        try
        {
            if (Version.Parse(version) <= Version.Parse(Programme.Version)) { try { Directory.Delete(Dossier, true); } catch { /* l'installateur se ferme encore : au prochain départ */ } return false; }
            if (essais >= 2 || !Empreinte(f).Equals(empreinte, StringComparison.OrdinalIgnoreCase)) return false;
            File.WriteAllLines(Fiche, new[] { version, empreinte, (essais + 1).ToString() });
            Noter("installation de " + version);
            var ici = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\');
            Process.Start(new ProcessStartInfo(f, $"--update --dir \"{ici}\" --pid {Process.GetCurrentProcess().Id}") { UseShellExecute = false });
            return true;
        }
        catch (Exception e) { Noter("installation : " + e.Message); return false; }
    }

    public static bool PoserAuDepart() => Directory.Exists(Dossier) && Jeu.Detect() == null && Poser();

    public void Installer()
    {
        if (Jeu.Detect() != null) { Dire(new { quoi = "jeu" }); return; }
        if (Poser()) fenetre.Close(); else Etat("echec", "");
    }
}
