"""Crea i pacchetti di FoE Optimizer Bridge per gli store in estensione/build/.

    py estensione/build.py

- store: Chrome Web Store;  amo: addons.mozilla.org (Firefox).
Hanno manifest.json nella radice dello zip, niente istruzioni.txt, README e localhost.
Il codice non viene trasformato: cambia solo il manifest.
Prima di scrivere gli zip controlla che i file citati dal manifest ci siano e che nei
manifest degli store non resti localhost; i file di sistema (.DS_Store, Thumbs.db,
desktop.ini, file nascosti) e i file di backup restano fuori.
Per provare l'estensione in sviluppo (anche con il sito su localhost) si carica
direttamente la cartella foe-bridge/ come estensione non pacchettizzata.
"""
import json
import os
import re
import shutil
import sys
import zipfile

QUI = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(QUI, "foe-bridge")
OUT = os.path.join(QUI, "build")

# file che non vanno mai in uno zip per gli store
SOLO_SVILUPPO = {"istruzioni.txt", "README.md", "README.en.md"}
SPAZZATURA = {"thumbs.db", "desktop.ini"}


def da_saltare(nome):
    n = nome.lower()
    return nome.startswith(".") or n in SPAZZATURA or n.endswith((".bak", ".orig", ".tmp", "~"))


def comprimi(cartella, zip_path):
    """Zip con i percorsi a '/', come vogliono gli store (anche da Windows)."""
    with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as z:
        for radice, dirs, files in os.walk(cartella):
            dirs[:] = sorted(d for d in dirs if not d.startswith("."))
            for nome in sorted(files):
                if da_saltare(nome):
                    continue
                pieno = os.path.join(radice, nome)
                z.write(pieno, os.path.relpath(pieno, cartella).replace(os.sep, "/"))


def file_del_manifest(m):
    """Tutti i file a cui il manifest rimanda (script, pagine, icone, lingue)."""
    out = set()
    for cs in m.get("content_scripts", []):
        out.update(cs.get("js", []))
        out.update(cs.get("css", []))
    bg = m.get("background", {})
    if "service_worker" in bg:
        out.add(bg["service_worker"])
    out.update(bg.get("scripts", []))
    action = m.get("action", {})
    if "default_popup" in action:
        out.add(action["default_popup"])
    out.update(action.get("default_icon", {}).values())
    out.update(m.get("icons", {}).values())
    if "default_locale" in m:
        out.add(f"_locales/{m['default_locale']}/messages.json")
    return out


def controlla(m, nome):
    """Ferma la build se il manifest non va bene per uno store."""
    errori = []
    if "localhost" in json.dumps(m):
        errori.append("contiene ancora localhost")
    if not re.fullmatch(r"\d+(\.\d+){0,3}", m.get("version", "")):
        errori.append(f"version non valida: {m.get('version')!r}")
    for f in sorted(file_del_manifest(m)):
        if not os.path.isfile(os.path.join(SRC, f)):
            errori.append(f"manca il file {f}")
    for f in SOLO_SVILUPPO:
        if f in file_del_manifest(m):
            errori.append(f"il manifest usa {f}, che non va negli store")
    if errori:
        sys.exit(f"manifest {nome}: " + "; ".join(errori))


def make(flavour, manifest):
    controlla(manifest, flavour)
    d = os.path.join(OUT, flavour)
    shutil.rmtree(d, ignore_errors=True)   # rimasta da una build interrotta
    shutil.copytree(SRC, d)
    with open(os.path.join(d, "manifest.json"), "w", encoding="utf-8", newline="\n") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)
    for f in SOLO_SVILUPPO:
        if os.path.exists(os.path.join(d, f)):
            os.remove(os.path.join(d, f))
    z = os.path.join(OUT, f"foe-optimizer-bridge-{manifest['version']}-{flavour}.zip")
    comprimi(d, z)
    shutil.rmtree(d)
    return z


def senza_localhost(m):
    m["host_permissions"] = [h for h in m["host_permissions"] if "localhost" not in h]
    for cs in m["content_scripts"]:
        cs["matches"] = [x for x in cs["matches"] if "localhost" not in x]
    m["content_scripts"] = [cs for cs in m["content_scripts"] if cs["matches"]]
    return m


def main():
    # gli zip delle versioni precedenti restano: servono per confrontare o tornare indietro
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(SRC, "manifest.json"), encoding="utf-8") as f:
        m = senza_localhost(json.load(f))

    ff = json.loads(json.dumps(m))
    ff.pop("minimum_chrome_version", None)
    ff["background"] = {"scripts": ["background.js"]}
    # L'id gecko non va mai cambiato: è l'identità dell'estensione su Firefox
    ff["browser_specific_settings"] = {
        "gecko_android": {"strict_min_version": "142.0"},
        "gecko": {"id": "bridge@foe-optimizer.com", "strict_min_version": "140.0",
                  "data_collection_permissions": {"required": ["none"]}},
    }

    for z in (make("store", m), make("amo", ff)):
        print(os.path.relpath(z, QUI), f"{os.path.getsize(z) // 1024} KB")


if __name__ == "__main__":
    main()
