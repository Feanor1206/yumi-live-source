from pathlib import Path, PurePosixPath
import hashlib, json, re, base64, zipfile, subprocess, importlib.util

r = Path(__file__).resolve().parent
sha = lambda d: hashlib.sha256(d).hexdigest()
base = (
    r.parent
    / 'yumi-directional-ui-r12-final-20261226'
    / 'Yumi-web-R12-DIRECTIONAL-QUALITY-CANDIDATE.zip'
)
assert sha(base.read_bytes()) == '4fdd4d2523c7600c4a6224c15e4bf313f92425062b861d9d501cf195c09e451e'
with zipfile.ZipFile(base) as z:
    assert len(z.namelist()) == len(set(z.namelist())) == 673
    files = {}
    for n in z.namelist():
        p = PurePosixPath(n)
        assert not p.is_absolute() and '..' not in p.parts and chr(92) not in n
        files[n] = z.read(n)
before = files.copy()
aliases = {}
patches = {}
spec = importlib.util.spec_from_file_location('patch', r / 'patch-r13-a11y.py')
P = importlib.util.module_from_spec(spec)
spec.loader.exec_module(P)
learn = '_next/static/chunks/app/[locale]/(app)/learn/page-15d8f0d0ea0604ac.js'
dash = (
    before[learn]
    .replace(b'"aria-label":u("review"),"aria-describedby":j?h:void 0,', b'', 1)
    .replace(b'"aria-label":d("practiceTile"),"aria-describedby":b?p:void 0,', b'', 1)
)
assert sha(dash) == '6625aaec875a4943454581803114ac3d1b01364a7f8746abdf03ae157e2fc531'
assert sha(before[learn]) == '15d8f0d0ea0604ac8c4b3456e0b03840cfc3e6dbdb9a5a299d38294c2815936b'
assert dash == before[learn].replace(
    b'"aria-label":u("review"),"aria-describedby":j?h:void 0,', b'', 1
).replace(b'"aria-label":d("practiceTile"),"aria-describedby":b?p:void 0,', b'', 1)
rows = [
    ('_next/static/chunks/2382-eca8f1e63ec1cdc7.js', P.account),
    ('_next/static/chunks/app/[locale]/(app)/words/page-fd308c01ee338577.js', P.words),
    (
        '_next/static/chunks/app/[locale]/(app)/review/page-3606f3da41f5eebf.js',
        lambda t: P.recovery(P.review(t)),
    ),
    (learn, lambda t: P.recovery(dash.decode('utf8'))),
    ('_next/static/chunks/app/[locale]/(app)/lesson/open/page-0c7c19c0fc7b8098.js', P.recovery),
]
for n, fn in rows:
    d = fn(files[n].decode('utf8')).encode('utf8')
    old = n.rsplit('/', 1)[-1]
    prefix = old.rsplit('-', 1)[0]
    new = prefix + '-' + sha(d)[:16] + '.js'
    path = n.rsplit('/', 1)[0] + '/' + new
    assert path not in files
    files[path] = d
    aliases[old.encode()] = new.encode()
    patches[n] = {'before_sha256': sha(before[n]), 'new_path': path, 'after_sha256': sha(d)}
    # Everything before RecoveryPanel is shared session logic and must stay byte-identical.
    key = b'951019:(module,exports,require)'
    ui = b'function RecoveryPanel('
    if key in before[n]:
        a = before[n].split(key, 1)[1].split(ui, 1)[0]
        b = d.split(key, 1)[1].split(ui, 1)[0]
        assert a == b
for n, d in before.items():
    if n.endswith('.js'):
        assert files[n] == d and not any(a in d for a in aliases), n
headers = files['_headers']
refs = []
pins = {}
script = re.compile(rb'<script\b[^>]*>(.*?)</script>', re.S)


def remap(d):
    for a, b in aliases.items():
        d = d.replace(a, b)
    return d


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
            a = match.group(1)
            b = remap(a)
            if a == b:
                continue
            k = base64.b64encode(hashlib.sha256(a).digest())
            v = base64.b64encode(hashlib.sha256(b).digest())
            assert k not in pins or pins[k] == v
            pins[k] = v
for k, v in pins.items():
    assert headers.count(k) >= 1
    headers = headers.replace(k, v)
files['_headers'] = headers
assert len(files) == 678 and all(
    not any(a in d for a in aliases) for n, d in files.items() if n.endswith(('.html', '.txt'))
)
assert all(
    files[n] == d
    for n, d in before.items()
    if n.endswith('.js')
    or n.startswith(('wordbank-static/', 'wordbank-data/', 'features-static/', 'yumi-invite-assets/'))
)
assert files['_worker.js'] == before['_worker.js']
fixture = r / 'candidate'
assert not fixture.exists()
fixture.mkdir()
for n, d in files.items():
    f = fixture.joinpath(*PurePosixPath(n).parts)
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_bytes(d)
for v in patches.values():
    subprocess.run(['node', '--check', str(fixture / v['new_path'])], check=True)
archive = r / 'Yumi-web-R13-A11Y-QUALITY-CANDIDATE.zip'
with zipfile.ZipFile(archive, 'x', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for n, d in sorted(files.items()):
        i = zipfile.ZipInfo(n, date_time=(2026, 12, 26, 0, 0, 0))
        i.compress_type = zipfile.ZIP_DEFLATED
        i.external_attr = 0o100644 << 16
        z.writestr(i, d, compresslevel=9)
receipt = {
    'status': 'ISOLATED_R13_A11Y_CANDIDATE_NOT_DEPLOYED',
    'base_R12_sha256': sha(base.read_bytes()),
    'zip_sha256': sha(archive.read_bytes()),
    'zip_bytes': archive.stat().st_size,
    'candidate_files': len(files),
    'patched_chunks': patches,
    'dashboard_native_only_sha256': sha(dash),
    'refs': len(refs),
    'inline_CSP_pins': len(pins),
    'all_R12_existing_js_data_workers_unchanged': True,
    'session_coordinator_core_before_RecoveryPanel_exact': True,
    'changes': {
        n: {'before': sha(before[n]), 'after': sha(d)}
        for n, d in files.items()
        if n in before and d != before[n]
    },
}
(r / 'manifest.json').write_text(json.dumps(receipt, indent=2) + '\n', encoding='utf8')
print(json.dumps({k: v for k, v in receipt.items() if k != 'changes'}, indent=2))
