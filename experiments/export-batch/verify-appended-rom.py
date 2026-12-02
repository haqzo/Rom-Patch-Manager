"""Independently read a four-choice BW export using ndspy 4.2.0 and local files."""
import argparse
import hashlib
import json
import mmap
import struct
from pathlib import Path

from ndspy import fnt, narc, rom

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("source", type=Path)
parser.add_argument("output", type=Path)
args = parser.parse_args()
before = rom.NintendoDSRom.fromFile(str(args.source))
after = rom.NintendoDSRom.fromFile(str(args.output))
assert before.idCode == after.idCode and before.version == after.version
assert before.arm9 == after.arm9 and before.arm7 == after.arm7
assert fnt.save(before.filenames) == fnt.save(after.filenames)
assert len(before.files) == len(after.files) == 484
changed = {"a/0/7/5": {49}, "a/0/1/1": set(range(34)), "a/1/1/5": {25, 58, 66, 103, 107, 111}}
expected_ids = {before.filenames.idOf(path) for path in changed}
assert {i for i, (a, b) in enumerate(zip(before.files, after.files)) if a != b} == expected_ids
for path, indices in changed.items():
    first = narc.NARC(before.getFileByName(path))
    second = narc.NARC(after.getFileByName(path))
    assert len(first.files) == len(second.files)
    assert fnt.save(first.filenames) == fnt.save(second.filenames)
    assert {i for i, (a, b) in enumerate(zip(first.files, second.files)) if a != b} == indices, path

def u32(data, offset):
    return struct.unpack_from("<I", data, offset)[0]

with args.source.open("rb") as source, args.output.open("rb") as output:
    with mmap.mmap(source.fileno(), 0, access=mmap.ACCESS_READ) as original, mmap.mmap(output.fileno(), 0, access=mmap.ACCESS_READ) as result:
        fat = u32(original, 0x48)
        assert fat == u32(result, 0x48)
        changed_ranges = [(0x14, 0x15), (0x80, 0x84), (0x15E, 0x160), (0x210, 0x214)]
        for path in changed:
            entry = fat + before.filenames.idOf(path) * 8
            start, end = struct.unpack_from("<II", original, entry)
            start_new, end_new = struct.unpack_from("<II", result, entry)
            changed_ranges.append((entry, entry + 8))
            if start != start_new:
                assert start_new >= len(original)
                assert start_new % 512 == 0
            else:
                assert end_new <= end
                changed_ranges.append((start, end))
        cursor = 0
        for start, end in sorted(changed_ranges):
            assert original[cursor:start] == result[cursor:start]
            cursor = end
        assert original[cursor:] == result[cursor:len(original)]
        assert len(original) < len(result) <= 128 * 1024 * (2 ** after.deviceCapacity)
        assert u32(result, 0x80) == u32(result, 0x210)
        assert len(result) - u32(result, 0x210) < 512
        print(json.dumps({"game": after.idCode.decode(), "revision": after.version,
                          "capacity": after.deviceCapacity, "bytes": len(result),
                          "sha256": hashlib.sha256(result).hexdigest(),
                          "unrelated_files": len(before.files) - len(changed), "parser": "ndspy 4.2.0"}))
