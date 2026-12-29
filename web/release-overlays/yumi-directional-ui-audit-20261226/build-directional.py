from pathlib import Path, PurePosixPath
import hashlib, json, re, base64, zipfile, subprocess

stage = Path(__file__).resolve().parent
sha = lambda d: hashlib.sha256(d).hexdigest()


def j(s):
    return json.dumps(s, ensure_ascii=True)


def bilingual(vi, en, locale='uxLang'):
    return '(' + locale + '==="vi"?' + j(vi) + ':' + j(en) + ')'


base = (
    stage.parent
    / 'yumi-session-start-idempotent-candidate-20261226-v4'
    / 'Yumi-session-start-idempotent-FRONTEND-CANDIDATE.zip'
)
assert sha(base.read_bytes()) == '9422daab8993d1fd759c37ec060724c5ce166f2b654a667ac6451c8bf8bc76a6'
with zipfile.ZipFile(base) as z:
    assert len(z.namelist()) == len(set(z.namelist())) == 670
    files = {}
    for n in z.namelist():
        p = PurePosixPath(n)
        assert not p.is_absolute() and '..' not in p.parts and chr(92) not in n
        files[n] = z.read(n)
before = files.copy()
aliases = {}
patches = {}


def exact(t, a, b):
    assert t.count(a) == 1, (a[:150], t.count(a))
    return t.replace(a, b, 1)


def comp(n):
    return f'(0,r.jsx)({j("p")},{{className:"small muted",children:{n}}})'


def words(t):
    assert sha(t.encode('utf8')) == '4405b27a09ac3bba' + sha(t.encode('utf8'))[16:]
    t = exact(
        t,
        'M=(0,c.vM)(D,j),A=',
        'M=(0,c.vM)(D,j),uxStats=(0,c.Z1)(D),uxPending=!!(uxStats.data&&!uxStats.isError&&uxStats.data.memory_scope==="directional"&&Number.isSafeInteger(uxStats.data.pending_concepts)&&uxStats.data.pending_concepts>0),A=',
    )
    # The local sprint can include words outside the selected mastery group.
    t = exact(t, 'children:e("drillThese")', 'children:e("recallSprintCta")')
    anchor = 'D?(0,r.jsxs)(r.Fragment,{children:['
    note = (
        'uxPending&&(0,r.jsxs)("div",{className:"panel stack","data-yumi-directional-pending":"",children:[(0,r.jsx)("p",{className:"small muted",children:uxLang==="vi"?`Có ${uxStats.data.pending_concepts} mục từ có ít nhất một kỹ năng cần hiệu chỉnh lịch ôn chiều này. Ôn lại bài đã hoàn thành trong khóa này.`:`For ${uxStats.data.pending_concepts} entries, at least one skill needs recalibration in this direction. Revisit a completed lesson in this course.`}),(0,r.jsx)("div",{children:(0,r.jsx)(l.N_,{href:"/learn",prefetch:!1,className:"concept-action-chip",children:'
        + bilingual('Xem các bài học', 'See course lessons')
        + '})})]})'
    )
    statsErr = (
        'uxStats.isError&&(0,r.jsxs)("div",{className:"panel stack","data-yumi-pending-unavailable":"",children:[(0,r.jsx)("p",{className:"small muted",children:'
        + bilingual(
            'Chưa tải được thông tin lịch ôn của khóa này. Sổ từ bên dưới vẫn dùng dữ liệu đã tải được.',
            'Review status for this course is unavailable. The notebook below still uses the available word data.',
        )
        + '}),(0,r.jsx)("div",{children:(0,r.jsx)(h.$,{variant:"secondary",onClick:()=>void uxStats.refetch(),children:'
        + bilingual('Tải lại thông tin ôn', 'Retry review status')
        + '})})]})'
    )
    t = exact(t, anchor, anchor + note + ',' + statsErr + ',')
    control = 'L.length>0&&(0,r.jsxs)("div",{className:"words-control-group",children:['
    partial = 'M.hasNextPage&&!M.isError&&(0,r.jsx)("p",{className:"small muted","data-yumi-word-partial":"",role:"status",children:uxLang==="vi"?`Bộ lọc và số lượng hiện tính trên ${L.length} mục đã tải. Chọn Xem thêm để kiểm tra các mục còn lại.`:`Filters and counts cover the ${L.length} loaded entries. Select Load more to check the remaining entries.`})'
    t = exact(t, control, partial + ',' + control)
    t = exact(
        t,
        'children:e("noFilteredWords")',
        'children:M.hasNextPage?'
        + bilingual(
            'Chưa thấy mục phù hợp trong phần đã tải. Xem thêm để kiểm tra phần còn lại.',
            'No matches among the loaded entries. Load more to check the remainder.',
        )
        + ':e("noFilteredWords")',
    )
    t = exact(
        t,
        'children:e("nothingLearned")',
        'children:uxStats.data&&!uxStats.isError&&uxStats.data.memory_scope!=="directional"?e("nothingLearned"):'
        + bilingual(
            'Chưa có mục từ nào có lịch ôn trong chiều học này.',
            'No entries have a review schedule in this learning direction yet.',
        ),
    )
    t = exact(
        t,
        'children:e("emptyWordsCta")',
        'children:uxPending?'
        + bilingual('Ôn lại bài đã học', 'Revisit a lesson')
        + ':e("emptyWordsCta")',
    )
    t = exact(
        t,
        'onClick:()=>void M.fetchNextPage()',
        'onClick:()=>void M.fetchNextPage({cancelRefetch:false})',
    )
    # Local practice leaves the review schedule unchanged.
    t = exact(
        t,
        note + ',' + statsErr,
        note
        + ','
        + statsErr
        + ','
        + comp(
            bilingual(
                'Luyện nhớ nhanh là hoạt động riêng; có thể thêm từ mẫu và không cập nhật lịch ôn hay XP.',
                'Recall sprint is separate: it may include starter words and does not update review schedules or XP.',
            )
        ),
    )
    return t


