"""Mount the lookup relay on an existing, loopback-only Heritage web app."""

import json
from pathlib import Path

from relay import SURREAL_FRANCE_URL, create_app


def mount_lookup(app, reader_path):
    original = app.wsgi_app
    try:
        reader = json.loads(Path(reader_path).read_text(encoding='utf-8'))
        lookup = create_app({
            'HERITAGE_MAP_PROVIDER': 'local',
            'HERITAGE_MAP_LOCAL_URL': SURREAL_FRANCE_URL,
            'HERITAGE_MAP_LOCAL_CACHE': '/app/cache/heritage-osm-lookup.sqlite3',
            'HERITAGE_MAP_SURREAL_USERNAME': reader['SURREAL_USER'],
            'HERITAGE_MAP_SURREAL_PASSWORD': reader['SURREAL_PASS'],
        })
    except (OSError, KeyError, TypeError, ValueError):
        app.logger.error('The Heritage map reader is unavailable')

        def lookup(_environ, start_response):
            start_response('503 Service Unavailable', [('Content-Length', '0')])
            return [b'']

    def dispatch(environ, start_response):
        if environ['PATH_INFO'] == '/lookup':
            return lookup(environ, start_response)
        return original(environ, start_response)

    app.wsgi_app = dispatch
