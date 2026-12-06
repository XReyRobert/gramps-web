# Relais OSM pour la carte Heritage

Le relais WSGI expose `GET /lookup` sur la même origine que Gramps Web. Il
accepte un identifiant OSM `N`, `W` ou `R` et les options fixes
`format=geojson&polygon_geojson=1&addressdetails=0`. Il transmet la réponse du
fournisseur sous forme de `FeatureCollection`.

## Choisir le fournisseur

Le **référentiel local** sert une édition PBF maîtrisée. Configurez l’URL
intégrale de son point d’accès, avec le préfixe de l’édition si nécessaire.
Le service à cette URL gère l’authentification SurrealDB côté serveur.
L’exemple ci-dessous reprend l’URL du relais de recette.

```sh
export HERITAGE_MAP_PROVIDER=local
export HERITAGE_MAP_LOCAL_URL=http://127.0.0.1:18867/lookup
```

```js
window.grampsjsConfig = {
  mapOsmLookupUrl: '/lookup',
  mapOsmLookupOnSelection: true,
}
```

Sur le référentiel local, `mapOsmLookupOnSelection: false` permet aussi le
préchargement des géométries pour les lieux des événements affichés.

Le **Nominatim public** convient à un usage modéré déclenché par la sélection
explicite d’un lieu. Il faut identifier le déploiement, conserver l’attribution
OpenStreetMap et faire passer tous les utilisateurs de l’application par un
seul relais. L’autocomplétion distante, les chargements automatiques et la
collecte systématique sont hors de ce mode. Utilisez le référentiel local pour
ces besoins. [Politique d’utilisation du Nominatim public](https://operations.osmfoundation.org/policies/nominatim/)

```sh
export HERITAGE_MAP_PROVIDER=public
export HERITAGE_MAP_USER_AGENT='Nom-de-votre-instance/1.0 (https://votre-site.example/contact)'
export HERITAGE_MAP_CACHE=/var/lib/heritage-map/lookup.sqlite3
```

```js
window.grampsjsConfig = {
  mapOsmLookupUrl: '/lookup',
  mapOsmLookupOnSelection: true,
}
```

Remplacez l’exemple de `User-Agent` par le nom et le contact de votre service.
Créez le répertoire du cache avec accès en écriture pour le compte du relais.
Le cache SQLite conserve sept jours les réponses valides, y compris les
résultats vides. Les requêtes amont partagent au moins 1,05 s entre deux départs.
Un refus HTTP 429 ou 503 suspend les appels amont selon `Retry-After`, avec un
minimum d’une minute. Seuls l’identifiant OSM et les options ci-dessus sont
envoyés à Nominatim. La source publique sert l’état courant de son index.

## Servir le relais

Avec Python 3.11 ou plus récent et Gunicorn dans l’environnement de service,
exécutez depuis la racine du fork après avoir défini les variables du mode
choisi. En mode public, gardez un seul processus de travail et une seule
instance de ce service pour toute l’application, y compris lors des mises à
jour. Le plafond est partagé par les threads du processus.

```sh
gunicorn --chdir deployment/map-lookup --bind 127.0.0.1:8083 \
  --workers 1 --threads 4 --timeout 75 'relay:create_app()'
```

Dans le serveur Nginx qui expose Gramps Web, ajoutez cette route exacte au
bloc `server`. Pointez `proxy_pass` vers l’adresse privée du relais si les
deux processus sont dans des conteneurs distincts. Servez la configuration
JavaScript dans le `config.js` de l’instance en conservant ses autres options.

```nginx
location = /lookup {
    proxy_pass http://127.0.0.1:8083;
    proxy_set_header Authorization "";
    proxy_set_header Cookie "";
    proxy_set_header Referer "";
    proxy_read_timeout 75s;
}
```

Pour changer de fournisseur, modifiez les variables, redémarrez le relais,
puis appliquez le réglage de sélection correspondant dans `config.js`.

```sh
python3 -m unittest discover -s deployment/map-lookup
```

[Contrat `/lookup` de Nominatim](https://nominatim.org/release-docs/latest/api/Lookup/) ·
[Recette de Crest sur les deux fournisseurs](recette-carte.md)
