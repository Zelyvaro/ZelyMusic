using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Web.Script.Serialization;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Shell;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;

namespace ZelyMusic;

/// <summary>La fenêtre : le site occupe tout, y compris la barre de titre (boutons dessinés par js/appli.js).</summary>
sealed class Fenetre : Window
{
    readonly WebView2 vue = new() { DefaultBackgroundColor = System.Drawing.Color.Black };
    readonly Grid racine = new() { Background = Brushes.Black };
    readonly MiseAJour maj;
    readonly Connexion connexion;
    readonly JavaScriptSerializer json = new();
    readonly string places = Path.Combine(Programme.Dossier, "fenetre.txt");
    readonly ThumbButtonInfo lire;
    readonly ImageSource iconeLire = Icone("M4,2 L14,8 L4,14 Z"), iconePause = Icone("M4,2 H7 V14 H4 Z M9,2 H12 V14 H9 Z");
    bool pleinEcran, avantPlein;

    public Fenetre()
    {
        Title = "ZelyMusic";
        Background = Brushes.Black;
        MinWidth = 900; MinHeight = 600; Width = 1280; Height = 800;
        WindowStartupLocation = WindowStartupLocation.CenterScreen;
        ShowActivated = !Programme.Discret;
        WindowChrome.SetWindowChrome(this, new WindowChrome { CaptionHeight = 0, ResizeBorderThickness = new Thickness(6), GlassFrameThickness = new Thickness(0, 0, 0, 1), UseAeroCaptionButtons = false });
        racine.Children.Add(vue);
        Content = racine;
        Replacer();

        ThumbButtonInfo Bouton(string nom, ImageSource image, string quoi)
        {
            var b = new ThumbButtonInfo { Description = nom, ImageSource = image, IsEnabled = false };
            b.Click += (_, _) => Dire(new { quoi });
            return b;
        }
        lire = Bouton("Lire", iconeLire, "basculer");
        TaskbarItemInfo = new TaskbarItemInfo();
        TaskbarItemInfo.ThumbButtonInfos.Add(Bouton("Précédent", Icone("M3,2 H5 V14 H3 Z M14,2 L6,8 L14,14 Z"), "precedent"));
        TaskbarItemInfo.ThumbButtonInfos.Add(lire);
        TaskbarItemInfo.ThumbButtonInfos.Add(Bouton("Suivant", Icone("M11,2 H13 V14 H11 Z M2,2 L10,8 L2,14 Z"), "suivant"));

        maj = new MiseAJour(this);
        connexion = new Connexion(this);
        StateChanged += (_, _) => Bords();
        SourceInitialized += (_, _) =>
        {
            int un = 1, rond = 2;
            var h = new WindowInteropHelper(this).Handle;
            DwmSetWindowAttribute(h, 20, ref un, 4);   // cadre sombre
            DwmSetWindowAttribute(h, 33, ref rond, 4); // coins arrondis de Windows 11
            Bords();
        };
        Loaded += (_, _) => Ouvrir();
        Closing += (_, _) => { Retenir(); connexion.Fermer(); };
    }

    static ImageSource Icone(string trace)
    {
        var g = new GeometryGroup();
        g.Children.Add(new RectangleGeometry(new Rect(0, 0, 16, 16)));
        var d = new DrawingGroup();
        d.Children.Add(new GeometryDrawing(Brushes.Transparent, null, g));
        d.Children.Add(new GeometryDrawing(Brushes.White, null, Geometry.Parse(trace)));
        var i = new DrawingImage(d);
        i.Freeze();
        return i;
    }

    /* ───────── Le site ───────── */

