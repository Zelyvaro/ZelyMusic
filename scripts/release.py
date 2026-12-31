# -*- coding: utf-8 -*-
"""Construit et publie une version des applications ZelyMusic (Windows et Android).

python scripts/release.py 1.0.1 --construire   fabrique dist/ZelyMusic-Setup.exe et dist/ZelyMusic.apk, sans rien publier
python scripts/release.py 1.0.1                construit, commit, tag, push, puis crée la release GitHub

Le site, lui, se met à jour par un simple push : une version des applications ne sert que si windows/, installateur/ ou android/ change.
Il faut d'abord écrire release-notes/v<version>.md. La clé Android ne quitte jamais signing/ ;
l'accès GitHub est celui du gestionnaire d'identifiants Git (jamais affiché ni écrit).
"""
import json, os, re, shutil, struct, subprocess, sys, urllib.parse, urllib.request, zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)
REPO = "Zelyvaro/ZelyMusic"
# Le site pointe vers releases/latest/download/<nom> : ces deux noms ne changent jamais
SETUP, APK = "dist/ZelyMusic-Setup.exe", "dist/ZelyMusic.apk"
MARQUE = b"ZMUSICP1"  # la même que dans installateur/Moteur.cs
JDK = os.environ.get("JAVA_HOME") or os.path.expanduser("~/dev-tools/jdk17")
FICHIERS = ["ZelyMusic.exe", "ZelyMusic.exe.config", "Microsoft.Web.WebView2.Core.dll", "Microsoft.Web.WebView2.Wpf.dll", "WebView2Loader.dll"]


def run(*cmd, **k):
    print(">", " ".join(cmd[:4]), "…" if len(cmd) > 4 else "", flush=True)
    subprocess.run(cmd, check=True, **k)


def git(*a):
    run("git", "-c", "user.name=Zelyvaro", "-c", "user.email=205991371+Zelyvaro@users.noreply.github.com", *a)


def github_token():
    cred = subprocess.run(["git", "credential", "fill"], input="protocol=https\nhost=github.com\n\n",
                          capture_output=True, text=True).stdout
    t = next((l.split("=", 1)[1] for l in cred.splitlines() if l.startswith("password=")), None)
    return t or sys.exit("Aucun accès GitHub dans le gestionnaire d'identifiants Git.")


def api(token, method, url, body=None, kind="application/json"):
    if not url.startswith("http"):
        url = "https://api.github.com" + url
    data = body if isinstance(body, (bytes, type(None))) else json.dumps(body).encode()
    req = urllib.request.Request(url, method=method, data=data, headers={
        "Authorization": "Bearer " + token, "Accept": "application/vnd.github+json",
        "User-Agent": "zelymusic-release", "Content-Type": kind})
    with urllib.request.urlopen(req, timeout=900) as r:
        return json.loads(r.read() or b"null")


def remplacer(p, motif, par):
    s = open(p, encoding="utf-8").read()
    n, k = re.subn(motif, par, s, count=1)
    assert k == 1, p
    if n != s:
        open(p, "w", encoding="utf-8", newline="\n").write(n)


def construire(v):
    for p in ("windows/ZelyMusic.csproj", "installateur/Installateur.csproj"):
        remplacer(p, r"<Version>[^<]+</Version>", f"<Version>{v}</Version>")
    remplacer("android/gradle.properties", r"(?m)^zelymusic\.version=.*$", f"zelymusic.version={v}")
    os.makedirs("dist", exist_ok=True)
    env = dict(os.environ, JAVA_HOME=JDK)
    gradle = subprocess.Popen(["cmd", "/c", os.path.join(ROOT, "android", "gradlew.bat"), "assembleRelease", "-q"], cwd="android", env=env)
    run("dotnet", "build", "windows/ZelyMusic.csproj", "-c", "Release", "-nologo", "-v", "q")
    run("dotnet", "build", "installateur/Installateur.csproj", "-c", "Release", "-nologo", "-v", "q")
    if gradle.wait():
        sys.exit("L'APK ne compile pas")

    # Installateur = programme + archive zip + longueur + marque
    charge = "dist/charge.zip"
    with zipfile.ZipFile(charge, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for f in FICHIERS:
            z.write(f"windows/bin/Release/net48/{f}", f)
    with open(SETUP, "wb") as s:
        s.write(open("installateur/bin/Release/net48/ZelyMusicSetup.exe", "rb").read())
        zip_ = open(charge, "rb").read()
        s.write(zip_ + struct.pack("<q", len(zip_)) + MARQUE)
    os.remove(charge)
    shutil.copyfile("android/app/build/outputs/apk/release/app-release.apk", APK)
    for p in (SETUP, APK):
        print(p, round(os.path.getsize(p) / 1e6, 2), "Mo")


def main():
    if len(sys.argv) < 2 or not re.fullmatch(r"\d+\.\d+\.\d+", sys.argv[1]):
        sys.exit("Usage : python scripts/release.py X.Y.Z [--construire]")
    v = sys.argv[1]
    if not os.path.exists("signing/android.properties"):
        sys.exit("Clé de signature Android absente (signing/)")
    if "--construire" in sys.argv:
        return construire(v)
    notes_file = f"release-notes/v{v}.md"
    if not os.path.exists(notes_file):
        sys.exit(f"Écris d'abord {notes_file}")
    token = github_token()
    construire(v)

    git("add", "-A")
    if subprocess.run(["git", "diff", "--cached", "--quiet"]).returncode != 0:
        git("commit", "-q", "-m", f"ZelyMusic {v}\n\nCo-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>")
    git("tag", f"v{v}")
    git("push", "-q", "origin", f"v{v}")

    # La release d'abord, le site ensuite : ses boutons ne mènent jamais à un fichier absent
    notes = open(notes_file, encoding="utf-8").read()
    rel = api(token, "POST", f"/repos/{REPO}/releases",
              {"tag_name": f"v{v}", "name": f"ZelyMusic {v}", "body": notes, "draft": True})
    upload = rel["upload_url"].split("{")[0]
    for path in (SETUP, APK):
        name = os.path.basename(path)
        print("> envoi", name, flush=True)
        with open(path, "rb") as f:
            api(token, "POST", f"{upload}?name={urllib.parse.quote(name)}", f.read(), "application/octet-stream")
    api(token, "PATCH", f"/repos/{REPO}/releases/{rel['id']}", {"draft": False, "make_latest": "true"})
    git("push", "-q", "origin", "HEAD")
    print(f"Publié : https://github.com/{REPO}/releases/tag/v{v}")


if __name__ == "__main__":
    main()
