from pathlib import Path, PurePosixPath
import hashlib, json, re, base64, zipfile, html, urllib.parse

stage = Path(__file__).resolve().parent
sha = lambda b: hashlib.sha256(b).hexdigest()
base = stage.parent / 'yumi-public-r10-tight-20261226' / 'Yumi-web-R10-TIGHT-STAGED.zip'
base_hash = '9208b2d2abdbd9cf8ce2aea1986d4251335d0abf9239c40bc7077f462d041b86'
assert sha(base.read_bytes()) == base_hash
with zipfile.ZipFile(base) as z:
    names = z.namelist()
    assert len(names) == len(set(names)) == 665
    files = {}
    for n in names:
        p = PurePosixPath(n)
        assert not p.is_absolute() and '..' not in p.parts and '\\' not in n
        files[n] = z.read(n)
before = files.copy()
patches = {}
aliases = {}
oldjs = '_next/static/chunks/app/[locale]/(public)/dictionary/page-b991d99199dd3b40.js'
assert sha(files[oldjs]) == 'b991d99199dd3b40d0d9bdb0d9c4bf45f8fd6704d8b279adb20f2406d5174488'
js = (stage / 'dictionary-opt-yield-retry.js').read_bytes()
assert sha(js) == 'e361a485c86a3254a65e80d62a66429db4c47788dc109e3527028f2cd94ead6a'
newjs = oldjs.rsplit('/', 1)[0] + '/page-' + sha(js)[:16] + '.js'
oldcss = 'features-static/learning-mobile-ux-v1.css'
cssdelta = (stage / 'reference-loading-reserve.css').read_bytes()
assert sha(files[oldcss]) == 'a1c63fb038ba338b5cf7a54fc660ac1a8d1d20d694b6c10457ac02f3914a501a'
assert sha(cssdelta) == '01a2e2d149cea3e15c0a948d5a25217889f07fcb60801360f434d4d57f5af8b0'
css = files[oldcss] + b'\n' + cssdelta
newcss = 'features-static/learning-mobile-ux-perf-' + sha(css)[:16] + '.css'
for old, new, data in [(oldjs, newjs, js), (oldcss, newcss, css)]:
    assert new not in files
    files[new] = data
    a = PurePosixPath(old).name.encode()
    b = PurePosixPath(new).name.encode()
    aliases[a] = b
    patches[old] = {'before_sha256': sha(files[old]), 'new_path': new, 'after_sha256': sha(data)}
# Keep old assets available for cached HTML and server component responses.
for n, d in before.items():
    if n.endswith(('.js', '.css')):
        assert not any(a in d for a in aliases), (n,)


def remap(d):
    for a, b in aliases.items():
        d = d.replace(a, b)
    return d


header = files['_headers']
refs = []
pins = {}
script = re.compile(rb'<script\b[^>]*>(.*?)</script>', re.S)
for n, d in before.items():
    if not n.endswith(('.html', '.txt')):
        continue
    changed = remap(d)
    if changed == d:
        continue
    files[n] = changed
    refs.append(n)
    if n.endswith('.html'):
        for match in script.finditer(d):
            old = match.group(1)
            new = remap(old)
            if old == new:
                continue
            a = base64.b64encode(hashlib.sha256(old).digest())
            b = base64.b64encode(hashlib.sha256(new).digest())
            assert a not in pins or pins[a] == b
            pins[a] = b
for a, b in pins.items():
    assert header.count(a) >= 1
    header = header.replace(a, b)