    async void Ouvrir()
    {
        try
        {
            var options = new CoreWebView2EnvironmentOptions("--autoplay-policy=no-user-gesture-required " + Programme.Reglage("ARGS", "")) { Language = "fr-FR" };
            await vue.EnsureCoreWebView2Async(await CoreWebView2Environment.CreateAsync(null, Path.Combine(Programme.Dossier, "site"), options));
        }
        catch (WebView2RuntimeNotFoundException) { SansMoteur(); return; }
        catch (Exception e) { MiseAJour.Noter("ouverture : " + e.Message); SansMoteur(); return; }

        var c = vue.CoreWebView2;
        var s = c.Settings;
        s.AreDefaultContextMenusEnabled = s.AreDevToolsEnabled = s.AreBrowserAcceleratorKeysEnabled = s.IsStatusBarEnabled = s.IsBuiltInErrorPageEnabled = false;
        s.IsPasswordAutosaveEnabled = s.IsGeneralAutofillEnabled = s.IsSwipeNavigationEnabled = false;
        await c.AddScriptToExecuteOnDocumentCreatedAsync("if(location.href.startsWith(" + json.Serialize(Programme.Site) + "))window.zelyAppli={sorte:'windows',version:'" + Programme.Version + "'}");
        c.WebMessageReceived += Entendre;
        c.NavigationStarting += (_, e) => { if (Dehors(e.Uri)) { e.Cancel = true; Navigateur(e.Uri); } };
        c.NewWindowRequested += (_, e) => { e.Handled = true; Navigateur(e.Uri); };
        c.NavigationCompleted += (_, e) => { if (!e.IsSuccess && e.WebErrorStatus != CoreWebView2WebErrorStatus.OperationCanceled) c.NavigateToString(SansReseau()); };
        c.ContainsFullScreenElementChanged += (_, _) => PleinEcran(c.ContainsFullScreenElement);
        c.ProcessFailed += (_, e) => { MiseAJour.Noter("moteur : " + e.ProcessFailedKind); if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited) c.Navigate(Programme.Site); };
        c.Navigate(Programme.Site);
        vue.Focus();
    }

    static bool Dehors(string u) => !u.StartsWith(Programme.Site, StringComparison.OrdinalIgnoreCase) && (u.StartsWith("http:", StringComparison.OrdinalIgnoreCase) || u.StartsWith("https:", StringComparison.OrdinalIgnoreCase));
    static void Navigateur(string u) { if (Dehors(u)) try { Process.Start(new ProcessStartInfo(u) { UseShellExecute = true }); } catch { } }

    static string SansReseau()
    {
        using var r = new StreamReader(Assembly.GetExecutingAssembly().GetManifestResourceStream("sans-reseau.html"));
        return r.ReadToEnd();
    }

    /// <summary>Windows 10 ancien, sans le moteur WebView2 de Microsoft.</summary>
    void SansMoteur()
    {
        racine.Children.Clear();
        var p = new StackPanel { VerticalAlignment = VerticalAlignment.Center, HorizontalAlignment = HorizontalAlignment.Center };
        p.Children.Add(new TextBlock { Text = "Il manque Microsoft Edge WebView2", Foreground = Brushes.White, FontSize = 24, FontWeight = FontWeights.Bold, Margin = new Thickness(0, 0, 0, 24) });
        var b = new Button { Content = "Installer depuis Microsoft", FontSize = 16, Padding = new Thickness(28, 12, 28, 12), HorizontalAlignment = HorizontalAlignment.Center };
        b.Click += (_, _) => { Navigateur("https://go.microsoft.com/fwlink/p/?LinkId=2124703"); Close(); };
        p.Children.Add(b);
        racine.Children.Add(p);
        WindowStyle = WindowStyle.SingleBorderWindow;
        WindowChrome.SetWindowChrome(this, null); // les boutons habituels de Windows
    }

    /// <summary>Envoie un événement « appli » à la page.</summary>
    public void Dire(object o)
    {
        if (vue.CoreWebView2 != null) _ = vue.CoreWebView2.ExecuteScriptAsync("dispatchEvent(new CustomEvent('appli',{detail:" + json.Serialize(o) + "}))");
    }

    void Entendre(object _, CoreWebView2WebMessageReceivedEventArgs e)
    {
        var chezNous = e.Source.StartsWith(Programme.Site, StringComparison.OrdinalIgnoreCase);
        if (!chezNous && e.Source != "about:blank") return;
        var d = json.DeserializeObject(e.WebMessageAsJson) as Dictionary<string, object>;
        switch (d != null && d.TryGetValue("quoi", out var q) ? q as string : null)
        {
            case "deplacer": Deplacer(); break;
            case "reduire": WindowState = WindowState.Minimized; break;
            case "taille": if (!pleinEcran) WindowState = WindowState == WindowState.Maximized ? WindowState.Normal : WindowState.Maximized; break;
            case "fermer": Close(); break;
            case "recharger": vue.CoreWebView2.Navigate(Programme.Site); break;
            case "pret" when chezNous: Dire(new { quoi = "fenetre", agrandie = WindowState == WindowState.Maximized }); maj.PageOuverte(); break;
            case "installer" when chezNous: maj.Installer(); break;
            case "connexion" when chezNous: connexion.Ouvrir(d["etat"] as string); break;
            case "lecture" when chezNous:
                var joue = d["joue"] is true;
                Title = joue ? $"{d["titre"]} • {d["par"]}" : "ZelyMusic";
                foreach (var b in TaskbarItemInfo.ThumbButtonInfos) b.IsEnabled = true;
                lire.ImageSource = joue ? iconePause : iconeLire;
                lire.Description = joue ? "Pause" : "Lire";
                break;
        }
    }

    /* ───────── Cadre ───────── */

    public void Montrer()
    {
        if (WindowState == WindowState.Minimized) SystemCommands.RestoreWindow(this);
        Activate();
        vue.Focus();
    }

    /// <summary>Bords : 5 px noirs pour redimensionner ; agrandie, la fenêtre déborde de l'écran et on rentre d'autant.</summary>
    void Bords()
    {
        var dpi = VisualTreeHelper.GetDpi(this).DpiScaleX;
        var deborde = (GetSystemMetrics(32) + GetSystemMetrics(92)) / dpi;
        racine.Margin = new Thickness(pleinEcran ? 0 : WindowState == WindowState.Maximized ? deborde : 5);
        Dire(new { quoi = "fenetre", agrandie = WindowState == WindowState.Maximized });
    }

    void Deplacer()
    {
        if (pleinEcran || GetAsyncKeyState(1) >= 0) return; // bouton déjà relâché
        GetCursorPos(out var p);
        ReleaseCapture();
        PostMessage(new WindowInteropHelper(this).Handle, 0xA1, (IntPtr)2, (IntPtr)((p.Y << 16) | (p.X & 0xFFFF)));
    }

    void PleinEcran(bool oui)
    {
        if (oui == pleinEcran) return;
        if (oui)
        {
            avantPlein = WindowState == WindowState.Maximized;
            pleinEcran = true;
            WindowState = WindowState.Normal;
            WindowStyle = WindowStyle.None;
            ResizeMode = ResizeMode.NoResize;
            WindowState = WindowState.Maximized;
        }
        else
        {
            pleinEcran = false;
            WindowState = WindowState.Normal;
            WindowStyle = WindowStyle.SingleBorderWindow;
            ResizeMode = ResizeMode.CanResize;
            if (avantPlein) WindowState = WindowState.Maximized;
        }
        Bords();
    }

    void Retenir()
    {
        var r = pleinEcran || WindowState != WindowState.Normal ? RestoreBounds : new Rect(Left, Top, Width, Height);
        var agrandie = pleinEcran ? avantPlein : WindowState == WindowState.Maximized;
        try { File.WriteAllText(places, string.Format(CultureInfo.InvariantCulture, "{0} {1} {2} {3} {4}", r.X, r.Y, r.Width, r.Height, agrandie ? 1 : 0)); } catch { }
    }

    void Replacer()
    {
        try
        {
            var v = Array.ConvertAll(File.ReadAllText(places).Split(' '), x => double.Parse(x, CultureInfo.InvariantCulture));
            var ecrans = new Rect(SystemParameters.VirtualScreenLeft, SystemParameters.VirtualScreenTop, SystemParameters.VirtualScreenWidth, SystemParameters.VirtualScreenHeight);
            if (!ecrans.Contains(new Point(v[0] + v[2] / 2, v[1] + 20))) return; // écran débranché
            WindowStartupLocation = WindowStartupLocation.Manual;
            Left = v[0]; Top = v[1]; Width = Math.Max(MinWidth, v[2]); Height = Math.Max(MinHeight, v[3]);
            if (v[4] == 1) WindowState = WindowState.Maximized;
        }
        catch { }
    }

    [StructLayout(LayoutKind.Sequential)] struct POINT { public int X, Y; }
    [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr h, int attribut, ref int valeur, int taille);
    [DllImport("user32.dll")] static extern int GetSystemMetrics(int i);
    [DllImport("user32.dll")] static extern short GetAsyncKeyState(int touche);
    [DllImport("user32.dll")] static extern bool GetCursorPos(out POINT p);
    [DllImport("user32.dll")] static extern bool ReleaseCapture();
    [DllImport("user32.dll")] static extern bool PostMessage(IntPtr h, int message, IntPtr w, IntPtr l);
}
