"""Same-origin WSGI endpoint for Heritage's single-object OSM lookups."""

import base64
import json
import os
import re
import sqlite3
import time
from contextlib import closing
from email.utils import parsedate_to_datetime
from http.client import HTTPException
from threading import Lock
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qs, urlencode, urlsplit
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener


PUBLIC_URL = 'https://nominatim.openstreetmap.org/lookup'
SURREAL_FRANCE_URL = 'https://surrealdb.lideal.com/api/geography/france/lookup'
LOOKUP_OPTIONS = {'format': 'geojson', 'polygon_geojson': '1', 'addressdetails': '0'}
OSM_ID = re.compile(r'[NWR][1-9][0-9]{0,18}')
MAX_BYTES = 16 * 1024 * 1024
PUBLIC_INTERVAL = 1.05
PUBLIC_CACHE_TTL = 7 * 86400
LOCAL_CACHE_TTL = 3600


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, new_url):
        return None


class LookupRelay:
    def __init__(
        self, endpoint, user_agent, *, public_cache=None, local_cache=None, upstream_headers=None
    ):
        self.endpoint = endpoint
        self.user_agent = user_agent
        self.public_cache = public_cache
        self.cache = public_cache or local_cache
        self.upstream_headers = upstream_headers or {}
        self.opener = build_opener(ProxyHandler({}), NoRedirect())
        self.lock = Lock()
        self.next_request = time.monotonic() + PUBLIC_INTERVAL
        self.backoff_until = 0
        if self.cache:
            try:
                with closing(sqlite3.connect(self.cache)) as db, db:
                    db.execute('''
                        CREATE TABLE IF NOT EXISTS lookup_cache (
                            osm_id TEXT PRIMARY KEY,
                            expires REAL NOT NULL,
                            geojson BLOB NOT NULL
                        )
                    ''')
            except sqlite3.Error:
                if self.public_cache:
                    raise
                self.cache = None

    def __call__(self, environ, start_response):
        def respond(status, body=b'', headers=()):
            start_response(status, [
                ('Content-Type', 'application/geo+json'),
                ('Content-Length', str(len(body))),
                ('Cache-Control', 'no-store'),
                ('X-Content-Type-Options', 'nosniff'),
                *headers,
            ])
            return [body]

        if environ['PATH_INFO'] != '/lookup':
            return respond('404 Not Found')
        if environ['REQUEST_METHOD'] != 'GET':
            return respond('405 Method Not Allowed', headers=[('Allow', 'GET')])
        osm_id = parse_lookup(environ['QUERY_STRING'])
        if not osm_id:
            return respond('400 Bad Request')
        try:
            body = self.lookup_public(osm_id) if self.public_cache else self.lookup_local(osm_id)
        except HTTPError as error:
            error.close()
            return respond('502 Bad Gateway')
        except (URLError, OSError, HTTPException, ValueError, sqlite3.Error):
            return respond('502 Bad Gateway')
        if body is None:
            return respond('503 Service Unavailable')
        return respond('200 OK', body)

    @staticmethod
    def read_cache(db, key):
        row = db.execute(
            'SELECT geojson FROM lookup_cache WHERE osm_id = ? AND expires > ?',
            (key, time.time()),
        ).fetchone()
        return row[0] if row else None

    @staticmethod
    def write_cache(db, key, geojson, ttl):
        now = time.time()
        db.execute('DELETE FROM lookup_cache WHERE expires <= ?', (now,))
        db.execute(
            'INSERT OR REPLACE INTO lookup_cache VALUES (?, ?, ?)',
            (key, now + ttl, geojson),
        )

    def lookup_local(self, osm_id):
        if not self.cache:
            return self.fetch(osm_id)
        key = f'{self.endpoint}#{osm_id}'
        try:
            with closing(sqlite3.connect(self.cache, timeout=0.25)) as db:
                cached = self.read_cache(db, key)
        except sqlite3.Error:
            return self.fetch(osm_id)
        if cached is not None:
            return cached

        geojson = self.fetch(osm_id)
        try:
            with closing(sqlite3.connect(self.cache, timeout=0.25)) as db, db:
                self.write_cache(db, key, geojson, LOCAL_CACHE_TTL)
        except sqlite3.Error:
            pass
        return geojson

    def lookup_public(self, osm_id):
        # All public traffic for this deployment goes through this one worker.
        with self.lock, closing(sqlite3.connect(self.public_cache)) as db, db:
            cached = self.read_cache(db, osm_id)
            if cached is not None:
                return cached
            if time.monotonic() < self.backoff_until:
                return None
            time.sleep(max(0, self.next_request - time.monotonic()))
            self.next_request = time.monotonic() + PUBLIC_INTERVAL
            try:
                geojson = self.fetch(osm_id)
            except HTTPError as error:
                if error.code not in (429, 503):
                    raise
                self.backoff_until = time.monotonic() + retry_delay(error.headers)
                error.close()
                return None
            self.write_cache(db, osm_id, geojson, PUBLIC_CACHE_TTL)
            return geojson

    def fetch(self, osm_id):
        query = urlencode({'osm_ids': osm_id, **LOOKUP_OPTIONS})
        request = Request(f'{self.endpoint}?{query}', headers={
            'User-Agent': self.user_agent,
            'Accept': 'application/geo+json, application/json',
            'Accept-Encoding': 'identity',
            **self.upstream_headers,
        })
        with self.opener.open(request, timeout=15) as upstream:
            body = upstream.read(MAX_BYTES + 1)
        if len(body) > MAX_BYTES:
            raise ValueError('Lookup response exceeds the size limit')
        data = json.loads(body)
        if (
            not isinstance(data, dict)
            or data.get('type') != 'FeatureCollection'
            or not isinstance(data.get('features'), list)
        ):
            raise ValueError('Lookup did not return a FeatureCollection')
        return body


