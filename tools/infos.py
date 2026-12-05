"""Relève les actualités « logement / énergie / maison » de service-public.gouv.fr dans infos.json.

Lancé chaque jour par .github/workflows/infos.yml (et à la main : python tools/infos.py).
L'application lit https://jose-netw.github.io/sos-maison/infos.json sur son écran d'accueil.
Les actualités déjà relevées sont gardées 6 mois, pour ne pas dépendre de la seule première page.
"""
import datetime
import html
import json
import os
import re
import sys
import unicodedata
import urllib.request

PAGE = "https://www.service-public.gouv.fr/particuliers/actualites"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "infos.json")
MOIS = ["janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre"]
# Mots qui signalent une actualité utile pour la maison (sans accents, en minuscules).
MOTS = ["logement", "location", "locataire", "proprietaire", "loyer", "habitation", "habitat", "immobilier", "bail",
        "energie", "electricite", "gaz", "chauffage", "fioul", "granule", "bois de chauffage", "cheque energie",
        "eau potable", "facture d'eau", "assainissement", "travaux", "renovation", "maprimerenov", "dpe", "isolation",
        "copropriete", "syndic", "assurance habitation", "argile", "inondation", "catastrophe naturelle",
        "prevention des risques", "secheresse", "canicule", "grand froid", "tempete", "monoxyde", "detecteur",
        "ramonage", "taxe fonciere", "taxe d'habitation", "demenagement", "vente et acquisition", "urbanisme",
        "permis de construire", "voisinage", "dechets", "encombrant", "piscine", "panneaux solaires", "pompe a chaleur",
        "chaudiere", "electromenager", "reparation", "bonus reparation", "demarchage"]


def norm(s):
    s = unicodedata.normalize("NFD", s.lower())
    return "".join(c for c in s if unicodedata.category(c) != "Mn").replace("’", "'")


def date_iso(s):
    m = re.search(r"(\d{1,2})\s+(\w+)\s+(\d{4})", norm(s))
    if not m or m.group(2) not in MOIS:
        return ""
    return "%s-%02d-%02d" % (m.group(3), MOIS.index(m.group(2)) + 1, int(m.group(1)))


def releve():
    req = urllib.request.Request(PAGE, headers={"User-Agent": "Mozilla/5.0 (SOS Maison, releve quotidien)"})
    page = urllib.request.urlopen(req, timeout=30).read().decode("utf-8", "replace")
    out = []
    for m in re.finditer(r'href="(https://www\.service-public\.gouv\.fr/particuliers/actualites/A\d+)"[^>]*>([^<]+)</a>'
                         r'.*?carte-description">([^<]+)<.*?carte-badge">([^<]+)<', page, re.S):
        url, titre, date, theme = m.group(1), html.unescape(m.group(2)).strip(), m.group(3), html.unescape(m.group(4)).strip()
        texte = norm(titre + " " + theme)
        if any(re.search(r"\b" + re.escape(mot), texte) for mot in MOTS):   # début de mot : « allocation » n'est pas « location »
            out.append({"t": " ".join(titre.split()), "u": url, "d": date_iso(date), "b": theme})
    return out


def main():
    try:
        ancien = json.load(open(OUT, encoding="utf-8")).get("items", [])
    except Exception:
        ancien = []
    neuf = releve()
    if not neuf and not ancien:
        sys.exit("Aucune actualité trouvée : la page a peut-être changé.")
    limite = (datetime.date.today() - datetime.timedelta(days=183)).isoformat()
    vus, items = set(), []
    for x in neuf + ancien:
        if x["u"] in vus or (x.get("d") and x["d"] < limite):
            continue
        vus.add(x["u"])
        items.append(x)
    items.sort(key=lambda x: x.get("d", ""), reverse=True)
    items = items[:30]
    if items == ancien:
        print("Rien de nouveau.")
        return
    data = {"maj": datetime.date.today().isoformat(), "source": PAGE, "items": items}
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    print(len(items), "actualités,", len(neuf), "relevées aujourd'hui.")


if __name__ == "__main__":
    main()
