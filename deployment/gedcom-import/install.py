"""Install the Heritage import hooks in the backend image at build time."""
from importlib.metadata import distribution
from pathlib import Path
import shutil


def install():
    package = distribution("gramps_gedcom7")
    if package.version != "0.6.0":
        raise RuntimeError(f"Review the Heritage import hooks for gramps_gedcom7 {package.version}")
    root = Path(package.locate_file("gramps_gedcom7"))
    hooks = {
        "process.py": [
            ("from .event import Participant", "from .event import Participant\nfrom .heritage_places import HeritagePlaceCache"),
            ("place_cache: dict[tuple[tuple[str, ...], str | None], str] = {}",
             "place_cache = HeritagePlaceCache()"),
            ("    objects = _add_participants(objects)", "    place_cache.reconcile(objects)\n    objects = _add_participants(objects)"),
        ],
        "event.py": [
            ("    return parent_handle, objects",
             "    if hasattr(place_cache, 'observe'):\n        place_cache.observe(structure, jurisdiction_list, form_list)\n    return parent_handle, objects"),
        ],
    }
    updates = {}
    for filename, replacements in hooks.items():
        path = root / filename
        source = path.read_text()
        for before, after in replacements:
            if source.count(after) == 1:
                continue
            if source.count(before) != 1:
                raise RuntimeError(f"Heritage hook does not match {filename}. Review the installed importer.")
            source = source.replace(before, after)
        compile(source, str(path), "exec")
        updates[path] = source
    shutil.copyfile(Path(__file__).with_name("heritage_places.py"), root / "heritage_places.py")
    for path, source in updates.items():
        path.write_text(source)


if __name__ == "__main__":
    install()
