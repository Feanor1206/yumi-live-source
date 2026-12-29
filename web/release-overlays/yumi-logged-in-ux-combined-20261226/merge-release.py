from pathlib import Path, PurePosixPath
import zipfile, hashlib, json, re, base64, sys

stage = Path(__file__).resolve().parent
sha = lambda d: hashlib.sha256(d).hexdigest()
base = (
    stage.parent
    / 'public-username-signup-20261226-v2'
    / 'Yumi-web-public-username-r6-lock-v2-STAGED.zip'
)
r7 = stage.parent / 'public-username-signup-20261226-r7-ux' / 'Yumi-web-public-username-r7-ux-STAGED.zip'
r8 = stage.parent / 'public-username-signup-20261226-r8-dictionary' / 'Yumi-web-r8-dictionary-STAGED.zip'
sec = stage.parent / 'reference-shell-ux-20261226-sec62'


def zipfiles(f, pin):
    assert sha(f.read_bytes()) == pin, f
    with zipfile.ZipFile(f) as z:
        assert len(set(z.namelist())) == len(z.namelist())
        out = {}
        for n in z.namelist():
            q = PurePosixPath(n)
            assert not q.is_absolute() and '..' not in q.parts and '\\' not in n
            out[n] = z.read(n)
        return out


before = zipfiles(base, 'c98ebf8596a818934fd2e624bc9718ca6e9c322e80827174ed71d295ebd9d928')
assert len(before) == 635
files = before.copy()
lanes = {}
for tag, f, pin, delta, added in [
    ('r7', r7, '2efc5243c173b386e25910052124fda6cbe047bb30fc1fc4df124b5b22d40584', 2, 1),
    ('r8', r8, '8e632e655f148e7bdb35225bbf2f962bcad6f7e8f176a13115997b547d4bd70b', 11, 1),
]:
    candidate = zipfiles(f, pin)
    assert set(before) <= set(candidate)
    changed = [n for n in before if candidate[n] != before[n]]
    new = [n for n in candidate if n not in before]
    assert len(changed) == delta and len(new) == added
    for n in changed:
        assert files[n] == before[n]
        files[n] = candidate[n]
    for n in new:
        assert n not in files
        files[n] = candidate[n]
    lanes[tag] = {'zip_sha256': pin, 'modified': changed, 'added': new}
manifest = (sec / 'manifest.json').read_bytes()
assert sha(manifest) == '34952e8fce1a034970ee82856191e1bf6fdb6eaa0ea7e578be0cb70eb304be62'
for r in json.loads(manifest)['files']:
    n = r['path']
    prior = files.get(n)
    assert (sha(prior) if prior is not None else None) == r['before_sha256']
    d = (sec / 'overlay' / n).read_bytes()
    assert sha(d) == r['after_sha256']
    files[n] = d
lanes['standalone'] = {'manifest_sha256': sha(manifest)}
script_pattern = re.compile(rb'<script\b([^>]*)>(.*?)</script>', re.S)


def patch_chunk(chunk, replacements):
    orig = files[chunk]
    t = orig.decode('utf8')
    for a, b in replacements:
        assert t.count(a) == 1, (chunk, a, t.count(a))
        t = t.replace(a, b, 1)
    updated = t.encode('utf8')
    oldname = chunk.rsplit('/', 1)[-1]
    name = 'page-' + sha(updated)[:16] + '.js'
    new = chunk.rsplit('/', 1)[0] + '/' + name
    assert new not in files
    files[new] = updated
    oldb = oldname.encode()
    newb = name.encode()
    header = files['_headers']
    refs = []
    pins = []
    for n, data in list(files.items()):
        if n.endswith(('.html', '.txt')) and oldb in data:
            files[n] = data.replace(oldb, newb)
            refs.append(n)
            if n.endswith('.html'):
                for m in script_pattern.finditer(data):
                    inline = m.group(2)
                    if oldb in inline:
                        oldhash = base64.b64encode(hashlib.sha256(inline).digest())
                        newhash = base64.b64encode(hashlib.sha256(inline.replace(oldb, newb)).digest())
                        assert header.count(oldhash) == 1 and newhash not in header
                        header = header.replace(oldhash, newhash, 1)
                        pins.append(n)
    assert len(refs) == 10 and len(pins) == 2, (chunk, refs, pins)
    files['_headers'] = header
    return {
        'new_chunk': new,
        'sha256': sha(updated),
        'old_chunk_retained': chunk,
        'refs': refs,
        'csp_repin': pins,
    }