shared = '_next/static/chunks/8174-d5fd264542195674.js'
forecastSource = before[shared].decode('utf8')
a = forecastSource.index('29473:')
b = forecastSource.index(',35483:', a)
forecast = forecastSource[a:b]
assert forecast.startswith('29473:')
forecast = forecast.replace('29473:', '951020:', 1)
calendar = (stage / 'calendar-forecast.js').read_bytes().decode('utf-8-sig')
receipt = json.loads((stage / 'calendar-forecast-unit.json').read_text('utf8'))
assert (
    receipt['status'] == 'PASS'
    and len(receipt['cases']) == 7
    and receipt['sourceSha256'] == sha(calendar.encode('utf8'))
)
forecast = exact(
    forecast,
    'function u({words:e,userId:t,now:a})',
    calendar + '\nfunction u({words:e,userId:t,now:a,timezone,locale,emptyMessage})',
)
forecast = exact(
    forecast,
    'h=(0,s.useMemo)(()=>(0,i.ex)(e,y),[e,y])',
    'h=(0,s.useMemo)(()=>calendarForecast(e,y,timezone),[e,y,timezone])',
)
forecast = exact(
    forecast,
    ';return(0,r.jsxs)("section",{className:"panel stack-large fsrs-analytics-card"',
    ';if(!h)return(0,r.jsxs)("section",{className:"panel stack fsrs-analytics-card","data-yumi-forecast-timezone-error":"",children:[(0,r.jsx)("h2",{children:c("forecastTitle")}),(0,r.jsx)("p",{role:"alert",children:'
    + bilingual(
        'Không thể xác định múi giờ để tính lịch theo ngày. Kiểm tra múi giờ trong hồ sơ.',
        'The calendar forecast needs a valid time zone. Check your profile time zone.',
        'locale',
    )
    + '})]});return(0,r.jsxs)("section",{className:"panel stack-large fsrs-analytics-card"',
)
forecast = exact(forecast, 'children:c("forecastEmpty")', 'children:emptyMessage??c("forecastEmpty")')
forecast = exact(
    forecast, '0===t?c("forecastDueNow")', '0===t?' + bilingual('Hôm nay', 'Today', 'locale')
)
forecast = exact(
    forecast,
    '})]}),0===h.totalCards?',
    '})]}),(0,r.jsx)("p",{className:"small muted","data-yumi-forecast-unit":"",children:'
    + bilingual(
        'Số thẻ kỹ năng; một mục từ có thể có nhiều thẻ. Hôm nay gồm cả thẻ quá hạn, theo múi giờ hồ sơ.',
        'Counts are skill cards; a word can have several. Today includes overdue cards, in your profile time zone.',
        'locale',
    )
    + '}),0===h.totalCards?',
)


