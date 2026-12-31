using System;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Threading;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Media.Imaging;
using System.Windows.Shapes;
using System.Windows.Threading;
using Path = System.IO.Path;

namespace ZelyMusicSetup
{
    public enum Mode { Install, Update, Uninstall }

    public sealed class Options
    {
        public Mode Mode = Mode.Install;
        public string Dir, Snapshot, Page;
        public int Pid;
        public bool Test;
    }

    public partial class MainWindow : Window
    {
        static readonly Brush Accent = new SolidColorBrush(Color.FromRgb(0x9B, 0x7B, 0xFF));
        static readonly IEasingFunction Pose = new QuinticEase { EasingMode = EasingMode.EaseOut };
        readonly Options opt;
        readonly RectangleGeometry rempli = new RectangleGeometry(new Rect(0, -14, 0, 56));
        bool occupe;
        double avance;
        string dossier;

        public MainWindow(Options o)
        {
            opt = o;
            InitializeComponent();
            if (o.Test || o.Snapshot != null) { WindowStartupLocation = WindowStartupLocation.Manual; Left = SystemParameters.VirtualScreenLeft + 200; Top = 200; ShowActivated = false; }
            dossier = o.Dir ?? Engine.InstalledDir ?? Engine.DefaultDir;
            Dossier.Text = dossier;
            Tout.MouseLeftButtonDown += (s, e) => { if (e.ButtonState == MouseButtonState.Pressed) DragMove(); };
            foreach (var v in new[] { LogoAccueil, LogoFin, LogoRetrait }) v.Child = Logo(Accent, v == LogoRetrait ? 0 : .16);
            var z = new Grid();
            z.Children.Add(Logo(new SolidColorBrush(Color.FromRgb(0x2A, 0x2A, 0x2A)), .3));
            var plein = Logo(Accent, .3);
            plein.Clip = rempli;
            z.Children.Add(plein);
            LogoCours.Child = z;
            MonterMur();

            if (o.Mode == Mode.Install && Engine.InstalledDir != null) Installer.Content = "Mettre à jour";
            if (o.Mode == Mode.Uninstall) Montrer(PageRetrait);
            if (o.Mode == Mode.Update) { TitreCours.Text = "Mise à jour " + Engine.Version; Montrer(PageCours); }
            SourceInitialized += (s, e) =>
            {
                int oui = 1, rond = 2;
                var h = new WindowInteropHelper(this).Handle;
                DwmSetWindowAttribute(h, 20, ref oui, 4);
                DwmSetWindowAttribute(h, 33, ref rond, 4);
            };
            Loaded += (s, e) => { if (opt.Snapshot != null) Photographier(); else if (opt.Mode == Mode.Update) Installation(); };
        }

        /* ───────── Dessin ───────── */

        /// <summary>Le Z du logo, coupé en sept barres qui battent comme un égaliseur.</summary>
        static Canvas Logo(Brush couleur, double force)
        {
            var c = new Canvas { Width = 28, Height = 28 };
            var z = Geometry.Parse("M1,2 H27 V9.5 L12.5,19 H27 V26 H1 V18.5 L15.5,9 H1 Z");
            for (int k = 0; k < 7; k++)
            {
                var x = k == 6 ? 25.1 : k * 4.2;
                var barre = new System.Windows.Shapes.Path { Fill = couleur, Data = Geometry.Combine(z, new RectangleGeometry(new Rect(x, 0, 2.9, 28)), GeometryCombineMode.Intersect, null) };
                var t = new ScaleTransform(1, 1, 14, 14);
                barre.RenderTransform = t;
                c.Children.Add(barre);
                if (force > 0) t.BeginAnimation(ScaleTransform.ScaleYProperty, new DoubleAnimation(1 - force, 1 + force * .5, TimeSpan.FromSeconds(.42 + k * 37 % 5 * .07))
                { AutoReverse = true, RepeatBehavior = RepeatBehavior.Forever, BeginTime = TimeSpan.FromSeconds(k * 53 % 7 * .06), EasingFunction = new SineEase { EasingMode = EasingMode.EaseInOut } });
            }
            return c;
        }

