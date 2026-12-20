"""Embed the licensed model buffers and JPEG maps in standalone binary glTFs."""
import json
import struct
from pathlib import Path
from argparse import ArgumentParser

ART = Path(__file__).resolve().parents[1] / 'data/art'


def chunk(data, kind, fill):
    data += fill * (-len(data) % 4)
    return struct.pack('<I4s', len(data), kind) + data


def pack(folder, name):
    path = folder / name
    meta = json.loads((path / (name + '.gltf')).read_text())
    buffer, = meta['buffers']
    data = bytearray((path / buffer.pop('uri')).read_bytes())
    for im in meta['images']:
        image = (path / im.pop('uri')).read_bytes()
        data.extend(b'\x00' * (-len(data) % 4))
        im['bufferView'] = len(meta['bufferViews'])
        meta['bufferViews'].append(dict(buffer=0, byteOffset=len(data), byteLength=len(image)))
        data.extend(image)
    buffer['byteLength'] = len(data)
    js = chunk(json.dumps(meta, separators=(',', ':')).encode(), b'JSON', b' ')
    binary = chunk(bytes(data), b'BIN\0', b'\0')
    header = struct.pack('<4sII', b'glTF', 2, 12 + len(js) + len(binary))
    (ART / (name + '.glb')).write_bytes(header + js + binary)


if __name__ == '__main__':
    args = ArgumentParser(description=__doc__)
    args.add_argument('models', type=Path, help='Folder containing fern_02 and shrub_02')
    root = args.parse_args().models
    for plant in ['fern_02', 'shrub_02']:
        pack(root, plant)
