from pathlib import Path, PurePosixPath
import hashlib, json, re, base64, zipfile, importlib.util

stage = Path(__file__).resolve().parent
sha = lambda d: hashlib.sha256(d).hexdigest()
base = stage.parent / 'yumi-public-perf-r10-20261226' / 'Yumi-web-PERF-R10-STAGED.zip'
assert sha(base.read_bytes()) == '66271ce7fa3285bb7bd2adf279d5a4bf2ea83193d11f938463daa9038966ceb2'
assert (
    sha((base.parent / 'manifest.json').read_bytes())
    == '44b1a095b16a8196a0ee78351da036a04f1b083eb56d92717ef21dd4aed07b85'
)
with zipfile.ZipFile(base) as z:
    assert len(set(z.namelist())) == len(z.namelist()) == 667
    files = {}
    for n in z.namelist():
        p = PurePosixPath(n)
        assert not p.is_absolute() and '..' not in p.parts and '\\' not in n
        files[n] = z.read(n)
before = files.copy()
aliases = {}
patches = {}
module_spec = importlib.util.spec_from_file_location('patch_pages', stage / 'patch-pages.py')
m = importlib.util.module_from_spec(module_spec)
module_spec.loader.exec_module(m)
helper = (stage / 'session-start-coordinator.js').read_text(encoding='utf8')
unit = json.loads((stage / 'session-intent-unit-receipt.json').read_bytes())
assert (
    unit['status'] == 'PASS'
    and len(unit['cases']) == 22
    and unit['sourceSha256'] == sha(helper.encode('utf8'))
)
for n, fn in [
    ('_next/static/chunks/app/[locale]/(app)/learn/page-1746ea32d975730c.js', m.dashboard),
    ('_next/static/chunks/app/[locale]/(app)/review/page-17da20ce278091ca.js', m.review),
    ('_next/static/chunks/app/[locale]/(app)/lesson/open/page-70c5a9c2c5e348ab.js', m.lesson),
]:
    d = m.inject(fn(files[n].decode('utf8')), helper).encode('utf8')
    old = n.rsplit('/', 1)[-1]
    new = 'page-' + sha(d)[:16] + '.js'
    path = n.rsplit('/', 1)[0] + '/' + new
    assert path not in files
    files[path] = d
    aliases[old.encode()] = new.encode()
    patches[n] = {'before_sha256': sha(files[n]), 'new_path': path, 'after_sha256': sha(d)}
# Older bundles still contain the original POST handler. The three patched actions must never call it.
assert (
    b'usePinnedLessonResume'
    not in files[
        patches['_next/static/chunks/app/[locale]/(app)/lesson/open/page-70c5a9c2c5e348ab.js'][
            'new_path'
        ]
    ]
)
assert all(
    b'951019:(module,exports,require)' in files[x['new_path']]
    and b'uxStart.useStart(' in files[x['new_path']]
    for x in patches.values()
)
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
assert len(refs) == 30 and len(pins) == 6, (len(refs), len(pins))
assert all(not any(a in d for a in aliases) for n, d in files.items() if n.endswith(('.html', '.txt')))
worker = stage.parent / 'yumi-session-idempotency-workers-20261226'
assert (
    sha((worker / 'manifest.json').read_bytes())
    == 'b425d124c024d5f199f0009dfcb9bd0b36a58ad0ab86a71f46caa16fec875e30'
)
assert (
    sha((worker / 'receipt.json').read_bytes())
    == 'd4934a19619541479f400487a2b56dbdc7ae9c44b95c4be69dece10aeb8208ba'
)
old_worker = before['_worker.js']
new_worker = (worker / 'pages-worker.mjs').read_bytes()
assert (
    sha(old_worker) == 'd9167071592a75ccb982a9347ef63a00ff5b225e0ff6ae8c6d1d68aa9337f493'
    and sha(new_worker) == 'f35a8b9a5c07bb19e583bd0e6e70390b4b2fbcfeb93c099bcc64a3cf5d1e6b69'
)
needle = b"  literal('POST','session','/sessions','bearer'),\n"
assert old_worker.count(needle) == 1 and new_worker == old_worker.replace(
    needle, needle + b"  literal('POST','session','/sessions/idempotent','bearer'),\n", 1
)
files['_worker.js'] = new_worker
assert all(
    files[n] == d
    for n, d in before.items()
    if n.startswith(('wordbank-static/', 'wordbank-data/', 'features-static/', 'yumi-invite-assets/'))
)
assert len(files) == 670
fixture = stage / 'pages-fixture'
assert not fixture.exists()
fixture.mkdir()
for n, d in files.items():
    f = fixture.joinpath(*PurePosixPath(n).parts)
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_bytes(d)
archive = stage / 'Yumi-session-start-idempotent-FRONTEND-CANDIDATE.zip'
with zipfile.ZipFile(archive, 'x', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for n, d in sorted(files.items()):
        i = zipfile.ZipInfo(n, date_time=(2026, 12, 26, 0, 0, 0))
        i.compress_type = zipfile.ZIP_DEFLATED
        i.external_attr = 0o100644 << 16
        z.writestr(i, d, compresslevel=9)
receipt = {
    'status': 'ISOLATED_FRONTEND_ONLY_BACKEND_REQUIRED_NOT_DEPLOYED',
    'base_perf_r10_sha256': sha(base.read_bytes()),
    'base_original_r10_sha256': '9208b2d2abdbd9cf8ce2aea1986d4251335d0abf9239c40bc7077f462d041b86',
    'performance_delta_preserved': True,
    'zip_sha256': sha(archive.read_bytes()),
    'zip_bytes': archive.stat().st_size,
    'candidate_files': len(files),
    'patched_chunks': patches,
    'coordinator_sha256': sha(helper.encode('utf8')),
    'unit_receipt_sha256': sha((stage / 'session-intent-unit-receipt.json').read_bytes()),
    'changed_reference_files': len(refs),
    'inline_csp_hash_replacements': len(pins),
    'pages_worker_exact_literal_only': True,
    'pages_worker_sha256': sha(new_worker),
    'private_worker_candidate_sha256': '73261f114dd7bfd4c54eb65019332abc4a13da9a74b0d622868312d8f745e05b',
    'worker_synthetic_receipt_sha256': sha((worker / 'receipt.json').read_bytes()),
    'wordbank_unchanged': 118,
    'route_contract': 'POST /api/session/v1/sessions/idempotent only, JSON client_nonce UUIDv4, canonical DTO; no legacy fallback',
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
                'patched_chunks',
                'changed_reference_files',
                'inline_csp_hash_replacements',
            ]
        },
        indent=2,
    )
)