        void MonterMur()
        {
            const int cote = 152, pas = 164, colonnes = 4, rangs = 8;
            var tout = new BitmapImage(new Uri("pack://application:,,,/Assets/pochettes.jpg"));
            for (int c = 0; c < colonnes; c++)
            {
                var col = new Canvas { Width = cote, CacheMode = new BitmapCache() };
                for (int r = 0; r < rangs * 2; r++)
                {
                    int k = r % rangs * colonnes + (c + r % rangs * 3) % colonnes; // chaque pochette une seule fois
                    var b = new Border { Width = cote, Height = cote, CornerRadius = new CornerRadius(6), Background = new ImageBrush(new CroppedBitmap(tout, new Int32Rect(k % 8 * 200, k / 8 * 200, 200, 200))) };
                    RenderOptions.SetBitmapScalingMode(b, BitmapScalingMode.HighQuality);
                    Canvas.SetTop(b, r * pas);
                    col.Children.Add(b);
                }
                var t = new TranslateTransform();
                col.RenderTransform = t;
                Canvas.SetLeft(col, c * pas);
                Mur.Children.Add(col);
                double a = -c * 70 - 20, boucle = rangs * pas;
                bool monte = c % 2 == 0;
                t.BeginAnimation(TranslateTransform.YProperty, new DoubleAnimation(monte ? a : a - boucle + 300, monte ? a - boucle : a + 300, TimeSpan.FromSeconds(80 + c * 9)) { RepeatBehavior = RepeatBehavior.Forever });
            }
        }

        void Montrer(Grid page)
        {
            foreach (var p in new[] { PageAccueil, PageCours, PageFin, PageRetrait, PageErreur })
            {
                p.Visibility = p == page ? Visibility.Visible : Visibility.Collapsed;
                if (p != page) continue;
                // Chaque élément arrive l'un après l'autre
                int k = 0;
                foreach (UIElement e in ((Panel)p.Children[0]).Children)
                {
                    if (e == Options) continue;
                    var t = new TranslateTransform(0, 28);
                    e.RenderTransform = t;
                    e.Opacity = 0;
                    var debut = TimeSpan.FromMilliseconds(60 * k++);
                    e.BeginAnimation(OpacityProperty, new DoubleAnimation(0, 1, TimeSpan.FromMilliseconds(260)) { BeginTime = debut });
                    t.BeginAnimation(TranslateTransform.YProperty, new DoubleAnimation(28, 0, TimeSpan.FromMilliseconds(620)) { BeginTime = debut, EasingFunction = Pose });
                }
            }
        }

        protected override void OnContentRendered(EventArgs e)
        {
            base.OnContentRendered(e);
            if (opt.Mode == Mode.Install && opt.Snapshot == null) Montrer(PageAccueil);
        }

        void Avancer(double p)
        {
            if (p < avance) return;
            avance = p;
            Pourcent.Text = Math.Round(p * 100) + " %";
            rempli.BeginAnimation(RectangleGeometry.RectProperty, new RectAnimation(new Rect(0, -14, 28 * p, 56), TimeSpan.FromMilliseconds(260)));
        }

        /* ───────── Actions ───────── */

        void Options_Click(object s, RoutedEventArgs e)
        {
            bool ouvre = Options.Opacity < .5;
            Options.BeginAnimation(HeightProperty, new DoubleAnimation(ouvre ? 120 : 0, TimeSpan.FromMilliseconds(420)) { EasingFunction = Pose });
            Options.BeginAnimation(OpacityProperty, new DoubleAnimation(ouvre ? 1 : 0, TimeSpan.FromMilliseconds(240)));
            Options.Tag = ouvre;
        }

        void Changer_Click(object s, RoutedEventArgs e)
        {
            using (var d = new System.Windows.Forms.FolderBrowserDialog { Description = "Dossier d’installation", ShowNewFolderButton = true })
            {
                if (d.ShowDialog() != System.Windows.Forms.DialogResult.OK) return;
                var p = d.SelectedPath;
                Dossier.Text = p.TrimEnd('\\').EndsWith("ZelyMusic", StringComparison.OrdinalIgnoreCase) ? p : Path.Combine(p, "ZelyMusic");
            }
        }

        void Installer_Click(object s, RoutedEventArgs e) => Installation();
        void Reessayer_Click(object s, RoutedEventArgs e) { if (opt.Mode == Mode.Uninstall) Montrer(PageRetrait); else Installation(); }

