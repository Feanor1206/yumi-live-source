from pathlib import Path, PurePosixPath
import hashlib, json, re, zipfile

R = Path(__file__).resolve().parent
BASE = R.parent / 'yumi-r15-mobile-polish-final-20261227' / 'Yumi-web-R15-MOBILE-POLISH-CANDIDATE.zip'
EXPECTED = '8acf48a5a0d11de8ae85def93f8a8e9b445ed571a684874782770df2cf06fa69'
sha = lambda b: hashlib.sha256(b).hexdigest()
assert sha(BASE.read_bytes()) == EXPECTED
with zipfile.ZipFile(BASE) as z:
    assert len(z.namelist()) == len(set(z.namelist())) == 681
    before = {}
    for n in z.namelist():
        p = PurePosixPath(n)
        assert p.parts and not p.is_absolute() and '..' not in p.parts and '\\' not in n
        before[n] = z.read(n)
css = (R / 'sticky-focus-r16.css').read_bytes()
assert b'@import' not in css and b'url(' not in css and b'javascript:' not in css
name = 'features-static/sticky-focus-r16-' + sha(css)[:16] + '.css'
assert name not in before
pin = b'<link rel="stylesheet" href="/features-static/mobile-polish-r15-147bdef3ffd1df28.css">'
link = ('<link rel="stylesheet" href="/' + name + '">').encode()
files = before.copy()
standalone = {'vi/wordbank.html', 'en/wordbank.html', 'vi/videos.html', 'en/videos.html'}
changes = []
for n, d in before.items():
    if not n.endswith('.html') or b'837196c0ccc5b0d5.css' not in d:
        continue
    assert n not in standalone
    assert d.count(pin) == 1 and d.count(b'</head>') == 1 and link not in d
    new = d.replace(pin, pin + link, 1)
    assert new.replace(link, b'', 1) == d
    # Changing an inline script would invalidate its CSP hash.
    scripts = re.compile(rb'<script\b[^>]*>(.*?)</script>', re.S)
    assert scripts.findall(new) == scripts.findall(d)
    files[n] = new
    changes.append(n)
assert len(changes) == 44, (len(changes), changes)
files[name] = css
assert len(files) == 682
assert set(files) - set(before) == {name}
assert {n for n in before if files[n] != before[n]} == set(changes)
assert all(
    files[n] == d
    for n, d in before.items()
    if n.endswith(('.js', '.css', '.txt'))
    or n.startswith(('wordbank-static/', 'wordbank-data/', 'features-static/', 'yumi-invite-assets/'))
)
assert files['_headers'] == before['_headers'] and files['_worker.js'] == before['_worker.js']
assert all(files[n] == before[n] for n in standalone)
fixture = R / 'candidate'
assert not fixture.exists()
fixture.mkdir()
for n, d in files.items():
    p = fixture.joinpath(*PurePosixPath(n).parts)
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_bytes(d)
archive = R / 'Yumi-web-R16-STICKY-FOCUS-CANDIDATE.zip'
with zipfile.ZipFile(archive, 'x', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for n, d in sorted(files.items()):
        info = zipfile.ZipInfo(n, date_time=(2026, 12, 27, 0, 0, 0))
        info.compress_type = zipfile.ZIP_DEFLATED
        info.external_attr = 0o100644 << 16
        z.writestr(info, d, compresslevel=9)
with zipfile.ZipFile(archive) as z:
    assert len(z.namelist()) == len(set(z.namelist())) == 682
    assert all(z.read(n) == d for n, d in files.items())
manifest = {
    'schema': 'yumi.r16.static.sticky-focus.v1',
    'status': 'ISOLATED_CANDIDATE_NOT_DEPLOYED',
    'base_R15_sha256': EXPECTED,
    'zip_sha256': sha(archive.read_bytes()),
    'zip_bytes': archive.stat().st_size,
    'candidate_files': len(files),
    'new_css': {'path': name, 'sha256': sha(css), 'bytes': len(css)},
    'added_css_links': len(changes),
    'changed_html': {n: {'before': sha(before[n]), 'after': sha(files[n])} for n in sorted(changes)},
    'byte_exact_R15_files': len(before) - len(changes),
    'all_existing_JS_CSS_RSC_Worker_headers_corpus_exact': True,
    'external_network_or_auth_changes': False,
    'production_action': False,
}
(R / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8')
print(json.dumps({k: v for k, v in manifest.items() if k != 'changed_html'}, indent=2))
