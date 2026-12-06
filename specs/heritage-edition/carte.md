---
id: HERITAGE-REQ-005
type: Requirement
namespace: gramps-web.heritage-edition
status: accepted
title: Afficher les lieux et événements filtrés dans Carte
tags: [carte]
relations:
  refines:
    - HERITAGE-VISION-001
artifacts:
  - type: file
    path: src/views/GrampsjsViewMap.js
  - type: file
    path: src/mapPlaceGeographies.js
  - type: file
    path: src/mapPlaceGeographiesController.js
  - type: file
    path: src/components/GrampsjsMapPlacesLayer.js
  - type: file
    path: deployment/map-lookup/relay.py
  - type: file
    path: deployment/gedcom-import/heritage_places.py
---

# Afficher les lieux et événements filtrés dans Carte

Carte réutilise ses filtres d’événements pour afficher l’ensemble des lieux
correspondants. Les coordonnées enregistrées et les nœuds OSM d’identité
vérifiée donnent des épingles précises. Une géométrie surfacique vérifiée est
représentée par un repère de zone à distance et par son contour quand le zoom
permet de le lire. Les repères se regroupent dans la vue d’ensemble.

Sur le déploiement Heritage relié au référentiel local France, la vue
d’ensemble résout les références OSM dès l’ouverture de Carte, sans filtre
ni sélection. Le chargement est signalé tant que la carte attend ses
premiers repères. Si aucune fiche de lieu ne contient de coordonnées, le
premier cadrage couvre les lieux des événements dont la géométrie a été
résolue. Une vue déjà enregistrée est conservée.

La sélection d’une personne affiche ses événements et ceux de ses familles.
Sur un référentiel local configuré pour ce parcours, Carte résout les lieux
des événements correspondants et cadre ceux qu’elle sait représenter. Les
événements dont le lieu est absent ou sans géométrie restent dans la fiche.

La référence OSM est résolue par un service compatible avec Nominatim
`/lookup`, à partir du type et de l’identifiant natifs. Le déploiement choisit
le fournisseur et, pour le référentiel PBF, l’édition de la source. Un GeoJSON
surfacique joint à la fiche sert aussi à afficher un lieu. L’affichage
conserve l’attribution des données OSM.

Le navigateur appelle le relais `/lookup` sur l’origine Heritage. Pour le
référentiel SurrealDB `geography/france`, seul le relais présente le compte
lecteur à l’URL HTTPS configurée et envoie les en-têtes de portée du compte.

Un événement à un lieu dépourvu de géométrie peut être compté dans une zone
parente connue. La fiche de la zone indique la nature du repère et liste les
événements correspondant au filtre en conservant leurs lieux d’origine.

## Acceptation

- [HERITAGE-AC-007](acceptation-carte.md)

## Configuration du référentiel

Dans le `config.js` servi par Gramps Web, `mapOsmLookupUrl` désigne la route
`/lookup` d’un proxy ou du référentiel. Elle reçoit `osm_ids`, `format=geojson`,
`polygon_geojson=1` et `addressdetails=0`. Elle renvoie une `FeatureCollection`
dont chaque objet géographique porte `properties.osm_type` et
`properties.osm_id`. La route accepte le fournisseur choisi côté serveur.
Une URL relative permet d’utiliser le même hôte que le frontend. Un import
qui conserve seulement l’URL OSM ne transmet pas l’édition au navigateur.
Une route comme `/editions/drome-20261205/lookup` limite alors le fournisseur
à cette édition. Un service couvrant plusieurs éditions choisit l’édition
côté serveur pour chaque identité native. Carte vérifie que le type et
l’identifiant renvoyés correspondent à la référence demandée.

```js
window.grampsjsConfig = {
  mapOsmLookupUrl: '/geography/lookup',
  mapOsmLookupOnSelection: true,
}
```

Sur le référentiel local, `mapOsmLookupOnSelection: false` permet aussi de
résoudre les lieux en arrière-plan avec un maximum de quatre lectures
simultanées. Pour un proxy utilisant le Nominatim public, conserver
`mapOsmLookupOnSelection: true`. Le proxy assure
le cache, l’identification de l’application et le plafond global d’une
requête par seconde. Le navigateur n’interroge pas directement ce serveur
public pour les contours. En l’absence d’URL configurée, Carte peut utiliser
les GeoJSON joints qui déclarent la provenance OSM de leur surface.

Avec le référentiel local et `mapOsmLookupOnSelection: true`,
`mapOsmLookupOnPersonSelection: true` résout aussi les lieux quand on sélectionne
une personne. Ce réglage est réservé aux fournisseurs locaux.

[Déployer le relais `/lookup`](../../deployment/map-lookup/README.md)


Depuis la fiche de lieu d’un événement, « Ouvrir le plan » est disponible pour un lieu sans coordonnées qui possède une référence OSM ou dont un parent unique possède une référence à un chemin ou à une relation OSM. En mode sur sélection, le navigateur demande la géométrie à l’ouverture du plan. Si le fournisseur retourne une surface communale, le plan la cadre et maintient le lieu enfant sélectionné. Une chaîne ambiguë arrête la remontée.

Une limite communale fournie par le GEDCOM 7 se rattache à la fiche Gramps de la commune désignée par sa chaîne de juridictions. L’import conserve une identité OSM explicite même lorsque la fiche existe déjà comme parent. Un rattachement territorial GEO/1 peut enrichir l’ancêtre nommé une fois, attesté comme commune par FORM et par une décision citée. Le contrôle porte sur les lieux du nouvel import, dans la transaction d’écriture ordinaire. Les références contradictoires sont signalées ; les événements du lieu enfant continuent à pointer vers cet enfant.
