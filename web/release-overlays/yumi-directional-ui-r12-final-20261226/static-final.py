from pathlib import Path
from urllib.parse import unquote
import zipfile, hashlib, json, re, base64

r = Path(__file__).resolve().parent
m = json.loads((r / 'manifest.json').read_bytes())
sha = lambda d: hashlib.sha256(d).hexdigest()
archive = r / 'Yumi-web-R12-DIRECTIONAL-QUALITY-CANDIDATE.zip'
assert sha(archive.read_bytes()) == m['zip_sha256']
with zipfile.ZipFile(archive) as z:
    files = {n: z.read(n) for n in z.namelist()}
base = (
    r.parent
    / 'yumi-session-start-idempotent-candidate-20261226-v4'
    / 'Yumi-session-start-idempotent-FRONTEND-CANDIDATE.zip'
)
assert sha(base.read_bytes()) == m['R11_sha256']
with zipfile.ZipFile(base) as z:
    before = {n: z.read(n) for n in z.namelist()}
assert len(files) == 673 and set(before) <= set(files) and len(set(files) - set(before)) == 3
for n, d in files.items():
    assert (r / 'candidate' / n).read_bytes() == d
oldchanges = {n for n in before if before[n] != files[n]}
assert len(oldchanges) == 31 and all(
    n == '_headers'
    or n.startswith(
        ('en/words', 'vi/words', 'en/review', 'vi/review', 'en/play/recall', 'vi/play/recall')
    )
    for n in oldchanges
), oldchanges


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
assert all(
    files[n] == d
    for n, d in before.items()
    if n.endswith('.js')
    or n.startswith(('wordbank-static/', 'wordbank-data/', 'features-static/', 'yumi-invite-assets/'))
)
assert all(
    files[n] == d
    for n, d in before.items()
    if n.endswith('.html') and not n.endswith(('/words.html', '/review.html', '/play/recall.html'))
)
inter = r.parent / 'yumi-directional-ui-audit-20261226' / 'Yumi-directional-ui-R11-QUALITY-CANDIDATE.zip'
assert sha(inter.read_bytes()) == m['base_directional_sha256']
with zipfile.ZipFile(inter) as z:
    middle = {n: z.read(n) for n in z.namelist()}
assert (
    set(middle) <= set(files)
    and all(files[n] == d for n, d in middle.items() if n.endswith('.js'))
    and len(set(files) - set(middle)) == 1
)
assert {n for n, d in middle.items() if files[n] != d} == set(m['changes'])
receipt = {
    'status': 'PASS',
    'zip_sha256': m['zip_sha256'],
    'asset_refs': asset,
    'inline_csp_hashes': inline,
    'all_R11_670_paths_retained': True,
    'three_new_page_js_only': True,
    'R12_words_review_candidate_all_js_unchanged': True,
    'exact_worker_corpus_perf_and_session_coordinator_unchanged': True,
    'old_modified_files': len(oldchanges),
    'CSP_policy_except_exact_pins_unchanged': True,
}
(r / 'static-graph-receipt.json').write_text(json.dumps(receipt, indent=2) + '\n', encoding='utf8')
print(json.dumps(receipt))
