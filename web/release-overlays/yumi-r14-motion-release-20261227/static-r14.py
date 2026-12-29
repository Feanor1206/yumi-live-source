from pathlib import Path
from urllib.parse import unquote
import zipfile, hashlib, json, re, base64

r = Path(__file__).resolve().parent
m = json.loads((r / 'manifest.json').read_bytes())
sha = lambda d: hashlib.sha256(d).hexdigest()
zpath = r / 'Yumi-web-R14-MOTION-CANDIDATE.zip'
assert sha(zpath.read_bytes()) == m['zip_sha256']
with zipfile.ZipFile(zpath) as z:
    files = {n: z.read(n) for n in z.namelist()}
base = r.parent / 'yumi-r13-a11y-candidate-20261226' / 'Yumi-web-R13-A11Y-QUALITY-CANDIDATE.zip'
assert sha(base.read_bytes()) == m['base_R13_sha256']
with zipfile.ZipFile(base) as z:
    before = {n: z.read(n) for n in z.namelist()}
assert len(files) == 680 and set(before) <= set(files) and len(set(files) - set(before)) == 2
assert {n for n, d in before.items() if files[n] != d} == set(m['changes'])
for n, d in files.items():
    assert (r / 'candidate' / n).read_bytes() == d
assert all(
    files[n] == d
    for n, d in before.items()
    if n.endswith(('.js', '.css'))
    or n.startswith(('wordbank-static/', 'wordbank-data/', 'yumi-invite-assets/', 'features-static/'))
)
assert files['_worker.js'] == before['_worker.js']


def hp(data):
    h = {}
    for section in re.split(rb'\r?\n\r?\n', data):
        lines = section.splitlines()
        if not lines:
            continue
        for line in lines[1:]:
            if line.strip().startswith(b'Content-Security-Policy: '):
                h[lines[0].decode()] = line.strip().split(b': ', 1)[1]
                break
    return h


a = hp(files['_headers'])
b = hp(before['_headers'])
strip = lambda s: re.sub(rb"'sha256-[A-Za-z0-9+/=]+'", b"'DIGEST'", s)
assert set(a) == set(b) and all(strip(a[k]) == strip(b[k]) for k in a)
assets = inline = stylelinks = 0
newcss = m['new_motion_css']['path']
for n, d in files.items():
    if not n.endswith('.html'):
        continue
    route = '/' + n[:-5]
    for token in re.findall(rb'<(?:script|link|img)\b[^>]*?\b(?:src|href)="([^"]+)"', d):
        t = unquote(token.decode().split('?', 1)[0]).lstrip('/')
        if token.startswith(b'/') and t in files:
            assets += 1
            stylelinks += int(t == newcss)
        elif token.startswith((b'/_next/', b'/features-static/')):
            raise AssertionError((n, token))
    if route in a:
        for match in re.finditer(rb'<script\b([^>]*)>(.*?)</script>', d, re.S):
            if b'src=' in match.group(1) or not match.group(2):
                continue
            pin = base64.b64encode(hashlib.sha256(match.group(2)).digest())
            assert b"'sha256-" + pin + b"'" in a[route], (route, pin)
            inline += 1
        if newcss.encode() in d:
            assert re.search(rb"style-src[^;]*'self'", a[route]), route
assert assets == 1330 and inline == 328 and stylelinks == 48, (assets, inline, stylelinks)
p = m['new_shared_chunk']
old = before[p['old_path']].decode('utf8')
new = files[p['new_path']].decode('utf8')
helper = (r / 'route-motion.js').read_bytes().decode('utf-8-sig').replace('\r\n', '\n')
assert sha(helper.encode('utf8')) == m['route_motion_source_sha256']
# Reverse the patch to catch unrelated changes to the module.
orig = (
    new.replace(
        helper + '\nfunction R({children:e,allowGuests:n=!1}){',
        'function R({children:e,allowGuests:n=!1}){',
        1,
    )
    .replace(
        'K=(0,s.useCallback)(()=>L(!1),[]),uxMotionMain=(0,s.useRef)(null);(0,s.useLayoutEffect)(()=>uxRouteMotion(uxMotionMain.current,k,E),[k,E]);!function',
        'K=(0,s.useCallback)(()=>L(!1),[]);!function',
        1,
    )
    .replace(
        'id:"main-content",tabIndex:-1,ref:uxMotionMain,className:$?G?',
        'id:"main-content",tabIndex:-1,className:$?G?',
        1,
    )
)
assert orig == old
assert sha(files[newcss]) == m['new_motion_css']['sha256'] and not re.search(
    rb'@import|url\(', files[newcss]
)
out = {
    'status': 'PASS',
    'zip_sha256': m['zip_sha256'],
    'all_R13_678_paths_retained': True,
    'new_JS_and_CSS_only': 2,
    'all_existing_JS_CSS_corpus_Worker_exact': True,
    'shared_inverse_reconstruction_byte_exact': True,
    'asset_refs': assets,
    'inline_CSP_hashes': inline,
    'external_self_motion_stylesheet_links': stylelinks,
    'CSP_policy_exact_except_digest_replacements': True,
    'no_new_external_resource': True,
}
(r / 'static-graph-receipt.json').write_text(json.dumps(out, indent=2) + '\n', encoding='utf8')
print(json.dumps(out))
