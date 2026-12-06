"""Install the relay into the writable layer of an existing local Gramps container."""

import json
import os
import sys
from importlib.util import find_spec
from pathlib import Path
from tempfile import NamedTemporaryFile


ROOT = Path('/app/map-lookup')
CONFIG = Path('/app/static/config.js')
START = '// BEGIN HERITAGE MAP LOOKUP\n'
END = '// END HERITAGE MAP LOOKUP\n'
HOOK = '''
# Heritage map lookup, installed in this local container only.
from sys import path as _heritage_path
_heritage_path.insert(0, '/app/map-lookup')
try:
    from local_wsgi import mount_lookup as _mount_heritage_lookup
finally:
    _heritage_path.pop(0)
_mount_heritage_lookup(app, '/app/map-lookup/reader.json')
'''


def write_atomic(path, text, mode):
    if path.exists() and path.read_text(encoding='utf-8') == text:
        path.chmod(mode)
        return False
    with NamedTemporaryFile(dir=path.parent, mode='w', encoding='utf-8', delete=False) as file:
        temporary = Path(file.name)
        try:
            file.write(text)
            file.flush()
            temporary.chmod(mode)
            temporary.replace(path)
        finally:
            temporary.unlink(missing_ok=True)
    return True


def main():
    reader = json.load(sys.stdin)['data']['data']
    reader = {key: reader[key] for key in ('SURREAL_USER', 'SURREAL_PASS')}
    if not all(isinstance(value, str) and value for value in reader.values()):
        raise ValueError('Vault did not provide the dedicated reader')
    entrypoint = Path(find_spec('gramps_webapi.wsgi').origin)
    wsgi_source = entrypoint.read_text(encoding='utf-8')
    if 'app = create_app()' not in wsgi_source:
        raise ValueError('Unexpected Gramps WSGI entry point')
    script = CONFIG.read_text(encoding='utf-8')
    if script.count(START) != script.count(END) or script.count(START) > 1:
        raise ValueError('Unexpected Heritage lookup config markers')
    if START in script:
        head, _, previous = script.partition(START)
        _, _, tail = previous.partition(END)
        script = head + tail
    updated_wsgi = wsgi_source if HOOK in wsgi_source else wsgi_source + HOOK
    compile(updated_wsgi, str(entrypoint), 'exec')

    for path in (entrypoint, CONFIG):
        backup = ROOT / (path.name + '.before-lookup')
        if not backup.exists():
            write_atomic(backup, path.read_text(encoding='utf-8'), 0o600)
    reader_changed = write_atomic(ROOT / 'reader.json', json.dumps(reader), 0o600)
    wsgi_changed = write_atomic(entrypoint, updated_wsgi, 0o644)
    overrides = (ROOT / 'config.lideal.js').read_text(encoding='utf-8')
    write_atomic(CONFIG, script.rstrip() + '\n\n' + START + overrides + END, 0o644)
    print('reload' if reader_changed or wsgi_changed else 'ready')


if __name__ == '__main__':
    main()