def review(t):
    t = exact(
        t, 'p=t(29473),qaReact=t(12115)', 'p=t(951020),qaInf=t(25366),qaApi=t(24253),qaReact=t(12115)'
    )
    old = 'x=(0,d.GX)(v),y='
    state = 'uxWords=(0,qaInf.q)({queryKey:["learner",v,"words","weakest"],enabled:!!v,staleTime:1e4,initialPageParam:void 0,queryFn:async({pageParam:cursor,signal})=>(0,qaApi.Qp)(await qaApi.GJ.GET("/v1/me/words",{params:{query:{course_id:v??"",sort:"weakest",cursor,limit:20}},signal})),getNextPageParam:page=>page.next_cursor||void 0}),x=(0,qaReact.useMemo)(()=>uxWords.data?.pages.flatMap(page=>page.items)??[],[uxWords.data]),y='
    t = exact(t, old, state)
    title = '(0,n.jsx)("h2",{children:' + bilingual('Dự báo FSRS 7 ngày', '7-day FSRS forecast') + '})'
    err = (
        '(0,n.jsxs)("section",{className:"panel stack","data-yumi-forecast-error":"",children:['
        + title
        + ', (0,n.jsx)("p",{role:"alert",className:"small muted",children:'
        + bilingual(
            'Không tải được thẻ để tính dự báo. Đây không phải là lịch ôn trống.',
            'Review cards could not be loaded for the forecast. This does not mean your review schedule is empty.',
        )
        + '}),(0,n.jsx)("div",{children:(0,n.jsx)(u.$,{variant:"secondary",onClick:()=>void uxWords.refetch(),children:'
        + bilingual('Tải lại dự báo', 'Retry forecast')
        + '})})]})'
    )
    partial = (
        'uxWords.hasNextPage&&(0,n.jsxs)("section",{className:"panel stack","data-yumi-forecast-partial":"",children:[(0,n.jsx)("p",{role:"status",className:"small muted",children:uxLang==="vi"?`Dự báo và cân bằng kỹ năng bên dưới chỉ tính ${x.length} mục đã tải.`:`The forecast and skill balance below cover only ${x.length} loaded entries.`}),(0,n.jsx)("div",{children:(0,n.jsx)(u.$,{variant:"secondary",disabled:uxWords.isFetchingNextPage,onClick:()=>void uxWords.fetchNextPage({cancelRefetch:false}),children:'
        + bilingual('Tải thêm cho dự báo', 'Load more for forecast')
        + '})})]})'
    )
    mismatch = (
        '!uxWords.hasNextPage&&Number.isSafeInteger(j.data.learned)&&j.data.learned>x.length&&(0,n.jsxs)("section",{className:"panel stack","data-yumi-forecast-partial":"",children:[(0,n.jsx)("p",{role:"status",className:"small muted",children:'
        + bilingual(
            'Số mục đã tải chưa khớp thống kê. Dự báo bên dưới chỉ tính dữ liệu đã tải.',
            'Loaded entries do not match the latest statistics. The forecast below covers available data only.',
        )
        + '}),(0,n.jsx)("div",{children:(0,n.jsx)(u.$,{variant:"secondary",onClick:()=>{void uxWords.refetch();void j.refetch()},children:'
        + bilingual('Tải lại thống kê và dự báo', 'Refresh statistics and forecast')
        + '})})]})'
    )
    full = (
        '(0,n.jsxs)(n.Fragment,{children:['
        + partial
        + ','
        + mismatch
        + ', (0,n.jsx)(p.O,{words:x,userId:m.data?.id,timezone:m.data?.timezone,locale:uxLang,emptyMessage:j.data.memory_scope==="directional"?'
        + bilingual(
            'Chưa có thẻ đã hiệu chỉnh để lập lịch ôn cho chiều học này.',
            'No calibrated cards are available for a review schedule in this direction yet.',
        )
        + ':void 0})]})'
    )
    t = exact(
        t,
        '(0,n.jsx)(p.O,{words:x,userId:m.data?.id})',
        'uxWords.isError?' + err + ':!uxWords.data?(0,n.jsx)(c.Rh,{}):' + full,
    )
    needle = '951019:(module,exports,require)'
    assert t.count(needle) == 1 and not any(
        b'951020:' in d for n, d in before.items() if n.endswith('.js')
    )
    t = t.replace(needle, forecast + ',' + needle, 1)
    return t


