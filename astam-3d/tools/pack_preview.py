"""Package the local Astam scene as one browser-openable HTML file."""

from base64 import b64encode
import json
import mimetypes
from pathlib import Path
import posixpath
import re

ROOT = Path(__file__).resolve().parents[1]
MODULES = tuple(path.relative_to(ROOT).as_posix()
                for directory in ("vendor", "src")
                for path in sorted((ROOT / directory).rglob("*.js")))
MIME = {".hdr": "application/octet-stream", ".glb": "model/gltf-binary", ".mp3": "audio/mpeg"}


def mime(name):
    return MIME.get(Path(name).suffix) or mimetypes.guess_type(name)[0] or "application/octet-stream"


def as_base64(data):
    return b64encode(data).decode("ascii")


def bundle_module(relative_path):
    source = (ROOT / relative_path).read_text()

    def rewrite_import(match):
        target = posixpath.normpath(posixpath.join(posixpath.dirname(relative_path), match[2]))
        if target not in MODULES:
            raise ValueError(f"Unknown module {target} imported from {relative_path}")
        return f'from {match[1]}astam/{target}{match[1]}'

    source = re.sub(r"""\bfrom\s*(['"])(\.\.?/[^'"]+\.js)\1""", rewrite_import, source)
    return "data:text/javascript;base64," + as_base64(source.encode())


def main():
    style = (ROOT / "styles.css").read_text()
    metadata = json.loads((ROOT / "data/world.json").read_text())
    assets = ["world.json", "neighborhood.json", "parcel-plan.svg", *(grid["file"] for grid in metadata["grids"])]
    assets.extend(grid["mask"] for grid in metadata["grids"] if grid.get("mask"))
    assets.extend("art/" + path.name for path in sorted((ROOT / "data/art").iterdir())
                  if path.is_file() and not path.name.startswith("."))
    data_tags = [
        f'<script type="application/octet-stream" id="asset-{name}" data-mime="{mime(name)}">'
        f'{as_base64((ROOT / "data" / name).read_bytes())}</script>'
        for name in assets
    ]
    import_map = json.dumps({"imports": {f"astam/{path}": bundle_module(path) for path in MODULES}})
    license_notice = "\n\n".join(
        label + "\n" + (ROOT / "vendor" / path).read_text()
        for label, path in (("Three.js", "LICENSE"), ("EZ Tree", "ez-tree/LICENSE"),
                            ("Microsoft Rocketbox", "LICENSE-Rocketbox.txt"))
    )
    html = (ROOT / "index.html").read_text()
    html = html.replace('<link rel="stylesheet" href="./styles.css">', f"<style>{style}</style>")
    html = html.replace('<script type="module" src="./src/main.js"></script>', "\n".join([
        *data_tags,
        f"<script type=\"importmap\">{import_map}</script>",
        '<script type="module">import "astam/src/main.js";</script>',
        f"<!-- Bundled software and model licenses\n{license_notice}\n-->",
    ]))
    if "asset-art/walker.glb" not in html or "astam/src/main.js" not in html:
        raise ValueError("The HTML template no longer matches the packer")
    output = ROOT / "Astam Resort 3D.html"
    output.write_text(html)
    print(output)


if __name__ == "__main__":
    main()