        async void Installation()
        {
            if (occupe) return;
            try { dossier = Path.GetFullPath(Dossier.Text.Trim()); } catch { Echec("Ce dossier n’est pas valide."); return; }
            bool bureau = opt.Mode == Mode.Install && Bureau.IsChecked == true && (Engine.InstalledDir == null || File.Exists(Engine.DesktopLink) || Options.Tag is true);
            occupe = true;
            avance = 0;
            Croix.IsEnabled = false;
            Montrer(PageCours);
            var debut = DateTime.UtcNow;
            try
            {
                await Task.Delay(500);
                double fait = 0;
                var travail = Task.Run(() =>
                {
                    if (opt.Mode == Mode.Update) Engine.CloseRunning(dossier, opt.Pid);
                    Engine.Install(dossier, bureau, opt.Mode == Mode.Update, opt.Test, (p, _) => Volatile.Write(ref fait, p), CancellationToken.None);
                });
                // Les fichiers sont légers : le Z prend le temps de se remplir, sans jamais annoncer plus que le vrai avancement
                while (!travail.IsCompleted || avance < 1)
                {
                    if (travail.IsFaulted) break;
                    Avancer(Math.Min(travail.IsCompleted ? 1 : Volatile.Read(ref fait) * .99, (DateTime.UtcNow - debut).TotalSeconds / 2.4));
                    await Task.Delay(50);
                }
                await travail;
                await Task.Delay(420);
                occupe = false;
                Croix.IsEnabled = true;
                if (opt.Mode == Mode.Update) { if (!opt.Test || Environment.GetEnvironmentVariable("ZELYMUSIC_DATA") != null) Engine.Launch(dossier); await Task.Delay(300); Close(); return; }
                Montrer(PageFin);
                Ouvrir.Focus();
            }
            catch (Exception ex)
            {
                occupe = false;
                Croix.IsEnabled = true;
                Echec(ex is UnauthorizedAccessException ? "Windows refuse l’accès à ce dossier. Choisis-en un autre." : ex.Message);
            }
        }

        async void Desinstaller_Click(object s, RoutedEventArgs e)
        {
            if (occupe) return;
            occupe = true;
            Croix.IsEnabled = false;
            avance = 0;
            bool tout = Effacer.IsChecked == true;
            TitreCours.Text = "Désinstallation";
            Montrer(PageCours);
            try
            {
                await Task.Delay(400);
                await Task.Run(() => Engine.Uninstall(dossier, tout, (p, _) => Dispatcher.BeginInvoke(new Action(() => Avancer(p)))));
                await Task.Delay(500);
                TitreFin.Text = "À bientôt";
                Ouvrir.Content = "Fermer";
                Ouvrir.Click -= Ouvrir_Click;
                Ouvrir.Click += Fermer_Click;
                FermerFin.Visibility = Visibility.Collapsed;
                Montrer(PageFin);
            }
            catch (Exception ex) { Echec(ex.Message); }
            finally { occupe = false; Croix.IsEnabled = true; }
        }

        void Echec(string message) { Erreur.Text = message; Montrer(PageErreur); }
        void Ouvrir_Click(object s, RoutedEventArgs e) { if (!opt.Test) Engine.Launch(dossier); Close(); }
        void Reduire_Click(object s, RoutedEventArgs e) => WindowState = WindowState.Minimized;
        void Fermer_Click(object s, RoutedEventArgs e) => Close();

        protected override void OnClosing(System.ComponentModel.CancelEventArgs e)
        {
            if (occupe) { e.Cancel = true; return; }
            if (opt.Mode == Mode.Uninstall) Engine.ScheduleSelfDelete();
            base.OnClosing(e);
        }

        /* ───────── Contrôle visuel ───────── */

        async void Photographier()
        {
            switch (opt.Page)
            {
                case "options": Montrer(PageAccueil); Options_Click(null, null); break;
                case "cours": Montrer(PageCours); await Task.Delay(300); Avancer(.62); break;
                case "fin": Montrer(PageFin); break;
                case "retrait": Montrer(PageRetrait); break;
                case "erreur": Echec("Windows refuse l’accès à ce dossier. Choisis-en un autre."); break;
                default: Montrer(PageAccueil); break;
            }
            await Task.Delay(1500);
            var r = new RenderTargetBitmap((int)Tout.ActualWidth, (int)Tout.ActualHeight, 96, 96, PixelFormats.Pbgra32);
            r.Render(Tout);
            var png = new PngBitmapEncoder();
            png.Frames.Add(BitmapFrame.Create(r));
            using (var f = File.Create(opt.Snapshot)) png.Save(f);
            Application.Current.Shutdown();
        }

        [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr h, int attribut, ref int valeur, int taille);
    }
}
