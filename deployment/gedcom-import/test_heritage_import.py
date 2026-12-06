"""Integration tests against the installed gramps-gedcom7 and an empty SQLite tree."""
import io
import json
import unittest

from gramps.gen.db.utils import make_database
from gramps_gedcom7 import import_gedcom


BASE = "https://www.openstreetmap.org/relation"
URL = BASE + "/123"


def event(places, forms, *, direct=None, parent=None):
    text = "1 RESI\n2 PLAC " + places + "\n3 FORM " + forms + "\n"
    if direct:
        text += f"3 EXID {BASE}/{direct}\n4 TYPE {BASE}\n"
    if parent:
        data = {"nature": "parent", "lien": "lien:1", "citation": "citation:1",
                "affirmation": "affirmation:1", "preuves": {"source": "Gazetteer", "repere": "p.1", "passage": "city"},
                "reference": {"nom": "Ville", "niveau_geographique": "commune", "fournisseur": "osm",
                              "type_natif": "relation", "id_natif": parent, "edition": "sample"}}
        text += "3 NOTE Source\n4 CONT GEO/1 " + json.dumps(data) + "\n"
    return text


def run_import(events):
    data = "0 HEAD\n1 GEDC\n2 VERS 7.0\n0 @I1@ INDI\n" + "".join(events) + "0 TRLR\n"
    db = make_database("sqlite")
    db.load(":memory:", callback=None)
    try:
        report = import_gedcom(io.BytesIO(data.encode()), db=db)
        places = {}
        names = {}
        for place in db.iter_places():
            chain = []
            node = place
            while node:
                chain.append(node.get_name().get_value())
                refs = node.get_placeref_list()
                node = db.get_place_from_handle(refs[0].ref) if refs else None
            places[tuple(chain)] = [url.get_path() for url in place.get_url_list()]
            names[place.handle] = tuple(chain)
        events = [names[e.get_place_handle()] for e in db.iter_events()]
        return places, events, report.messages()
    finally:
        db.close()


class PlaceImportTest(unittest.TestCase):
    def test_orders_and_homonym(self):
        suburb = event("Site, Ville, Est", "Locality, City, County", parent="123")
        city = event("Ville, Est", "City, County", direct="123")
        homonym = event("Ville, Ouest", "City, County")
        for sequence in ([suburb, city, suburb, homonym], [city, suburb, homonym, suburb]):
            places, events, _ = run_import(sequence)
            self.assertEqual(places["Ville", "Est"], [URL])
            self.assertEqual(places["Ville", "Ouest"], [])
            self.assertEqual(places["Site", "Ville", "Est"], [])
            self.assertEqual(events.count(("Site", "Ville", "Est")), 2)

    def test_parent_without_direct_exid(self):
        places, _, _ = run_import([event("Site, Ville, Est", "Locality, City, County", parent="123")])
        self.assertEqual(places["Ville", "Est"], [URL])
        self.assertFalse(places["Site", "Ville", "Est"])

    def test_late_exid_without_parent_note(self):
        places, _, _ = run_import([event("Site, Ville", "Locality, City"),
                                   event("Ville", "City", direct="123")])
        self.assertEqual(places["Ville",], [URL])

    def test_parent_requires_qualified_target(self):
        for names, forms in [("Ville, Autre", "City, County"), ("Site, Ville", "City, County"),
                             ("Site, Ville, Ville", "Locality, City, City")]:
            places, _, _ = run_import([event(names, forms, parent="123")])
            self.assertFalse(any(places.values()))

    def test_repeated_direct_exid(self):
        same = event("Ville", "City", direct="123") + f"3 EXID {URL}\n4 TYPE {BASE}\n"
        places, _, _ = run_import([same, same])
        self.assertEqual(places["Ville",], [URL])

    def test_unqualified_place_shared_with_unverified_events(self):
        bare = event("Ville", "City")
        parent = event("Rue, Ville", "Locality, City", parent="123")
        for sequence in ([bare, parent], [parent, bare]):
            places, events, report = run_import(sequence)
            self.assertEqual(places["Ville",], [])
            self.assertEqual(places["Rue", "Ville"], [])
            self.assertIn(("Ville",), events)
            self.assertTrue(any("Unqualified place" in msg for msg in report))

    def test_explicit_identity_on_a_shared_one_component_place(self):
        bare = event("Ville", "City")
        identified = event("Ville", "City", direct="123")
        for sequence in ([bare, identified], [identified, bare]):
            places, events, report = run_import(sequence)
            self.assertEqual(places["Ville",], [URL])
            self.assertEqual(events.count(("Ville",)), 2)
            self.assertFalse(any("Unqualified place" in msg for msg in report))

    def test_preserve_other_urls(self):
        other = "https://example.org/place/42"
        source = event("Ville, Est", "City, County") + f"3 EXID {other}\n4 TYPE https://example.org/place\n"
        places, _, _ = run_import([source, event("Ville, Est", "City, County", direct="123")])
        self.assertEqual(set(places["Ville", "Est"]), {URL, other})

    def test_conflict_for_both_orders(self):
        first = event("Ville", "City", direct="123")
        other = event("Ville", "City", direct="456")
        for sequence in ([first, other], [other, first]):
            places, _, report = run_import(sequence)
            self.assertFalse(places["Ville",])
            self.assertTrue(any("Conflicting OSM references" in msg for msg in report))


if __name__ == "__main__":
    unittest.main()
