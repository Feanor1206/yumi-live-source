from pathlib import Path, PurePosixPath
import hashlib, json, re, base64, zipfile, sys

stage = Path(__file__).resolve().parent
sha = lambda d: hashlib.sha256(d).hexdigest()
base = stage.parent / 'yumi-public-r9-final-20261226' / 'Yumi-web-R9-UX-QUALITY-STAGED.zip'
assert sha(base.read_bytes()) == '0211c690d1d9af41af72cfc4637b2f235de2179975e55393e56c63d40887f6bc'
with zipfile.ZipFile(base) as z:
    assert len(set(z.namelist())) == len(z.namelist()) == 660
    files = {}
    for n in z.namelist():
        p = PurePosixPath(n)
        assert not p.is_absolute() and '..' not in p.parts and '\\' not in n
        files[n] = z.read(n)
before = files.copy()
aliases = {}
patches = {}
provenance = {}


def add_direct(n, data, oldsha, newsha):
    assert sha(files[n]) == oldsha and sha(data) == newsha
    old = n.rsplit('/', 1)[-1]
    new = old.split('-', 1)[0] + '-' + newsha[:16] + '.js'
    path = n.rsplit('/', 1)[0] + '/' + new
    assert path not in files
    files[path] = data
    aliases[old.encode()] = new.encode()
    patches[n] = {'before_sha256': oldsha, 'new_path': path, 'after_sha256': newsha}


notebook = stage.parent / 'notebook-file-input-a11y-20261226-sec62'
raw = (notebook / 'manifest.json').read_bytes()
assert sha(raw) == '50daec7d9f6b75f0d4dcac65622bbd10801c518136ec43a75b8641625682b453'
m = json.loads(raw)
assert (
    m['old_path'] == '_next/static/chunks/2158.a52689986d695d15.js'
    and sha(files[m['old_path']])
    == m['old_sha256']
    == '3f37019e1f6632fb5861fd1e5c792a9a95c623b8e1bd35c42856321fb0655182'
)
n = m['candidate_path']
d = (notebook / 'overlay' / PurePosixPath(n).name).read_bytes()
assert (
    sha(d) == m['new_sha256'] == 'f72f2a05668dea30849365e28aed3d8f4e669980cfd4467c0fb9daa109a7215e'
    and len(d) == m['bytes']
    and n not in files
)
files[n] = d
patches[m['old_path']] = {
    'before_sha256': m['old_sha256'],
    'new_path': n,
    'after_sha256': m['new_sha256'],
    'dynamic': True,
}
receipt = sha((notebook / 'notebook-a11y-receipt.json').read_bytes())
assert receipt == 'c055e814d9058b7ddc08a7dcdfabc1dd8791e3825fa4682c87095bf22b7ca74a'
provenance['notebook'] = {'manifest_sha256': sha(raw), 'fixture_receipt_sha256': receipt}
# Update the active R9 runtime. Cached pages still need the old one.
runtime = '_next/static/chunks/webpack-e5f91bc854d1aee3.js'
assert sha(files[runtime]) == 'e5f91bc854d1aee32c63090d1676330b0545ecdc89ee7d4747cfe9b15a8de16a'
old = b'2158:"a52689986d695d15"'
new = b'2158:"f72f2a05668dea30"'
assert files[runtime].count(old) == 1
d = files[runtime].replace(old, new, 1)
add_direct(runtime, d, sha(files[runtime]), sha(d))
# The optional locale patch covers the three active copies of the module.
if len(sys.argv) > 1:
    assert len(sys.argv) == 3
    locale = Path(sys.argv[1]).resolve()
    raw = locale.read_bytes()
    assert sha(raw) == sys.argv[2]
    m = json.loads(raw)
    # Accept both manifest formats used by Sec62.
    changes = m.get('changes', m.get('files'))
    assert isinstance(changes, list) and len(changes) == 3
    expected = {
        '_next/static/chunks/2382-7cb0a062fafb325d.js',
        '_next/static/chunks/app/[locale]/(public)/page-847fd2c77908df59.js',
        '_next/static/chunks/app/[locale]/(public)/login/page-b5eedd3d0b038699.js',
    }
    seen = set()
    for c in changes:
        n = c.get('old_path', c.get('relativePath', c.get('path')))
        assert n in expected and n not in seen
        seen.add(n)
        oldsha = c.get('old_sha256', c.get('beforeSha256', c.get('before_sha256')))
        newsha = c.get('new_sha256', c.get('afterSha256', c.get('after_sha256')))
        candidate = c.get('candidate_path', c.get('patchedPath', c.get('overlay_path')))
        assert candidate
        f = locale.parent / candidate
        if not f.is_file():
            f = locale.parent / 'overlay' / PurePosixPath(candidate).name
        d = f.read_bytes()
        add_direct(n, d, oldsha, newsha)
    assert seen == expected
    rr = sha((locale.parent / 'threecopy-locale-receipt.json').read_bytes())
    lr = sha((locale.parent / 'threecopy-login-entry-receipt.json').read_bytes())
    assert (
        rr == '34ff567e247343052bde90664c450f53987ed0f64279388fb0184d522fca00bb'
        and lr == 'a4756febf848fcb2aef2cd273c09993d64b5ed78fb45c3e8e6b475896c55b70e'
    )
    provenance['locale'] = {
        'manifest_sha256': sha(raw),
        'module_copies': 3,
        'locale_receipt_sha256': rr,
        'login_entry_receipt_sha256': lr,
    }
# Check that no runtime map still refers to a chunk we are about to rename.
for n, d in before.items():
    if n.endswith('.js'):
        assert not any(a in d for a in aliases), (n,)
refs = []
pins = {}
header = files['_headers']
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
files['_headers'] = header
assert not any(a in d for n, d in files.items() if n.endswith(('.html', '.txt')) for a in aliases)
assert files['_worker.js'] == before['_worker.js']
assert all(
    files[n] == d
    for n, d in before.items()
    if n.startswith(('wordbank-static/', 'wordbank-data/', 'yumi-invite-assets/', 'features-static/'))
)
assert len(files) == 660 + len(patches)
fixture = stage / 'pages-fixture'
assert not fixture.exists()
fixture.mkdir()
for n, d in files.items():
    f = fixture.joinpath(*PurePosixPath(n).parts)
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_bytes(d)
archive = stage / 'Yumi-web-R10-TIGHT-STAGED.zip'
with zipfile.ZipFile(archive, 'x', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for n, d in sorted(files.items()):
        i = zipfile.ZipInfo(n, date_time=(2026, 12, 26, 0, 0, 0))
        i.compress_type = zipfile.ZIP_DEFLATED
        i.external_attr = 0o100644 << 16
        z.writestr(i, d, compresslevel=9)
receipt = {
    'status': 'STAGED_ONLY_NOT_DEPLOYED',
    'base_r9_sha256': sha(base.read_bytes()),
    'zip_sha256': sha(archive.read_bytes()),
    'zip_bytes': archive.stat().st_size,
    'candidate_files': len(files),
    'patched_chunks': patches,
    'independent_manifests': provenance,
    'changed_reference_files': len(refs),
    'inline_csp_hash_replacements': len(pins),
    'worker_unchanged': True,
    'wordbank_data_unchanged': 118,
    'locale_included': 'locale' in provenance,
    'changes': {
        n: {'before': sha(before[n]), 'after': sha(d)}
        for n, d in files.items()
        if n in before and d != before[n]
    },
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
                'changed_reference_files',
                'inline_csp_hash_replacements',
                'locale_included',
                'patched_chunks',
            ]
        },
        indent=2,
    )
)
