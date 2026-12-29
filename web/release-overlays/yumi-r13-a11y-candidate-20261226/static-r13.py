from pathlib import Path
from urllib.parse import unquote
import zipfile, hashlib, json, re, base64

r = Path(__file__).resolve().parent
m = json.loads((r / 'manifest.json').read_bytes())
sha = lambda d: hashlib.sha256(d).hexdigest()
archive = r / 'Yumi-web-R13-A11Y-QUALITY-CANDIDATE.zip'
assert sha(archive.read_bytes()) == m['zip_sha256']
with zipfile.ZipFile(archive) as z:
    files = {n: z.read(n) for n in z.namelist()}
base = (
    r.parent
    / 'yumi-directional-ui-r12-final-20261226'
    / 'Yumi-web-R12-DIRECTIONAL-QUALITY-CANDIDATE.zip'
)
assert sha(base.read_bytes()) == m['base_R12_sha256']
with zipfile.ZipFile(base) as z:
    before = {n: z.read(n) for n in z.namelist()}
assert len(files) == 678 and set(before) <= set(files) and len(set(files) - set(before)) == 5
assert {n for n, d in before.items() if files[n] != d} == set(m['changes'])
for n, d in files.items():
    assert (r / 'candidate' / n).read_bytes() == d
for n, d in before.items():
    if n.endswith('.js') or n.startswith(
        ('features-static/', 'wordbank-static/', 'wordbank-data/', 'yumi-invite-assets/')
    ):
        assert files[n] == d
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
asset = inline = 0
for n, d in files.items():
    if not n.endswith('.html'):
        continue
    route = '/' + n[:-5]
    for token in re.findall(rb'<(?:script|link|img)\b[^>]*?\b(?:src|href)="([^"]+)"', d):
        t = unquote(token.decode().split('?', 1)[0]).lstrip('/')
        if token.startswith(b'/') and t in files:
            asset += 1
        elif token.startswith((b'/_next/', b'/features-static/')):
            raise AssertionError((n, token))
    if route in a:
        for match in re.finditer(rb'<script\b([^>]*)>(.*?)</script>', d, re.S):
            if b'src=' in match.group(1) or not match.group(2):
                continue
            pin = base64.b64encode(hashlib.sha256(match.group(2)).digest())
            assert b"'sha256-" + pin + b"'" in a[route], (route, pin)
            inline += 1
assert asset == 1282 and inline == 328
p = m['patched_chunks']
ui = b'function RecoveryPanel('
key = b'951019:(module,exports,require)'
core = 0
for old, x in p.items():
    d = files[x['new_path']]
    assert sha(before[old]) == x['before_sha256'] and sha(d) == x['after_sha256']
    if key in before[old]:
        assert before[old].split(key, 1)[1].split(ui, 1)[0] == d.split(key, 1)[1].split(ui, 1)[0]
        core += 1
assert core == 3
out = {
    'status': 'PASS',
    'zip_sha256': m['zip_sha256'],
    'resolved_asset_refs': asset,
    'inline_CSP_hashes': inline,
    'R12_673_paths_retained': True,
    'new_JS_chunks': 5,
    'existing_JS_and_data_exact': True,
    'all_3_session_coordinator_cores_exact': True,
    'Worker_unchanged': True,
    'CSP_policy_exact_except_digest_replacements': True,
}
(r / 'static-graph-receipt.json').write_text(json.dumps(out, indent=2) + '\n', encoding='utf8')
print(json.dumps(out))
