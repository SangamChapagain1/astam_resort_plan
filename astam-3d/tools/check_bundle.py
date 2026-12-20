"""Confirm the deliverable has no missing module, binary or local stylesheet."""
import base64
import json
from pathlib import Path
import re
import struct
import sys

sys.dont_write_bytecode = True
from pack_preview import ROOT, MODULES, bundle_module, mime

doc = (ROOT / 'Astam Resort 3D.html').read_text()
assert (ROOT / 'styles.css').read_text() in doc
assert '<script type="module" src=' not in doc and '<link rel="stylesheet"' not in doc
bundle = json.loads(doc.split('<script type="importmap">', 1)[1].split('</script>', 1)[0])['imports']
assert set(bundle) == {'astam/' + name for name in MODULES}
for name in MODULES:
    assert bundle['astam/' + name] == bundle_module(name), name
entries = re.findall(r'<script type="application/octet-stream" id="asset-([^"]+)" data-mime="([^"]+)">([^<]+)</script>', doc)
known = {p.relative_to(ROOT / 'data').as_posix() for p in (ROOT / 'data').rglob('*')
         if p.is_file() and not p.name.startswith('.')}
assert len(known) == len(entries)
assert known == {name for name, _, _ in entries}
for name, filetype, encoded in entries:
    data = base64.b64decode(encoded, validate=True)
    assert filetype == mime(name) and data == (ROOT / 'data' / name).read_bytes(), name
    if name.endswith('.glb'):
        magic, version, size, n = struct.unpack_from('<4sIII', data)
        assert magic == b'glTF' and version == 2 and size == len(data)
        model = json.loads(data[20:20+n])
        # Geometry-only GLBs share the viewer's materials and have no images array.
        assert model.get('buffers'), name
        for elem in [*model['buffers'], *model.get('images', [])]:
            assert 'uri' not in elem or elem['uri'].startswith('data:'), name
print(f'Embedded and verified {len(bundle)} modules, {len(entries)} data files, and the stylesheet.')
