using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;

namespace ZelyMusic;

/// <summary>Connexion Google : elle se fait dans le navigateur (site/connexion.html), qui rend le jeton à une adresse locale ouverte le temps de la connexion.</summary>
sealed class Connexion
{
    readonly Fenetre fenetre;
    HttpListener ecoute;

    public Connexion(Fenetre f) => fenetre = f;

    public async void Ouvrir(string etat)
    {
        if (etat == null || !Regex.IsMatch(etat, "^[a-f0-9]{32}$")) return;
        Fermer();
        var ici = new HttpListener();
        try
        {
            var port = PortLibre();
            ici.Prefixes.Add($"http://127.0.0.1:{port}/");
            ici.Start();
            ecoute = ici;
            var page = $"{Programme.Site}connexion.html?app=windows&port={port}&etat={etat}";
            if (Programme.Discret) File.WriteAllText(Path.Combine(Programme.Dossier, "connexion.txt"), page); // essais : aucune fenêtre ne s'ouvre
            else Process.Start(new ProcessStartInfo(page) { UseShellExecute = true });
            var fin = Task.Delay(TimeSpan.FromMinutes(10));
            while (true)
            {
                var demande = ici.GetContextAsync();
                if (await Task.WhenAny(demande, fin) == fin) break;
                var c = await demande;
                var jeton = c.Request.QueryString["jeton"];
                var bon = c.Request.Url.AbsolutePath == "/retour" && c.Request.QueryString["etat"] == etat && jeton is { Length: > 0 and < 8000 };
                await Repondre(c.Response, bon);
                if (!bon) continue;
                fenetre.Dire(new { quoi = "connexion", etat, jeton });
                if (!Programme.Discret) fenetre.Montrer();
                await Task.Delay(800); // le navigateur finit de recevoir sa page
                break;
            }
        }
        catch (Exception e) when (ecoute == ici) { MiseAJour.Noter("connexion : " + e.Message); fenetre.Dire(new { quoi = "connexion-ratee" }); }
        catch { /* une nouvelle connexion a pris la place, ou la fenêtre se ferme */ }
        finally { if (ecoute == ici) Fermer(); }
    }

    public void Fermer()
    {
        var e = ecoute;
        ecoute = null;
        try { e?.Close(); } catch { }
    }

    static int PortLibre()
    {
        var t = new TcpListener(IPAddress.Loopback, 0);
        t.Start();
        var port = ((IPEndPoint)t.LocalEndpoint).Port;
        t.Stop();
        return port;
    }

    static async Task Repondre(HttpListenerResponse r, bool bon)
    {
        var page = Encoding.UTF8.GetBytes(bon ? $"<!doctype html><html lang=\"fr\"><meta charset=\"utf-8\"><title>ZelyMusic</title><link rel=\"icon\" href=\"{Programme.Site}icone-192.png\"><body style=\"margin:0;height:100vh;display:grid;place-items:center;background:#000;color:#fff;font:800 32px Figtree,Segoe UI,sans-serif;letter-spacing:-.03em\"><div style=\"text-align:center\"><img src=\"{Programme.Site}icone-192.png\" alt=\"\" width=\"72\" height=\"72\" style=\"border-radius:16px\"><p style=\"margin:24px 0 0\">Connecté à ZelyMusic</p></div><script>history.replaceState(null,'','/');setTimeout(function(){{close()}},1500)</script>" : "");
        r.StatusCode = bon ? 200 : 404;
        r.ContentType = "text/html; charset=utf-8";
        r.Headers["Cache-Control"] = "no-store";
        try { await r.OutputStream.WriteAsync(page, 0, page.Length); r.Close(); } catch { }
    }
}
