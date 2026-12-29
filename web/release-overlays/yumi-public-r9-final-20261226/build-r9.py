from pathlib import Path, PurePosixPath
import hashlib, json, re, base64, zipfile, sys

stage = Path(__file__).resolve().parent
sha = lambda d: hashlib.sha256(d).hexdigest()
base = stage.parent / 'yumi-next-ux-quality-20261226-v4' / 'Yumi-web-ux-quality-v4-STAGED.zip'
assert sha(base.read_bytes()) == '1a87438c2cb6cea31168385258bc3092a5b3fb913c31eb39d18bb0f53bbc8204'
with zipfile.ZipFile(base) as z:
    assert len(set(z.namelist())) == len(z.namelist()) == 654
    files = {}
    for n in z.namelist():
        p = PurePosixPath(n)
        assert not p.is_absolute() and '..' not in p.parts and '\\' not in n
        files[n] = z.read(n)
before = files.copy()
aliases = {}
patches = {}
manifests = {}


def add(n, data, oldsha, newsha):
    assert sha(files[n]) == oldsha and sha(data) == newsha
    old = n.rsplit('/', 1)[-1]
    new = old.split('-', 1)[0] + '-' + newsha[:16] + '.js'
    path = n.rsplit('/', 1)[0] + '/' + new
    assert path not in files
    files[path] = data
    aliases[old.encode()] = new.encode()
    patches[n] = {'before_sha256': oldsha, 'new_path': path, 'after_sha256': newsha}


def guarded_course_copy(r, d):
    assert sha(d) == r['afterSha256']
    n = r['relativePath']
    text = d.decode('utf8')
    vi = "Đổi khóa vẫn giữ XP và bài đã xong; lịch ôn từ có thể thay đổi."
    en = "Changing course keeps XP and completed lessons; your vocabulary review schedule may change."
    if n.endswith('/profile/page-a29d438569825ab9.js'):
        a = "Muốn học theo hướng khác? Chọn khóa học và mục tiêu phù hợp. Tiến độ đã lưu của bạn được giữ nguyên."
        b = "Want to study a different course? Choose one and a suitable goal. Your recorded progress stays saved."
        assert text.count(a) == text.count(b) == 1
        text = text.replace(a, vi, 1).replace(b, en, 1)
    elif n.endswith('/onboarding/page-f2e7a8b541accbb2.js'):
        a = '},e.id))})]}),(0,n.jsxs)("label",{className:"field",children:[(0,n.jsx)("span",{children:p("goal")})'
        b = (
            '},e.id))})]}),e.active_course_id&&(0,n.jsx)("p",{className:"small muted",children:s==="vi"?'
            + json.dumps(vi, ensure_ascii=False)
            + ':'
            + json.dumps(en, ensure_ascii=False)
            + '}),(0,n.jsxs)("label",{className:"field",children:[(0,n.jsx)("span",{children:p("goal")})'
        )
        assert text.count(a) == 1
        text = text.replace(a, b, 1)
    out = text.encode('utf8')
    if out != d:
        manifests.setdefault('course_switch_copy', {})[n] = {
            'verified_guard_source_sha256': sha(d),
            'copy_adjusted_sha256': sha(out),
        }
    return out


q = stage / 'write-guard'
m = (q / 'write-guard-delta.json').read_bytes()
assert sha(m) == 'd599e2c26d374b7b76647787dda58e7ff1280a79cad2e890dd975c3165df1d21'
receipt = (q / 'guard-probe-receipt-fixed.json').read_bytes()
assert sha(receipt) == '577ea7b25f874b7dddc88b73500551901726f87109cf05480c70c1990cb20b99'
manifests['write_guard'] = {'delta_sha256': sha(m), 'browser_sha256': sha(receipt)}
for r in json.loads(m)['changes']:
    n = r['relativePath']
    d = (q / r['patchedPath']).read_bytes()
    assert len(d) == r['bytes']
    d = guarded_course_copy(r, d)
    add(n, d, r['beforeSha256'], sha(d))
