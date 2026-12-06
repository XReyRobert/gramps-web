import base64
import io
import json
import time
import unittest
from concurrent.futures import ThreadPoolExecutor
from contextlib import redirect_stdout
from email.message import Message
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from unittest.mock import Mock, patch
from urllib.error import HTTPError
from urllib.request import Request

import install_local_wsgi
from local_wsgi import mount_lookup
from relay import LOCAL_CACHE_TTL, LookupRelay, NoRedirect, PUBLIC_INTERVAL, PUBLIC_URL, SURREAL_FRANCE_URL, create_app


EMPTY_RESULT = b'{"type":"FeatureCollection","features":[]}'
OPTIONS = 'format=geojson&polygon_geojson=1&addressdetails=0'


def request(app, query=f'osm_ids=R84754&{OPTIONS}', *, method='GET', path='/lookup'):
    response = []
    body = b''.join(app({
        'PATH_INFO': path,
        'REQUEST_METHOD': method,
        'QUERY_STRING': query,
        'HTTP_AUTHORIZATION': 'secret-test-token',
        'HTTP_COOKIE': 'session=secret-test-cookie',
    }, lambda status, headers: response.append(status)))
    return int(response[0].split()[0]), body


class LookupRelayTest(unittest.TestCase):
    def setUp(self):
        folder = self.enterContext(TemporaryDirectory())
        self.cache = Path(folder) / 'cache.sqlite3'

    def public_app(self):
        return LookupRelay(PUBLIC_URL, 'Heritage test', public_cache=self.cache)

    def test_only_one_id_and_fixed_options_reach_the_provider(self):
        app = self.public_app()
        with patch.object(app, 'fetch') as fetch:
            self.assertEqual(request(app, method='POST')[0], 405)
            self.assertEqual(request(app, path='/search')[0], 404)
            for query in (
                f'osm_ids=R84754,N10&{OPTIONS}',
                f'osm_ids=R84754&{OPTIONS}&email=other',
                f'osm_ids=R0&{OPTIONS}',
                f'osm_ids=R9999999999999999999&{OPTIONS}',
                'osm_ids=R84754&format=json&polygon_geojson=1&addressdetails=0',
                'osm_ids=R84754&format=geojson&polygon_geojson=0&addressdetails=0',
                'osm_ids=R84754&format=geojson&polygon_geojson=1&format=geojson',
            ):
                with self.subTest(query=query):
                    self.assertEqual(request(app, query)[0], 400)
            fetch.assert_not_called()

    def test_local_provider_keeps_the_edition_and_never_forwards_browser_identity(self):
        endpoint = 'http://127.0.0.1:18867/editions/drome-20261205/lookup'
        app = LookupRelay(endpoint, 'Heritage test')
        with patch.object(app.opener, 'open', return_value=io.BytesIO(EMPTY_RESULT)) as fetch:
            self.assertEqual(request(app), (200, EMPTY_RESULT))
            upstream = fetch.call_args.args[0]
            self.assertEqual(upstream.full_url, f'{endpoint}?osm_ids=R84754&{OPTIONS}')
            self.assertEqual(upstream.get_header('User-agent'), 'Heritage test')
            for header in ('Authorization', 'Cookie', 'Referer'):
                self.assertIsNone(upstream.get_header(header))

    def test_local_cache_is_shared_across_relays_and_keeps_editions_separate(self):
        first_url = 'http://127.0.0.1:18867/editions/first/lookup'
        other_url = 'http://127.0.0.1:18867/editions/other/lookup'
        first = LookupRelay(first_url, 'Heritage test', local_cache=self.cache)
        with patch('relay.time.time', return_value=100), patch.object(first, 'fetch', return_value=EMPTY_RESULT) as fetch:
            self.assertEqual(request(first), (200, EMPTY_RESULT))
            fetch.assert_called_once_with('R84754')

        second = LookupRelay(first_url, 'Heritage test', local_cache=self.cache)
        with patch('relay.time.time', return_value=110), patch.object(second, 'fetch', return_value=EMPTY_RESULT) as fetch:
            self.assertEqual(request(second), (200, EMPTY_RESULT))
            fetch.assert_not_called()
            with patch('relay.time.time', return_value=100 + LOCAL_CACHE_TTL):
                self.assertEqual(request(second), (200, EMPTY_RESULT))
                fetch.assert_called_once_with('R84754')

        other = LookupRelay(other_url, 'Heritage test', local_cache=self.cache)
        with patch('relay.time.time', return_value=100 + LOCAL_CACHE_TTL + 1), patch.object(other, 'fetch', return_value=EMPTY_RESULT) as fetch:
            self.assertEqual(request(other), (200, EMPTY_RESULT))
            fetch.assert_called_once_with('R84754')

    def test_local_relay_can_serve_an_uncached_response_if_the_cache_is_unavailable(self):
        app = LookupRelay('http://127.0.0.1:18867/lookup', 'Heritage test',
                          local_cache=self.cache.parent / 'missing-directory/cache.sqlite3')
        with patch.object(app, 'fetch', return_value=EMPTY_RESULT) as fetch:
            self.assertEqual(request(app), (200, EMPTY_RESULT))
            fetch.assert_called_once_with('R84754')

    def test_france_reader_authentication_is_added_only_to_the_fixed_https_route(self):
        env = {
            'HERITAGE_MAP_PROVIDER': 'local',
            'HERITAGE_MAP_LOCAL_URL': SURREAL_FRANCE_URL,
            'HERITAGE_MAP_SURREAL_USERNAME': 'test-reader',
            'HERITAGE_MAP_SURREAL_PASSWORD': 'test:password',
        }
        with patch.dict('os.environ', env, clear=True):
            app = create_app()
        with patch.object(app.opener, 'open', return_value=io.BytesIO(EMPTY_RESULT)) as fetch:
            self.assertEqual(request(app), (200, EMPTY_RESULT))
            upstream = fetch.call_args.args[0]
            self.assertEqual(upstream.full_url, f'{SURREAL_FRANCE_URL}?osm_ids=R84754&{OPTIONS}')
            scheme, token = upstream.get_header('Authorization').split()
            self.assertEqual(scheme, 'Basic')
            self.assertEqual(base64.b64decode(token), b'test-reader:test:password')
            self.assertEqual(upstream.get_header('Surreal-auth-ns'), 'geography')
            self.assertEqual(upstream.get_header('Surreal-auth-db'), 'france')
            self.assertIsNone(upstream.get_header('Cookie'))
        with patch.dict('os.environ', {**env, 'HERITAGE_MAP_SURREAL_PASSWORD': ''}, clear=True):
            with self.assertRaises(ValueError):
                create_app()
        for endpoint in (
            'http://surrealdb.lideal.com/api/geography/france/lookup',
            'https://surrealdb.lideal.com/api/geography/other/lookup',
            'https://surrealdb.lideal.com.example.com/api/geography/france/lookup',
        ):
            with self.subTest(endpoint=endpoint):
                with patch.dict('os.environ', {**env, 'HERITAGE_MAP_LOCAL_URL': endpoint}, clear=True):
                    with self.assertRaises(ValueError):
                        create_app()
        redirect = NoRedirect().redirect_request(
            Request(SURREAL_FRANCE_URL), None, 302, 'Found', {}, 'https://example.com/lookup',
        )
        self.assertIsNone(redirect)

    def test_public_provider_ignores_surrealdb_credentials_in_the_environment(self):
        env = {
            'HERITAGE_MAP_PROVIDER': 'public',
            'HERITAGE_MAP_USER_AGENT': 'Heritage test',
            'HERITAGE_MAP_CACHE': str(self.cache),
            'HERITAGE_MAP_SURREAL_USERNAME': 'test-reader',
            'HERITAGE_MAP_SURREAL_PASSWORD': 'test-password',
        }
        with patch.dict('os.environ', env, clear=True):
            app = create_app()
        app.next_request = time.monotonic()
        with patch.object(app.opener, 'open', return_value=io.BytesIO(EMPTY_RESULT)) as fetch:
            self.assertEqual(request(app), (200, EMPTY_RESULT))
            upstream = fetch.call_args.args[0]
            self.assertTrue(upstream.full_url.startswith(f'{PUBLIC_URL}?'))
            for header in ('Authorization', 'Surreal-auth-ns', 'Surreal-auth-db'):
                self.assertIsNone(upstream.get_header(header))

    def test_local_mount_keeps_gramps_routes_available_when_reader_is_missing(self):
        def gramps(environ, start_response):
            start_response('200 OK', [])
            return [environ['PATH_INFO'].encode()]

        app = SimpleNamespace(wsgi_app=gramps, logger=Mock())
        mount_lookup(app, self.cache.with_name('missing-reader.json'))
        self.assertEqual(request(app.wsgi_app, path='/api/metadata/'), (200, b'/api/metadata/'))
        self.assertEqual(request(app.wsgi_app), (503, b''))

    def test_local_installer_applies_cleanly_to_fresh_container_files(self):
        root = self.cache.parent
        config = root / 'config.js'
        config.write_text('window.grampsjsConfig = {customSetting: true}\n')
        entrypoint = root / 'wsgi.py'
        entrypoint.write_text('app = create_app()\n')
        overrides = Path(__file__).with_name('config.lideal.js').read_text()
        (root / 'config.lideal.js').write_text(overrides)
        vault_reply = {'data': {'data': {'SURREAL_USER': 'test', 'SURREAL_PASS': 'test-password'}}}

        with patch.multiple(install_local_wsgi, ROOT=root, CONFIG=config), patch.object(
            install_local_wsgi, 'find_spec', return_value=SimpleNamespace(origin=entrypoint)
        ):
            for expected in ('reload', 'ready'):
                stdout = io.StringIO()
                with patch('sys.stdin', io.StringIO(json.dumps(vault_reply))), redirect_stdout(stdout):
                    install_local_wsgi.main()
                self.assertEqual(stdout.getvalue().strip(), expected)

        self.assertIn('customSetting: true', config.read_text())
        self.assertEqual(config.read_text().count('mapOsmLookupUrl'), 1)
        self.assertNotIn('test-password', config.read_text())
        self.assertEqual(entrypoint.read_text().count('_mount_heritage_lookup(app'), 1)
        self.assertEqual((root / 'reader.json').stat().st_mode & 0o777, 0o600)
        self.assertEqual((root / 'wsgi.py.before-lookup').read_text(), 'app = create_app()\n')

    def test_public_requests_share_a_rate_limit_and_cache_survives_restart(self):
        app = self.public_app()
        app.next_request = time.monotonic()
        starts = []

        def fetch(_osm_id):
            starts.append(time.monotonic())
            return EMPTY_RESULT

        def lookup(osm_id):
            return request(app, f'{OPTIONS}&osm_ids={osm_id}')

        with patch.object(app, 'fetch', side_effect=fetch), ThreadPoolExecutor(4) as executor:
            self.assertEqual(list(executor.map(lookup, ('R84754', 'N10', 'R84754'))),
                             [(200, EMPTY_RESULT)] * 3)
        self.assertEqual(len(starts), 2)
        self.assertGreaterEqual(starts[1] - starts[0], PUBLIC_INTERVAL - 0.01)

        restarted = self.public_app()
        with patch.object(restarted, 'fetch') as upstream:
            self.assertEqual(request(restarted), (200, EMPTY_RESULT))
            upstream.assert_not_called()

    def test_public_backoff_prevents_second_request_after_throttling(self):
        app = self.public_app()
        app.next_request = time.monotonic()
        headers = Message()
        headers['Retry-After'] = '120'
        error = HTTPError(PUBLIC_URL, 429, 'Too Many Requests', headers, io.BytesIO())
        with patch.object(app, 'fetch', side_effect=error) as fetch:
            self.assertEqual(request(app)[0], 503)
            self.assertEqual(request(app, f'osm_ids=N10&{OPTIONS}')[0], 503)
            fetch.assert_called_once_with('R84754')
        self.assertGreater(app.backoff_until - time.monotonic(), 119)


if __name__ == '__main__':
    unittest.main()
