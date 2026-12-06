# Source this helper from a loopback-only Heritage launch script.
activate_local_lookup() (
    set -eu
    podman_run=$1
    web_container=$2
    origin=$3
    lookup_sources=$4

    case "$origin" in
        http://127.0.0.1:*) ;;
        *) echo 'Heritage lookup activation requires a loopback-only web port.' >&2; exit 2 ;;
    esac
    if [ "$("$podman_run" port "$web_container" 5000/tcp)" != "${origin#http://}" ]; then
        echo 'The selected container does not expose the expected loopback port.' >&2
        exit 2
    fi

    : "${VAULT_ADDR:=https://vault.lideal.com}"
    export VAULT_ADDR
    unset VAULT_SKIP_VERIFY
    if [ -z "${VAULT_TOKEN:-}" ] && [ -n "${HERITAGE_VAULT_TOKEN_HELPER:-}" ]; then
        VAULT_TOKEN=$("$HERITAGE_VAULT_TOKEN_HELPER" get)
        export VAULT_TOKEN
    fi
    reader=$(vault kv get -mount=secret -format=json services/surrealdb/geography/france/heritage-map)

    directory=/app/map-lookup
    "$podman_run" exec "$web_container" install -d -m 0700 "$directory"
    restart=false
    for file in relay.py local_wsgi.py config.lideal.js install_local_wsgi.py; do
        if ! "$podman_run" exec "$web_container" cat "$directory/$file" 2>/dev/null | cmp -s "$lookup_sources/$file" -; then
            "$podman_run" cp "$lookup_sources/$file" "$web_container:$directory/$file"
            restart=true
        fi
    done
    install_result=$(printf '%s' "$reader" | "$podman_run" exec -i "$web_container" python3 "$directory/install_local_wsgi.py")
    unset reader
    if [ "$install_result" = reload ] || [ "$restart" = true ]; then
        "$podman_run" restart --time 15 "$web_container" >/dev/null
    fi
    attempt=1
    while [ "$attempt" -le 15 ]; do
        response=$(curl -s -o /dev/null -w '%{http_code}' --max-time 2 "$origin/lookup") || response=''
        if [ "$response" = 400 ]; then
            printf 'Heritage /lookup prêt sur %s\n' "$origin"
            exit 0
        fi
        sleep 1
        attempt=$((attempt + 1))
    done
    echo 'La route Heritage /lookup ne répond pas après l’activation.' >&2
    exit 1
)