# Only the new stylesheet has a content hash in its filename.
header += (
    '\n/'
    + newcss
    + '\n  ! Cache-Control\n  Cache-Control: public, max-age=31536000, immutable, no-transform\n'
).encode()
files['_headers'] = header
assert not any(a in d for n, d in files.items() if n.endswith(('.html', '.txt')) for a in aliases)
assert files['_worker.js'] == before['_worker.js']
assert all(
    files[n] == d
    for n, d in before.items()
    if n.startswith(
        (
            'wordbank-static/',
            'wordbank-data/',
            'yumi-invite-assets/',
            'features-static/',
            '_next/static/',
        )
    )
)
assert len(files) == 667
changed = {
    n: {'before': sha(before[n]), 'after': sha(d)}
    for n, d in files.items()
    if n in before and d != before[n]
}
assert set(changed).issubset(set(refs) | {'_headers'})
asset_count = 0
inline_count = 0
htext = files['_headers'].decode('utf8')
headers_by_route = {}
for block in htext.split('\n\n'):
    lines = block.strip().splitlines()
    if lines and lines[0].startswith('/'):
        headers_by_route[lines[0]] = block
for n, d in files.items():
    if not n.endswith('.html'):
        continue
    if not (n.startswith('vi') or n.startswith('en')):
        continue
    route = '/' + n[:-5]
    for match in re.finditer(rb'(?:src|href)="([^"]+)"', d):
        url = html.unescape(match.group(1).decode('utf8'))
        u = urllib.parse.urlsplit(url)
        if (
            u.scheme
            or u.netloc
            or not u.path.startswith(
                (
                    '/_next/static/',
                    '/features-static/',
                    '/wordbank-static/',
                    '/fonts/',
                    '/images/',
                    '/yumi-invite-assets/',
                )
            )
        ):
            continue
        f = urllib.parse.unquote(u.path).lstrip('/')
        assert f in files, (n, f)
        asset_count += 1
    hblock = headers_by_route.get(route)
    if hblock:
        for x in script.finditer(d):
            body = x.group(1)
            if not body:
                continue
            digest = base64.b64encode(hashlib.sha256(body).digest()).decode()
            assert digest in hblock, (n, digest)
            inline_count += 1
assert any(newjs.encode().split(b'/')[-1] in files[n] for n in refs if n.endswith('.html'))
assert any(newcss.encode().split(b'/')[-1] in files[n] for n in refs if n.endswith('.html'))
fixture = stage / 'pages-fixture'
assert not fixture.exists()
fixture.mkdir()
for n, d in files.items():
    f = fixture.joinpath(*PurePosixPath(n).parts)
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_bytes(d)
archive = stage / 'Yumi-web-PERF-R10-STAGED.zip'
with zipfile.ZipFile(archive, 'x', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for n, d in sorted(files.items()):
        i = zipfile.ZipInfo(n, date_time=(2026, 12, 26, 0, 0, 0))
        i.compress_type = zipfile.ZIP_DEFLATED
        i.external_attr = 0o100644 << 16
        z.writestr(i, d, compresslevel=9)
receipt = {
    'status': 'STAGED_ONLY_NOT_DEPLOYED',
    'base_r10_sha256': base_hash,
    'zip_sha256': sha(archive.read_bytes()),
    'zip_bytes': archive.stat().st_size,
    'candidate_files': len(files),
    'patches': patches,
    'css_loading_delta_sha256': sha(cssdelta),
    'changed_reference_files': len(refs),
    'inline_csp_hash_replacements': len(pins),
    'inline_csp_verified': inline_count,
    'asset_refs_verified': asset_count,
    'worker_unchanged': True,
    'wordbank_data_unchanged': True,
    'old_immutable_assets_preserved': True,
    'server_idempotent_endpoint_not_changed': True,
    'changes': changed,
}
(stage / 'manifest.json').write_text(json.dumps(receipt, indent=2) + '\n', encoding='utf8')
print(
    json.dumps(
        {
            k: receipt[k]
            for k in [
                'status',
                'zip_sha256',
                'zip_bytes',
                'candidate_files',
                'patches',
                'changed_reference_files',
                'inline_csp_hash_replacements',
                'inline_csp_verified',
                'asset_refs_verified',
            ]
        },
        indent=2,
    )
)
