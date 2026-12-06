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
  mapOsmLookupOnPersonSelection: true,
}
```

Sur le référentiel local, `mapOsmLookupOnSelection: false` permet aussi le
préchargement des géométries pour les lieux des événements affichés.
Avec la résolution à la sélection, `mapOsmLookupOnPersonSelection: true`
autorise les lectures pour les lieux filtrés d’une personne sélectionnée.
Réservez cette option aux référentiels locaux.

`HERITAGE_MAP_LOCAL_CACHE` peut désigner un fichier SQLite sur un volume de
cache. Les processus du relais y partagent pendant une heure les réponses
valides, par URL amont et identifiant OSM. Ce réglage évite de relire les
contours auprès du référentiel à chaque retour sur Carte.

### SurrealDB `geography/france`

Utilisez `HERITAGE_MAP_PROVIDER=local` et
`HERITAGE_MAP_LOCAL_URL=https://surrealdb.lideal.com/api/geography/france/lookup`.
Le lanceur doit injecter `HERITAGE_MAP_SURREAL_USERNAME` et
`HERITAGE_MAP_SURREAL_PASSWORD` dans l’environnement du relais. Sur le homelab,
ils sont issus de `SURREAL_USER` et `SURREAL_PASS` dans le coffre Vault KV v2
`secret/services/surrealdb/geography/france/heritage-map`. Donnez au seul job du
relais le droit de lecture sur ce secret.

Le relais envoie l’authentification Basic et les en-têtes `Surreal-Auth-NS:
geography` et `Surreal-Auth-DB: france` uniquement vers cette URL HTTPS exacte.
Les redirections amont sont désactivées. Le [profil France](config.lideal.js)
utilise `mapOsmLookupOnSelection: false` pour faire apparaître les lieux OSM
dès l’ouverture de Carte. Le navigateur reçoit uniquement la configuration
de l’affichage et l’URL même origine.
[Authentification HTTP SurrealDB](https://surrealdb.com/docs/reference/protocols/http-protocol#authentication)

### Instance Heritage existante sur loopback

Le [montage WSGI](local_wsgi.py) permet d’ajouter `/lookup` au conteneur web
Heritage déjà en service. Les routes de Gramps continuent de passer par son
application WSGI d’origine. Ce mode est réservé à une instance dont le port
hôte écoute exclusivement sur `127.0.0.1`. Utilisez la connexion Podman de
l’instance locale.

Les lanceurs macOS `carte-travail.zsh` et `carte-test.zsh`, dans
`~/Library/Application Support/Gramps Web Heritage Edition/launchers/`,
appellent [le script d’activation](activate_local_lookup.sh) à chaque lancement
normal, après l’installation du frontend. Ce script réapplique les fichiers
et le lecteur Vault si le conteneur web a été recréé. Il conserve les volumes et
redémarre le web uniquement si le code ou le lecteur a changé.
Le coffre par défaut est `https://vault.lideal.com`, avec vérification TLS.
Le montage WSGI utilise le volume `/app/cache` pour le cache local des
contours.

Pour raccorder un autre lanceur loopback, exposez sa commande Podman sous
forme de fonction et définissez `VAULT_TOKEN` ou `HERITAGE_VAULT_TOKEN_HELPER`
pour que le script puisse lire le lecteur Vault. Le quatrième argument est le
chemin du répertoire `deployment/map-lookup` dans votre copie du fork.

```sh
. "$checkout/deployment/map-lookup/activate_local_lookup.sh"
activate_local_lookup heritage_podman "$container" "$origin" "$checkout/deployment/map-lookup"
```

### Installation manuelle sur un conteneur loopback

Copiez `relay.py`, `local_wsgi.py`, `config.lideal.js` et
`install_local_wsgi.py` dans le répertoire `/app/map-lookup` du conteneur web,
accessible uniquement au propriétaire du processus. Avec le coffre Vault déjà
configuré dans votre session réseau, transmettez directement le secret de
lecture au script, puis redémarrez uniquement le conteneur web.

```sh
vault kv get -mount=secret -format=json services/surrealdb/geography/france/heritage-map \
  | podman exec -i "$HERITAGE_WEB_CONTAINER" python3 /app/map-lookup/install_local_wsgi.py
podman restart "$HERITAGE_WEB_CONTAINER"
```

Le script applique les options de recherche à la suite du `config.js` existant.
Le conteneur conserve la configuration privée du lecteur en mode `0600` dans
sa couche locale, hors du dossier servi et des volumes d’arbre. Pour rafraîchir
le lecteur, réexécutez la même commande. Pour revenir en arrière, restaurez
`wsgi.py.before-lookup` et `config.js.before-lookup` depuis `/app/map-lookup`
aux chemins d’origine, puis redémarrez le web.

### Instance publique de Nominatim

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
