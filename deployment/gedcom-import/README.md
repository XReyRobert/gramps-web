# Références OSM des lieux à l’import GEDCOM 7

Gramps Web API appelle `gramps_gedcom7.import_gedcom` pour les fichiers GEDCOM 7. Le Dockerfile du fork installe les points d’intégration de la version 0.6.0 lors de la construction. Le serveur Web et le worker d’import doivent utiliser la même image. La base OCI est celle de la recette Heritage, Gramps 6.0.8 et Gramps Web API 3.26.0. La mise à niveau du plugin se fait avec la recette ci-dessous et une revue de ses deux points d’intégration.

L’importeur construit les lieux de la hiérarchie en mémoire, avec la clé habituelle constituée du libellé et du handle de son parent. Lorsqu’un lieu réapparaît, le plugin reprend son handle. La correction rassemble les EXID OSM canoniques typés de toutes ces occurrences. Une note de rattachement GEO/1 peut aussi renseigner une commune parente lorsque le nom et le rôle City de FORM correspondent à un seul ancêtre et que la décision porte ses références et sa preuve. L’URL est inscrite dans le lot des objets à importer. Pour une fiche racine partagée avec un PLAC nu, une référence indirecte seule reste en attente. Un EXID directement porté par ce même chemin de juridiction conserve la preuve d’identité fournie par le GEDCOM. Une contradiction entre deux cibles est consignée dans le rapport avant la transaction d’écriture Gramps. Les autres URL et les coordonnées continuent à suivre le comportement du plugin.

La commande suivante utilise le contexte de construction du fork après la génération habituelle de `dist/`. Le processus d’import isolé du test ouvre une nouvelle base SQLite en mémoire.

```sh
podman build -t gramps-heritage-gedcom:test .
podman run --rm --network none --entrypoint python3 -i gramps-heritage-gedcom:test - < deployment/gedcom-import/test_heritage_import.py
```

Pour une recette locale basée sur une image Heritage déjà disponible, passer `--build-arg HERITAGE_BASE_IMAGE=localhost/gramps-heritage:TAG` à la commande de construction. Les installations qui copient seulement `dist/` dans un ancien conteneur utilisent toujours l’ancien importeur. Le changement prend effet au prochain import effectué par un worker utilisant l’image corrigée.
