"""Reconcile explicit OSM references on Place objects of one GEDCOM 7 import."""
from collections import defaultdict
import json
import re
import unicodedata

from gedcom7 import const
from gramps.gen.lib import Place, Url, UrlType
from gramps_gedcom7.report import note

BASE = "https://www.openstreetmap.org/"
NATIVE = re.compile(r"(node|way|relation)/([1-9][0-9]*)")


def normalized(text):
    return unicodedata.normalize("NFC", text.strip()).casefold()


def explicit_osm(structure):
    """Recognize the canonical PLAC.EXID and its matching OSM authority."""
    text = structure.text or ""
    if not text.startswith(BASE):
        return None
    match = NATIVE.fullmatch(text[len(BASE):])
    if not match:
        return None
    types = [child.text for child in structure.children if child.tag == const.TYPE]
    return text if types == [BASE + match[1]] else None


def parent_claim(line, names, forms):
    try:
        decision = json.loads(line)
    except (ValueError, RecursionError):
        return None
    if (not isinstance(decision, dict) or decision.get("nature") != "parent"
            or decision.get("action", "retenu") != "retenu"):
        return None
    ref, proof = decision.get("reference"), decision.get("preuves")
    if not isinstance(ref, dict) or not isinstance(proof, dict):
        return None
    if not all(isinstance(obj.get(k), str) and obj[k].strip() for obj, keys in (
        (decision, ("citation", "affirmation", "lien")), (ref, ("edition", "nom", "id_natif")),
        (proof, ("source", "repere", "passage")),
    ) for k in keys):
        return None
    if (ref.get("fournisseur") != "osm" or ref.get("type_natif") != "relation"
            or ref.get("niveau_geographique") != "commune"
            or not re.fullmatch(r"[1-9][0-9]*", ref["id_natif"])
            or any(proof[k] != ref[k] for k in ("edition", "id_natif", "type_natif") if k in proof)):
        return None
    if not forms or len(forms) != len(names):
        return None
    indices = [i for i in range(1, len(names))
               if normalized(forms[i]) == "city" and normalized(names[i]) == normalized(ref["nom"])]
    if len(indices) == 1:
        return indices[0], BASE + "relation/" + ref["id_natif"]
    return None


class HeritagePlaceCache(dict):
    """Use only the handles assigned by the importer in this file's place cache."""
    def __init__(self):
        super().__init__()
        self.references = defaultdict(set)
        self.bare_mentions = set()
        self.direct_places = set()

    def observe(self, structure, names, forms):
        handles = []
        parent = None
        for name in reversed(names):
            parent = self[((name,), parent)]
            handles.append(parent)
        handles.reverse()
        direct = False
        for child in structure.children:
            if child.tag == const.EXID:
                if url := explicit_osm(child):
                    self.references[handles[0]].add(url)
                    self.direct_places.add(handles[0])
                    direct = True
            elif child.tag == const.NOTE:
                for line in (child.text or "").splitlines():
                    if line.startswith("GEO/1 "):
                        claim = parent_claim(line[6:], names, forms)
                        if claim:
                            depth, url = claim
                            self.references[handles[depth]].add(url)
        if len(names) == 1 and not direct:
            # This handle is shared with a bare PLAC lacking a territorial identity.
            self.bare_mentions.add(handles[0])

    def reconcile(self, objects):
        for place in objects:
            if not isinstance(place, Place) or place.handle not in self.references:
                continue
            candidates = self.references[place.handle]
            existing = place.get_url_list()
            indirect_only = place.handle in self.bare_mentions and place.handle not in self.direct_places
            if len(candidates) > 1 or indirect_only:
                # Earlier PLAC may already have supplied one of the disputed EXIDs.
                # Preserve other link types and report all disputed targets.
                place.set_url_list([u for u in existing if not (
                    u.get_path() in candidates and str(u.get_type()) == "EXID:" + u.get_path().rsplit("/", 1)[0])])
                reason = ("Conflicting OSM references" if len(candidates) > 1 else
                          "Unqualified place shared with an unverified PLAC")
                note(place.get_name().get_value(), reason + " in this import: " + ", ".join(sorted(candidates)))
                continue
            path, = candidates
            matching = [u for u in existing if u.get_path() == path]
            if matching:
                repeated = {id(u) for u in matching[1:] if u.serialize() == matching[0].serialize()}
                if repeated:
                    place.set_url_list([u for u in existing if id(u) not in repeated])
                continue
            url = Url()
            url.set_path(path)
            url.set_type(UrlType((UrlType.CUSTOM, "EXID:" + path.rsplit("/", 1)[0])))
            place.add_url(url)
