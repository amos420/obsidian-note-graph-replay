"""Build a repeatable plugin archive. Only explicitly named artifacts are packaged."""
from hashlib import sha256
from json import loads
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

root = Path(__file__).resolve().parents[1] / "dist"
manifest = loads((root / "manifest.json").read_text(encoding="utf8"))
names = ["LICENSE", "NOTICE.txt", "main.js", "manifest.json", "styles.css"]
archive = root / f"{manifest['id']}-{manifest['version']}.zip"
with ZipFile(archive, "w") as package:
    for name in names:
        info = ZipInfo(manifest["id"] + "/" + name)
        info.create_system = 3
        info.external_attr = 0o100644 << 16
        package.writestr(info, (root / name).read_bytes(), compress_type=ZIP_DEFLATED)
with ZipFile(archive) as package:
    assert package.testzip() is None
    assert package.namelist() == [manifest["id"] + "/" + n for n in names]
    for n in names:
        assert package.read(manifest["id"] + "/" + n) == (root / n).read_bytes()
with (root / "SHA256SUMS").open("w", encoding="ascii", newline="\n") as stream:
    for name in names + [archive.name]:
        stream.write(sha256((root / name).read_bytes()).hexdigest() + "  " + name + "\n")
print(archive.name)