# The caller supplies the focus and locale manifest and its expected digest.
assert len(sys.argv) >= 3, 'require reviewed independent shared focus/locale manifest and SHA'
p = Path(sys.argv[1]).resolve()
raw = p.read_bytes()
assert sha(raw) == sys.argv[2]
m = json.loads(raw)
manifests['focus_locale'] = {'delta_sha256': sha(raw)}
# Older manifests store candidate files by basename. Newer ones can specify a relative path.
old = m['old_path']
candidate = m['candidate_path']
new = m['new_sha256']
data = (p.parent / 'overlay' / PurePosixPath(candidate).name).read_bytes()
add(old, data, m['old_sha256'], new)
if len(sys.argv) > 3:
    assert len(sys.argv) == 5
    extra = Path(sys.argv[3]).resolve()
    raw = extra.read_bytes()
    assert sha(raw) == sys.argv[4]
    er = (extra.parent / 'extra-probe-receipt-fixed.json').read_bytes()
    assert sha(er) == '903f1df2d8e15d560ceacaadc32e31c72b9748836fe0833e759e0b833d01009a'
    manifests['extra_guard'] = {'delta_sha256': sha(raw), 'browser_sha256': sha(er)}
    for r in json.loads(raw)['changes']:
        d = (extra.parent / r['patchedPath']).read_bytes()
        assert len(d) == r['bytes']
        d = guarded_course_copy(r, d)
        add(r['relativePath'], d, r['beforeSha256'], sha(d))
# Keep the previous runtime and its chunks available for cached pages.
for n, d in before.items():
    if n.endswith('.js'):
        assert not any(a in d for a in aliases), (n,)
refs = []
pins = {}
header = files['_headers']
script = re.compile(rb'<script\b[^>]*>(.*?)</script>', re.S)


def update(d):
    for old, new in aliases.items():
        d = d.replace(old, new)
    return d


for n, d in before.items():
    if not n.endswith(('.html', '.txt')):
        continue
    new = update(d)
    if d == new:
        continue
    files[n] = new
    refs.append(n)
    if n.endswith('.html'):
        for m0 in script.finditer(d):
            old = m0.group(1)
            new = update(old)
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
assert all(not any(a in d for a in aliases) for n, d in files.items() if n.endswith(('.html', '.txt')))
assert files['_worker.js'] == before['_worker.js']
assert all(
    files[n] == d
    for n, d in before.items()
    if n.startswith(('wordbank-static/', 'wordbank-data/', 'yumi-invite-assets/', 'features-static/'))
)
assert len(files) == 654 + len(patches)
fixture = stage / 'pages-fixture'
assert not fixture.exists()
fixture.mkdir()
for n, d in files.items():
    f = fixture.joinpath(*PurePosixPath(n).parts)
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_bytes(d)
archive = stage / 'Yumi-web-R9-UX-QUALITY-STAGED.zip'
with zipfile.ZipFile(archive, 'x', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for n, d in sorted(files.items()):
        i = zipfile.ZipInfo(n, date_time=(2026, 12, 26, 0, 0, 0))
        i.compress_type = zipfile.ZIP_DEFLATED
        i.external_attr = 0o100644 << 16
        z.writestr(i, d, compresslevel=9)
receipt = {
    'status': 'STAGED_ONLY_NOT_DEPLOYED',
    'base_v4_sha256': sha(base.read_bytes()),
    'zip_sha256': sha(archive.read_bytes()),
    'zip_bytes': archive.stat().st_size,
    'candidate_files': len(files),
    'patched_chunks': patches,
    'independent_manifests': manifests,
    'changed_reference_files': len(refs),
    'inline_csp_hash_replacements': len(pins),
    'worker_unchanged': True,
    'wordbank_data_unchanged': 118,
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
                'patched_chunks',
            ]
        },
        indent=2,
    )
)