def parse_lookup(query):
    if len(query) > 160:
        return None
    try:
        params = parse_qs(query, keep_blank_values=True, strict_parsing=True, max_num_fields=4)
    except ValueError:
        return None
    ids = params.pop('osm_ids', [])
    if (
        params == {key: [value] for key, value in LOOKUP_OPTIONS.items()}
        and len(ids) == 1
        and OSM_ID.fullmatch(ids[0])
        and int(ids[0][1:]) < 2**63
    ):
        return ids[0]
    return None


def retry_delay(headers):
    value = headers.get('Retry-After', '60')
    try:
        if value.isascii() and value.isdecimal():
            seconds = float(value)
        else:
            seconds = parsedate_to_datetime(value).timestamp() - time.time()
    except (OverflowError, ValueError):
        seconds = 60
    return max(60, seconds)


def create_app(settings=None):
    settings = os.environ if settings is None else settings
    provider = settings.get('HERITAGE_MAP_PROVIDER', 'local')
    if provider == 'public':
        user_agent = settings.get('HERITAGE_MAP_USER_AGENT', '').strip()
        cache = settings.get('HERITAGE_MAP_CACHE')
        if not (user_agent and user_agent.isascii() and user_agent.isprintable() and cache):
            raise ValueError('Public mode requires an identifying User-Agent and a cache file')
        return LookupRelay(PUBLIC_URL, user_agent, public_cache=cache)
    if provider != 'local':
        raise ValueError('HERITAGE_MAP_PROVIDER must be local or public')
    endpoint = settings['HERITAGE_MAP_LOCAL_URL']
    url = urlsplit(endpoint)
    if (
        url.scheme not in ('http', 'https')
        or not url.hostname
        or not url.path.endswith('/lookup')
        or url.username is not None
        or url.query
        or url.fragment
        or url.hostname.rstrip('.') == urlsplit(PUBLIC_URL).hostname
    ):
        raise ValueError('Configure the private lookup relay URL without credentials or query parameters')
    username = settings.get('HERITAGE_MAP_SURREAL_USERNAME', '')
    password = settings.get('HERITAGE_MAP_SURREAL_PASSWORD', '')
    local_cache = settings.get('HERITAGE_MAP_LOCAL_CACHE')
    if endpoint == SURREAL_FRANCE_URL:
        if not username.strip() or ':' in username or not password:
            raise ValueError('The SurrealDB France endpoint requires its dedicated reader credentials')
        basic_token = base64.b64encode(f'{username}:{password}'.encode()).decode('ascii')
        return LookupRelay(
            endpoint,
            'Gramps-Web-Heritage-Edition',
            local_cache=local_cache,
            upstream_headers={
                'Authorization': f'Basic {basic_token}',
                'Surreal-Auth-NS': 'geography',
                'Surreal-Auth-DB': 'france',
            },
        )
    if username or password:
        raise ValueError('SurrealDB reader credentials require the fixed HTTPS France endpoint')
    return LookupRelay(endpoint, 'Gramps-Web-Heritage-Edition', local_cache=local_cache)
