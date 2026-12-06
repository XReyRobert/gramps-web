# Recette Carte · Crest · 6 décembre 2026

Essai Chrome sur le frontend Heritage 26.11.3 de `d832042d` et le
[relais WSGI du fork](relay.py). L’arbre Gramps Web
isolé `CARTE-LOOKUP-TEST-2026-12-06` contient quatre personnes fictives et zéro
média. La fiche de Crest `P0003` porte l’[URL de la relation OSM 84754](https://www.openstreetmap.org/relation/84754).
Aucun ZIP ni fichier GeoJSON statique n’a été utilisé pour la géométrie.

1. Recharger Carte en ignorant le cache navigateur.
2. Saisir `Crest` dans la recherche de Carte et sélectionner le résultat **City**.
3. Contrôler la requête, le panneau **Area only** et le polygone bleu mis en
   évidence dans MapLibre vers le zoom 13,1.

Dans les deux modes, le navigateur utilise la même route relative.

```http
GET /lookup?osm_ids=R84754&format=geojson&polygon_geojson=1&addressdetails=0
```

## Référentiel local Wasm

`HERITAGE_MAP_PROVIDER=local`, `HERITAGE_MAP_LOCAL_URL=http://127.0.0.1:18867/lookup`,
`mapOsmLookupOnSelection: true`. Le relais amont appelle le `DEFINE API` de
SurrealDB 4.0.2 avec le compte lecteur, sur l’édition PBF `drome-20261205`.

Zéro requête `/lookup` après rechargement et saisie de Crest, avant de cliquer.
Après sélection, exactement une requête `R84754`, HTTP 200 et 6 825 octets.
La réponse contenait un `Polygon` pour `osm_type=relation` et `osm_id=84754`.
Le contour figure dans la couche rendue `place-areas-fill`. La fiche et
l’arbre ont chacun zéro média.

Le préchargement local a aussi été vérifié séparément avec
`mapOsmLookupOnSelection: false`. Carte a résolu Crest et deux autres
références de l’arbre dès le chargement.

[Capture du mode Wasm](preuves/carte-crest-wasm.jpg)

## Nominatim public

`HERITAGE_MAP_PROVIDER=public`, `mapOsmLookupOnSelection: true`, un
`User-Agent` identifiant Heritage et un cache SQLite initialement vide. Le
relais du test autorisait uniquement `R84754` dans ce mode.

Aucune requête `/lookup` au chargement. Après sélection, une requête publique,
HTTP 200 et 7 116 octets. La réponse contenait un `Polygon` pour
`osm_type=relation` et `osm_id=84754`. La même fiche de Crest a été mise en
évidence dans la couche rendue `place-areas-fill`. L’attribution OpenStreetMap
est visible dans les deux captures.

[Capture du mode Nominatim](preuves/carte-crest-nominatim.jpg)

Dans chaque mode, **Events in this area** affiche les événements de la commune
et conserve le nom `Moulin-test` pour l’événement du lieu enfant. La carte ne
place aucune épingle précise pour le moulin. Cet essai couvre une relation et
la chaîne d’affichage jusqu’à Chrome. Les tests du relais vérifient la
concurrence et le cache avec un fournisseur simulé. Le proxy frontal de recette
est local. Les commandes de service sont détaillées dans le
[guide de déploiement](README.md).

## SurrealDB France en production

Après activation de l’index national le 6 décembre 2026, Chrome a chargé le
frontend de `2de37c81` sur [l’instance TEST](http://127.0.0.1:5073/map). On a
rechargé la page avec le cache navigateur désactivé et saisi Crest. Aucune
requête `/lookup` avant la sélection. Après le clic, une seule requête
`R84754` en HTTP 200. Le relais utilise l’URL par défaut
`https://surrealdb.lideal.com/api/geography/france/lookup`, sans édition
dans l’URL. Le polygone réel de la relation 84754 apparaît au zoom 12,7 dans
la couche `place-areas-fill`. L’arbre synthétique et Crest ont zéro média,
et l’événement de `Moulin-test` s’affiche dans la zone sans épingle précise.

[Capture de la recette France](preuves/carte-crest-france-production.jpg)

Sur [l’instance de travail](http://127.0.0.1:5072/map), le contrôle en lecture
seule de `/lookup` a renvoyé HTTP 200 et le polygone de la relation 84754.
Le frontend et le `config.js` servis ont été contrôlés sur les deux ports.
Les lanceurs permanents ont été rejoués sur les conteneurs en place avec le
coffre Vault en HTTPS. Les volumes, l’identité et les décomptes de l’arbre de
travail ont été vérifiés à l’identique. Le test de l’installateur couvre la
réapplication à partir de fichiers de conteneur neufs, sans recréation de
l’arbre.