for n, fn in [
    ('_next/static/chunks/app/[locale]/(app)/words/page-4405b27a09ac3bba.js', words),
    ('_next/static/chunks/app/[locale]/(app)/review/page-107f1d9998f052d0.js', review),
]:
    d = fn(files[n].decode('utf8')).encode('utf8')
    old = n.rsplit('/', 1)[-1]
    new = 'page-' + sha(d)[:16] + '.js'
    p = n.rsplit('/', 1)[0] + '/' + new
    assert p not in files
    files[p] = d
    aliases[old.encode()] = new.encode()
    patches[n] = {'before_sha256': sha(files[n]), 'new_path': p, 'after_sha256': sha(d)}
# Keep the R11 coordinator intact. The review page loads the same code.
for n, d in before.items():
    if n.endswith('.js'):
        assert files[n] == d and not any(a in d for a in aliases), (n,)
oldreview = before['_next/static/chunks/app/[locale]/(app)/review/page-107f1d9998f052d0.js']
newreview = files[
    patches['_next/static/chunks/app/[locale]/(app)/review/page-107f1d9998f052d0.js']['new_path']
]
k = b'951019:(module,exports,require)'
assert oldreview.split(k, 1)[1] == newreview.split(k, 1)[1]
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
assert len(refs) == 20 and len(pins) == 4, (len(refs), len(pins))
assert all(not any(a in d for a in aliases) for n, d in files.items() if n.endswith(('.html', '.txt')))
assert len(files) == 672
assert files['_worker.js'] == before['_worker.js'] and all(
    files[n] == d
    for n, d in before.items()
    if n.startswith(('wordbank-static/', 'wordbank-data/', 'features-static/', 'yumi-invite-assets/'))
)
fixture = stage / 'candidate'
assert not fixture.exists()
fixture.mkdir()
for n, d in files.items():
    f = fixture.joinpath(*PurePosixPath(n).parts)
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_bytes(d)
for n in patches.values():
    subprocess.run(['node', '--check', str(fixture / n['new_path'])], check=True)
archive = stage / 'Yumi-directional-ui-R11-QUALITY-CANDIDATE.zip'
with zipfile.ZipFile(archive, 'x', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for n, d in sorted(files.items()):
        i = zipfile.ZipInfo(n, date_time=(2026, 12, 26, 0, 0, 0))
        i.compress_type = zipfile.ZIP_DEFLATED
        i.external_attr = 0o100644 << 16
        z.writestr(i, d, compresslevel=9)
receipt = {
    'status': 'ISOLATED_DIRECTIONAL_UI_CANDIDATE_NOT_DEPLOYED',
    'base_R11_sha256': sha(base.read_bytes()),
    'zip_sha256': sha(archive.read_bytes()),
    'zip_bytes': archive.stat().st_size,
    'candidate_files': len(files),
    'patched_chunks': patches,
    'calendar_source_sha256': sha(calendar.encode('utf8')),
    'calendar_unit_receipt_sha256': sha((stage / 'calendar-forecast-unit.json').read_bytes()),
    'changed_reference_files': len(refs),
    'inline_csp_hash_replacements': len(pins),
    'worker_unchanged': True,
    'session_coordinator_byte_exact': True,
    'wordbank_unchanged': 118,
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