profile = '_next/static/chunks/app/[locale]/(app)/profile/page-50a5770c07cb469a.js'
profile_d = patch_chunk(
    profile,
    [
        ('f=s(29473),j=s(41529);function w(', 'f=s(29473),j=s(41529),uxLocale=s(28366);function w('),
        (
            'function b({user:e}){let a=(0,r.c)("study")',
            'function b({user:e}){let uxLang=(0,uxLocale.Ym)(),a=(0,r.c)("study")',
        ),
        (
            'className:"muted small profile-email",children:e.email',
            'className:"muted small profile-email",children:[e.email.includes("@")?"Email: ":uxLang==="vi"?"Tên đăng nhập: ":"Username: ",e.email]',
        ),
        (
            '(0,t.jsx)(N,{}),o.isError&&',
            '(0,t.jsx)(N,{}),(0,t.jsxs)("div",{className:"stack",children:[(0,t.jsx)("p",{className:"small muted",children:uxLang==="vi"?"Muốn học theo hướng khác? Chọn khóa học và mục tiêu phù hợp. Tiến độ đã lưu của bạn được giữ nguyên.":"Want to study a different course? Choose one and a suitable goal. Your recorded progress stays saved."}),(0,t.jsx)("div",{children:(0,t.jsx)(d.N_,{href:"/onboarding",prefetch:!1,className:"concept-action-chip",children:uxLang==="vi"?"Đổi khóa học":"Change course"})})]}),o.isError&&',
        ),
    ],
)
words = '_next/static/chunks/app/[locale]/(app)/words/page-3de7ff97c8908ce7.js'
words_d = patch_chunk(
    words,
    [
        ('g=n(98009),x=n(34762);let b=', 'g=n(98009),x=n(34762),uxLocale=n(28366);let b='),
        (
            'function w(){let e=(0,s.c)("study")',
            'function w(){let uxLang=(0,uxLocale.Ym)(),e=(0,s.c)("study")',
        ),
        (
            'children:[(0,r.jsxs)("div",{className:"panel words-controls"',
            'children:[(0,r.jsx)("p",{className:"small muted",children:uxLang==="vi"?"Các phần trăm là ước tính khả năng nhớ hiện tại (FSRS), không phải tỷ lệ trả lời đúng. Hay nhầm đánh dấu những từ gặp khó khăn lặp lại.":"Percentages estimate current recall probability (FSRS), not answer accuracy. Often confused flags words with repeated difficulty."}),(0,r.jsxs)("div",{className:"panel words-controls"',
        ),
        (
            's.isLeech&&(0,r.jsx)("li",{className:"chip chip-leech",children:e("leechBadge")}),s.isMature&&',
            's.isLeech&&(0,r.jsx)("li",{className:"chip chip-leech",children:e("leechBadge")}),s.isDue&&(0,r.jsx)("li",{className:"chip chip-weak",children:uxLang==="vi"?"Đến hạn ôn":"Review due"}),s.isMature&&',
        ),
    ],
)
lanes['profile_words'] = {'profile': profile_d, 'words': words_d}
# Link the responsive stylesheet separately to preserve inline script hashes.
css = 'features-static/learning-mobile-ux-v1.css'
data = (sec / 'learning-mobile-ux-v1.css').read_bytes()
pin = 'a1c63fb038ba338b5cf7a54fc660ac1a8d1d20d694b6c10457ac02f3914a501a'
assert sha(data) == pin and css not in files
files[css] = data
link = b'<link rel="stylesheet" href="/features-static/learning-mobile-ux-v1.css">'
mobile_pages = [n for n, d in before.items() if n.endswith('.html') and b'837196c0ccc5b0d5.css' in d]
assert len(mobile_pages) == 44, len(mobile_pages)
for n in mobile_pages:
    assert files[n].count(b'</head>') == 1 and link not in files[n]
    files[n] = files[n].replace(b'</head>', link + b'</head>')
lanes['responsive'] = {'pages': mobile_pages, 'css': css, 'sha256': pin}
assert files['_worker.js'] == before['_worker.js']
assert all(
    files[n] == d for n, d in before.items() if n.startswith(('wordbank-static/', 'wordbank-data/'))
)
for n, data in files.items():
    if n.endswith('.html') and n in before and data != before[n]:
        # Standalone pages have no inline scripts. Next pages need a matching CSP hash for each one.
        route = '/' + n.removesuffix('.html')
        route = route.removesuffix('/index')
        h = next(
            (
                b
                for b in re.split(rb'\r?\n\r?\n', files['_headers'])
                if b.splitlines()[0].decode('ascii', errors='ignore') == route
            ),
            None,
        )
        if h:
            for m in script_pattern.finditer(data):
                if m.group(2).strip():
                    assert base64.b64encode(hashlib.sha256(m.group(2)).digest()) in h, (
                        n,
                        m.group(2)[:40],
                    )
fixture = stage / 'pages-fixture'
assert not fixture.exists()
fixture.mkdir()
for n, data in files.items():
    f = fixture.joinpath(*PurePosixPath(n).parts)
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_bytes(data)
archive = stage / 'Yumi-web-logged-in-UX-COMBINED-STAGED.zip'
with zipfile.ZipFile(archive, 'x', compresslevel=9, compression=zipfile.ZIP_DEFLATED) as z:
    for n, data in sorted(files.items()):
        i = zipfile.ZipInfo(n, date_time=(2026, 12, 26, 0, 0, 0))
        i.compress_type = zipfile.ZIP_DEFLATED
        i.external_attr = 0o100644 << 16
        z.writestr(i, data, compresslevel=9)
manifest = {
    'status': 'STAGED_ONLY_NOT_DEPLOYED',
    'base_sha256': sha(base.read_bytes()),
    'zip_sha256': sha(archive.read_bytes()),
    'zip_bytes': archive.stat().st_size,
    'base_files': len(before),
    'candidate_files': len(files),
    'unchanged_files': sum(n in before and files[n] == d for n, d in before.items()),
    'changed': {
        n: {'before': sha(before[n]), 'after': sha(d)}
        for n, d in files.items()
        if n in before and d != before[n]
    },
    'added': {n: sha(d) for n, d in files.items() if n not in before},
    'wordbank_assets_unchanged': sum(
        n.startswith(('wordbank-static/', 'wordbank-data/')) for n in before
    ),
    'worker_unchanged': True,
    'lanes': lanes,
}
(stage / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf8')
print(
    json.dumps(
        {
            k: manifest[k]
            for k in (
                'status',
                'zip_sha256',
                'zip_bytes',
                'candidate_files',
                'unchanged_files',
                'wordbank_assets_unchanged',
            )
        },
        indent=2,
    )
)
print('profile', profile_d['new_chunk'], 'words', words_d['new_chunk'])
