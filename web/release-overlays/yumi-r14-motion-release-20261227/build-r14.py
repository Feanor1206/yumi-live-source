from pathlib import Path, PurePosixPath
import hashlib, json, re, base64, zipfile, subprocess

r = Path(__file__).resolve().parent
sha = lambda d: hashlib.sha256(d).hexdigest()
base = r.parent / 'yumi-r13-a11y-candidate-20261226' / 'Yumi-web-R13-A11Y-QUALITY-CANDIDATE.zip'
assert sha(base.read_bytes()) == '685529fbd8f8c66b14111f5bdacb3cb59ba806c545b34c5f31e4a482e2ed2258'
with zipfile.ZipFile(base) as z:
    assert len(z.namelist()) == len(set(z.namelist())) == 678
    files = {}
    for n in z.namelist():
        p = PurePosixPath(n)
        assert not p.is_absolute() and '..' not in p.parts and chr(92) not in n
        files[n] = z.read(n)
before = files.copy()
old = '_next/static/chunks/2382-f12a8e8ce62171d5.js'
assert sha(before[old]) == 'f12a8e8ce62171d514650b1e8e71888fdb88aa8db18603533d49671329d60e17'
t = before[old].decode('utf8')
helper = (r / 'route-motion.js').read_bytes().decode('utf-8-sig').replace('\r\n', '\n')
css = (
    (r / 'learning-motion-r14.css').read_bytes().decode('utf-8-sig').replace('\r\n', '\n').encode('utf8')
)


def ex(a, b):
    global t
    assert t.count(a) == 1, (a[:100], t.count(a))
    t = t.replace(a, b, 1)


ex('function R({children:e,allowGuests:n=!1}){', helper + '\nfunction R({children:e,allowGuests:n=!1}){')
ex(
    'K=(0,s.useCallback)(()=>L(!1),[]);!function',
    'K=(0,s.useCallback)(()=>L(!1),[]),uxMotionMain=(0,s.useRef)(null);(0,s.useLayoutEffect)(()=>uxRouteMotion(uxMotionMain.current,k,E),[k,E]);!function',
)
ex(
    'id:"main-content",tabIndex:-1,className:$?G?',
    'id:"main-content",tabIndex:-1,ref:uxMotionMain,className:$?G?',
)
d = t.encode('utf8')
new = '2382-' + sha(d)[:16] + '.js'
newpath = '_next/static/chunks/' + new
csspath = 'features-static/learning-motion-r14-' + sha(css)[:16] + '.css'
assert newpath not in files and csspath not in files
files[newpath] = d
files[csspath] = css
oldname = old.rsplit('/', 1)[-1].encode()
newname = new.encode()
for n, d0 in before.items():
    if n.endswith('.js'):
        assert oldname not in d0 and files[n] == d0


def remap(d):
    return d.replace(oldname, newname)


refs = []
csslinks = []
pins = {}
script = re.compile(rb'<script\b[^>]*>(.*?)</script>', re.S)
link = ('<link rel="stylesheet" href="/' + csspath + '">').encode()
for n, d0 in before.items():
    if not n.endswith(('.html', '.txt')):
        continue
    d1 = remap(d0)
    if d1 != d0:
        refs.append(n)
    if n.endswith('.html'):
        # Change the Next HTML and four reference pages. Leave the corpus and RSC stylesheets alone.
        if b'837196c0ccc5b0d5.css' in d0 or n in {
            'vi/wordbank.html',
            'en/wordbank.html',
            'vi/videos.html',
            'en/videos.html',
        }:
            assert d1.count(b'</head>') == 1 and link not in d1
            d1 = d1.replace(b'</head>', link + b'</head>', 1)
            csslinks.append(n)
        for match in script.finditer(d0):
            a = match.group(1)
            b = remap(a)
            if a != b:
                k = base64.b64encode(hashlib.sha256(a).digest())
                v = base64.b64encode(hashlib.sha256(b).digest())
                assert k not in pins or pins[k] == v
                pins[k] = v
    files[n] = d1
header = before['_headers']
for k, v in pins.items():
    assert header.count(k) >= 1
    header = header.replace(k, v)
files['_headers'] = header
assert len(refs) == 190 and len(pins) == 36, (len(refs), len(pins))
assert len(files) == 680 and all(
    oldname not in d for n, d in files.items() if n.endswith(('.html', '.txt'))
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
subprocess.run(['node', '--check', str(fixture / newpath)], check=True)
archive = r / 'Yumi-web-R14-MOTION-CANDIDATE.zip'
with zipfile.ZipFile(archive, 'x', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for n, d in sorted(files.items()):
        i = zipfile.ZipInfo(n, date_time=(2026, 12, 27, 0, 0, 0))
        i.compress_type = zipfile.ZIP_DEFLATED
        i.external_attr = 0o100644 << 16
        z.writestr(i, d, compresslevel=9)
m = {
    'status': 'ISOLATED_R14_MOTION_CANDIDATE_NOT_DEPLOYED',
    'base_R13_sha256': sha(base.read_bytes()),
    'zip_sha256': sha(archive.read_bytes()),
    'zip_bytes': archive.stat().st_size,
    'candidate_files': len(files),
    'new_shared_chunk': {
        'old_path': old,
        'before_sha256': sha(before[old]),
        'new_path': newpath,
        'after_sha256': sha(files[newpath]),
    },
    'new_motion_css': {'path': csspath, 'sha256': sha(css), 'bytes': len(css)},
    'route_motion_source_sha256': sha(helper.encode('utf8')),
    'updated_js_refs': len(refs),
    'inline_csp_replacements': len(pins),
    'motion_stylesheet_HTML_links': len(csslinks),
    'all_R13_JS_CSS_data_Worker_retained_byte_exact': True,
    'new_data_or_network_logic': False,
    'changes': {
        n: {'before': sha(before[n]), 'after': sha(d)}
        for n, d in files.items()
        if n in before and d != before[n]
    },
}
(r / 'manifest.json').write_text(json.dumps(m, indent=2) + '\n', encoding='utf8')
print(json.dumps({k: v for k, v in m.items() if k != 'changes'}, indent=2))
