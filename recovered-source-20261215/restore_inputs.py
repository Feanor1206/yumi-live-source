"""Restore the lesson files and grading fixtures from the December 15 archive."""
import hashlib
import json
from pathlib import Path
import sys
import tarfile

import zstandard

root = Path(__file__).resolve().parents[1]
manifest = json.loads((root / "manifests/recovered-source-20261215.json").read_text(encoding="utf8"))
wanted = {"frontend/src/features/learn/grammar-guide.ts", "frontend/src/mocks/sample-import.json"}
expected = {x["path"]: x["sha256"] for x in manifest["withheld"] if x["path"] in wanted}
expected.update({
    "contracts/fixtures/sample-import.json": "13d7d315385cfa160f68b705d69e2793b4e23922637df0f718d1d1a156e445b0",
    "contracts/fixtures/grading-cases.json": "2724c8f44b557cf61c9ce24ddf1a9f1a13a6ab27d6206dc4d7fbb2127f5acda8",
})
wanted.update(expected)
archive = Path(sys.argv[1])
with archive.open("rb") as raw:
    if hashlib.file_digest(raw, "sha256").hexdigest() != manifest["archive"]["sha256"]:
        sys.exit("Unexpected archive digest")
    raw.seek(0)
    with zstandard.ZstdDecompressor().stream_reader(raw) as stream, tarfile.open(fileobj=stream, mode="r|") as tar:
        for entry in tar:
            name = entry.name.removeprefix("BIslama/")
            if name not in wanted or not entry.isfile():
                continue
            data = tar.extractfile(entry).read()
            dest = root / "recovered-source-20261215" / name
            if hashlib.sha256(data).hexdigest() != expected[name] or dest.resolve() != dest:
                sys.exit(f"Invalid member or destination: {name}")
            if dest.exists():
                if dest.read_bytes() != data:
                    sys.exit(f"Preserving modified file: {dest}")
            else:
                dest.parent.mkdir(parents=True, exist_ok=True)
                with dest.open("xb") as out:
                    out.write(data)
            wanted.remove(name)
            if not wanted:
                break
if wanted:
    sys.exit(f"Missing inputs: {sorted(wanted)}")
print("Verified the lesson files and grading fixtures")
