---
id: HERITAGE-AC-007
type: AcceptanceCriterion
namespace: gramps-web.heritage-edition
status: accepted
title: Retrouver sur la carte les lieux des événements d’un filtre
tags: [carte]
relations:
  verifies:
    - HERITAGE-REQ-005
artifacts:
  - type: test
    path: test/unit/mapPlaceGeographies.test.js
  - type: test
    path: test/unit/mapViewSelection.test.js
  - type: test
    path: deployment/map-lookup/test_relay.py
  - type: test
    path: deployment/gedcom-import/test_heritage_import.py
---

# Retrouver sur la carte les lieux des événements d’un filtre

- Avec le référentiel local France, ouvrir Carte sur un arbre dont les
  événements ont des lieux référencés uniquement par OSM affiche ces lieux
  sans sélection. La première vue cadre les lieux disponibles et une vue
  enregistrée est restaurée.
- Un filtre de date et de type conserve les épingles et les zones des lieux
  ayant un événement correspondant. Sélectionner une représentation ouvre
  les événements correspondants pour ce lieu ou sa zone.
- Les repères voisins sont regroupés dans la vue d’ensemble. En se
  rapprochant, une zone surfacique suffisamment grande à l’écran devient un
  contour, tandis qu’un point exact reste une épingle.
- Une référence à un nœud ou à une relation OSM peut fournir la géométrie
  d’un lieu sans coordonnées enregistrées. Une géométrie incomplète ou une
  identité OSM ambiguë ne produit aucune position inventée.
- Le lieu enfant sans géométrie conserve sa propre fiche et ses événements.
  Si une zone parente est établie, les événements peuvent figurer dans cette
  zone avec leur lieu d’origine et aucun point précis ne leur est attribué.
- Les GeoJSON disponibles dans les médias constituent une voie de lecture
  indépendante du service OSM configuré.
- En mode SurrealDB France, les identifiants du lecteur et ses en-têtes de
  portée restent côté serveur, réservés à l’URL HTTPS exacte de l’amont.
- Sur le référentiel local, sélectionner une personne résout les références OSM
  de ses lieux filtrés, cadre les lieux cartographiables et préserve le filtre
  de la personne quand on ouvre un repère. La fiche reste accessible pendant
  la résolution. Un proxy Nominatim public conserve la sélection par lieu.

## Vérification

Couvrir par test la résolution des références, la géométrie des repères, la
transformation selon le zoom et l’agrégation des événements. Dans le
navigateur, vérifier le filtre des naissances avec plusieurs lieux et
sélectionner un contour ainsi qu’un lieu d’une zone parente.

[Recette dans Chrome sur Wasm et Nominatim](../../deployment/map-lookup/recette-carte.md)


Dans le navigateur, ouvrir chaque inhumation puis sa fiche lieu et la carte. Vérifier la sélection du cimetière, le chargement à la demande de la relation communale, son polygone rendu et l’absence de marqueur ponctuel pour le cimetière. En mode sur sélection, contrôler zéro appel `/lookup` avant l’ouverture et un seul après. Ouvrir aussi un homonyme orphelin et vérifier qu’aucun contour communal ne lui est attribué.

Importer dans une base vide deux événements situés dans le même cimetière, dont le PLAC désigne une commune parente documentée, ainsi qu’un événement communal portant un EXID OSM. Les deux inhumations gardent le cimetière comme lieu et son parent reçoit une seule URL OSM. Rejouer en inversant l’ordre des événements. Vérifier également l’identité communale portée uniquement par un EXID tardif, le parent documenté seul, l’absence de propagation à un homonyme hors hiérarchie et le signalement de deux références incompatibles. Une commune racine partagée avec une mention nue reste sans géométrie déduite de ses enfants. Un EXID directement attesté sur cette même juridiction est conservé dans les deux ordres d’import. Les autres URL de la fiche sont conservées.
