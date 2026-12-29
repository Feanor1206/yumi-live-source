from pathlib import Path
from urllib.parse import unquote, urlsplit
import zipfile, hashlib, json, re, base64

r = Path(__file__).resolve().parent
m = json.loads((r / 'manifest.json').read_bytes())
sha = lambda d: hashlib.sha256(d).hexdigest()
archive = r / 'Yumi-directional-ui-R11-QUALITY-CANDIDATE.zip'
assert sha(archive.read_bytes()) == m['zip_sha256']
with zipfile.ZipFile(archive) as z:
    files = {n: z.read(n) for n in z.namelist()}
base = (
    r.parent
    / 'yumi-session-start-idempotent-candidate-20261226-v4'
    / 'Yumi-session-start-idempotent-FRONTEND-CANDIDATE.zip'
)
assert sha(base.read_bytes()) == m['base_R11_sha256']
with zipfile.ZipFile(base) as z:
    before = {n: z.read(n) for n in z.namelist()}
assert set(before) <= set(files) and len(set(files) - set(before)) == 2
assert {n for n in before if before[n] != files[n]} == set(m['changes'])
for n, x in m['changes'].items():
    assert sha(before[n]) == x['before'] and sha(files[n]) == x['after']
for n, d in files.items():
    assert (r / 'candidate' / n).read_bytes() == d


def header_policies(data):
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


h = header_policies(files['_headers'])
b = header_policies(before['_headers'])
assert set(h) == set(b)
strip_hash = lambda s: re.sub(rb"'sha256-[A-Za-z0-9+/=]+'", b"'DIGEST'", s)
assert all(strip_hash(h[k]) == strip_hash(b[k]) for k in h)
asset_refs = 0
inline = 0
for n, d in files.items():
    if not n.endswith('.html'):
        continue
    route = '/' + n[:-5]
    for token in re.findall(rb'<(?:script|link|img)\b[^>]*?\b(?:src|href)="([^"]+)"', d):
        t = unquote(token.decode().split('?', 1)[0]).lstrip('/')
        if token.startswith((b'/',)) and t in files:
            asset_refs += 1
        elif token.startswith(b'/_next/') or token.startswith(b'/features-static/'):
            raise AssertionError((n, token))
    if route in h:
        for match in re.finditer(rb'<script\b([^>]*)>(.*?)</script>', d, re.S):
            if b'src=' in match.group(1) or not match.group(2):
                continue
            pin = base64.b64encode(hashlib.sha256(match.group(2)).digest())
            assert b"'sha256-" + pin + b"'" in h[route], (route, pin)
            inline += 1
assert asset_refs >= 942 and inline == 328, (asset_refs, inline)
assert files['_worker.js'] == before['_worker.js']
for n in before:
    if n.endswith('.js') or n.startswith(
        ('wordbank-static/', 'wordbank-data/', 'features-static/', 'yumi-invite-assets/')
    ):
        assert before[n] == files[n]
p = m['patched_chunks']
for old, v in p.items():
    assert sha(before[old]) == v['before_sha256'] and sha(files[v['new_path']]) == v['after_sha256']
oldreview = next(k for k in p if '/review/' in k)
newreview = p[oldreview]['new_path']
s = b'951019:(module,exports,require)'
assert before[oldreview].split(s, 1)[1] == files[newreview].split(s, 1)[1]
assert all(
    before[n] == files[n]
    for n in before
    if n.endswith('.html') and not n.endswith(('/words.html', '/review.html'))
)
receipt = {
    'status': 'PASS',
    'zip_sha256': m['zip_sha256'],
    'asset_refs': asset_refs,
    'inline_csp_hashes': inline,
    'unchanged_static_policies_except_exact_hashes': True,
    'all_670_old_paths_retained': True,
    'new_js_only': 2,
    'exact_R11_session_coordinator_unchanged': True,
    'worker_unchanged': True,
    'dictionary_data_perf_unchanged': True,
    'other_routes_html_unchanged': True,
}
(r / 'static-graph-receipt.json').write_text(json.dumps(receipt, indent=2) + '\n', encoding='utf8')
print(json.dumps(receipt))
