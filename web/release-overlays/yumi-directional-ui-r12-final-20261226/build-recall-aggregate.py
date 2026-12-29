from pathlib import Path, PurePosixPath
import hashlib, json, re, base64, zipfile, subprocess

stage = Path(__file__).resolve().parent
sha = lambda d: hashlib.sha256(d).hexdigest()


def j(s):
    return json.dumps(s, ensure_ascii=True)


def bi(vi, en, loc='uxLocale'):
    return '(' + loc + '==="vi"?' + j(vi) + ':' + j(en) + ')'


base = (
    stage.parent / 'yumi-directional-ui-audit-20261226' / 'Yumi-directional-ui-R11-QUALITY-CANDIDATE.zip'
)
assert sha(base.read_bytes()) == 'cf444d25ed16ff8b8599e1e8f2dff845c738e47a9f569865e1204e9a190e12bf'
with zipfile.ZipFile(base) as z:
    assert len(z.namelist()) == len(set(z.namelist())) == 672
    files = {}
    for n in z.namelist():
        p = PurePosixPath(n)
        assert not p.is_absolute() and '..' not in p.parts and chr(92) not in n
        files[n] = z.read(n)
before = files.copy()
old = '_next/static/chunks/app/[locale]/(public)/play/recall/page-0b9e6916b980289a.js'
t = files[old].decode('utf8')


def ex(a, b):
    global t
    assert t.count(a) == 1, (a[:150], t.count(a))
    t = t.replace(a, b, 1)


# Only /me can confirm ownership. Keep bearer tokens out of storage and logs.
subject = r'''function uxRecallSubject(){const token=(0,uxAuth.iD)();if(typeof token!=="string"||token.length>16384)return null;const parts=token.split(".");if(parts.length!==3||parts[1].length>8192||!/^[A-Za-z0-9_-]+$/.test(parts[1]))return null;try{const payload=JSON.parse(atob(parts[1].replace(/-/g,"+").replace(/_/g,"/")));const sub=payload?.sub;return typeof sub==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(sub)?sub:null}catch{return null}}'''
outer = '''function ee({initialSource:e="weak"}){
 const uxLocale=(0,l.Ym)()==="vi"?"vi":"en",tr=(0,a.c)("recall"),profile=(0,h.iZ)(),cq=(0,f.A8)(),user=profile.data;
 const shell=content=>(0,n.jsxs)("section",{className:"recall-shell stack-large","aria-labelledby":"recall-title",children:[(0,n.jsx)(u.Y,{id:"recall-title",title:tr("title"),detail:tr("intro")}),content]});
 const panel=(state,msg,action)=>(0,n.jsxs)("div",{className:"panel stack","data-yumi-recall-readiness":state,children:[(0,n.jsx)("p",{className:"muted",role:state==="pending"?"status":"alert",children:msg}),action]});
 const retry=(fn,label)=>(0,n.jsx)("div",{children:(0,n.jsx)(c.$,{variant:"secondary",onClick:()=>void fn(),children:label})});
 const pending=msg=>shell(panel("pending",msg,(0,n.jsx)(o.Rh,{variant:"list"})));
 if(profile.isPending||profile.data===void 0&&!profile.isError)return pending(PROFILE_PENDING);
 if(profile.isError)return shell(panel("error",PROFILE_ERROR,retry(profile.refetch,RETRY)));
 if(user===null){if((0,uxAuth.iD)())return shell(panel("error",PROFILE_ERROR,retry(profile.refetch,RETRY)));return(0,n.jsx)(uxRecallInner,{initialSource:e,uxProfile:profile,uxCourse:null},"guest")}
 if(!user||uxRecallSubject()!==user.id)return shell(panel("error",PROFILE_ERROR,retry(profile.refetch,RETRY)));
 if(!user.active_course_id)return shell(panel("choose",CHOOSE,(0,n.jsx)("div",{children:(0,n.jsx)(d.N_,{className:"button button-primary",href:"/onboarding",children:CHOOSE_BUTTON})})));
 if(cq.isPending||cq.data===void 0&&!cq.isError)return pending(COURSE_PENDING);
 if(cq.isError)return shell(panel("error",COURSE_ERROR,retry(cq.refetch,RETRY)));
 const course=Array.isArray(cq.data)?cq.data.find(row=>row.id===user.active_course_id):null;
 if(!course||!["vi","bi"].includes(course.learner_lang)||!["vi","bi"].includes(course.target_lang)||course.learner_lang===course.target_lang)return shell(panel("choose",UNKNOWN,(0,n.jsxs)("div",{className:"line",children:[(0,n.jsx)(d.N_,{className:"button button-primary",href:"/onboarding",children:CHOOSE_BUTTON}),(0,n.jsx)(c.$,{variant:"secondary",onClick:()=>void cq.refetch(),children:RETRY})]})));
 return(0,n.jsx)(uxRecallInner,{initialSource:e,uxProfile:profile,uxCourse:course},JSON.stringify([user.id,course.id,course.learner_lang,course.target_lang]));
}'''
maps = {
    'PROFILE_PENDING': bi(
        'Đang kiểm tra tài khoản để chọn đúng chiều luyện.',
        'Checking your account to choose the correct practice direction.',
    ),
    'PROFILE_ERROR': bi(
        'Chưa xác nhận được tài khoản. Tải lại trước khi luyện để không dùng nhầm dữ liệu.',
        'Your account could not be confirmed. Retry before practising so the wrong account is not used.',
    ),
    'COURSE_PENDING': bi(
        'Đang tải chiều học của khóa này.', 'Loading the learning direction for this course.'
    ),
    'COURSE_ERROR': bi(
        'Không tải được khóa học. Hãy thử lại trước khi bắt đầu luyện.',
        'The course could not be loaded. Retry before starting practice.',
    ),
    'UNKNOWN': bi(
        'Không tìm thấy chiều học hợp lệ cho khóa này. Chọn lại khóa hoặc tải lại.',
        'No valid learning direction was found for this course. Choose a course or retry.',
    ),
    'CHOOSE_BUTTON': bi('Chọn khóa học', 'Choose a course'),
    'CHOOSE': bi(
        'Chọn khóa học trước để luyện đúng chiều ngôn ngữ.',
        'Choose a course first so the practice direction is correct.',
    ),
    'RETRY': bi('Thử lại', 'Retry'),
}
for k, v in sorted(maps.items(), key=lambda x: -len(x[0])):
    outer = outer.replace(k, v)
ex('h=r(25804),m=r(59861)', 'h=r(25804),uxAuth=r(59196),uxQueryClient=r(35625),m=r(59861)')
ex(
    'let X=e=>[...e];function ee({initialSource:e="weak"})',
    'let X=e=>[...e];'
    + subject
    + outer
    + 'function uxRecallInner({initialSource:e="weak",uxProfile,uxCourse})',
)
ex(
    'i=(0,h.iZ)(),g=i.data,x=g?.id??"guest",k=g?.active_course_id??null,b=((0,f.A8)().data??[]).find(e=>e.id===k)??null,j=b?.learner_lang??"vi",N=b?.target_lang??"bi",_=(0,M.vM)(k,"weakest")',
    'i=uxProfile,g=i.data,uxCache=(0,uxQueryClient.jE)(),x=g?.id??"guest",k=g?.active_course_id??null,b=uxCourse,j=b?.learner_lang??"vi",N=b?.target_lang??"bi",_=(0,M.vM)(k,"weakest")',
)
# A queued handler can outlive a profile switch. Check the owner before saving.
guard = '''function uxCurrent(){const current=uxCache.getQueryData(h.ue);return g?current?.id===g.id&&current?.active_course_id===k&&uxRecallSubject()===g.id:current===null&&!(0,uxAuth.iD)()}function uxToggle(url){if(uxCurrent())$(url)}'''
ex(
    'function ek(t){let n;D();',
    ''
    + guard
    + 'function ek(t){if(!uxCurrent()||g&&["weak","gap","leeches"].includes(e)&&(_.isPending||_.isError)||"saved"===e&&(q.isPending||q.isError))return;let n;D();',
)
# Wait for the learner’s words before choosing a deck.
oldNotice = 'eN=null;if(!en&&"saved"===e)'
newNotice = 'eN=null;if(!en&&g&&["weak","gap","leeches"].includes(e))if(_.isPending)eN=(0,n.jsx)(o.Rh,{variant:"list"});else if(_.isError)eN=(0,n.jsx)(o.Xb,{retry:()=>void _.refetch()});if(!en&&"saved"===e)'
ex(oldNotice, newNotice)
ex('onHint:()=>{var e,t;return es', 'onHint:()=>{if(!uxCurrent())return;var e,t;return es')
ex(
    'if(e.preventDefault(),!en||!eg||ev||!ei.trim())return;',
    'if(e.preventDefault(),!uxCurrent()||!en||!eg||ev||!ei.trim())return;',
)
ex(
    'onChoose:e=>{let t=function(e,t,r="guessing")',
    'onChoose:e=>{if(!uxCurrent())return;let t=function(e,t,r="guessing")',
)
ex('onClick:function(){if(!en)return;D();', 'onClick:function(){if(!uxCurrent()||!en)return;D();')
assert t.count('onToggleAudio:$') == 2
t = t.replace('onToggleAudio:$', 'onToggleAudio:uxToggle')
d = t.encode('utf8')
new = 'page-' + sha(d)[:16] + '.js'
oldname = old.rsplit('/', 1)[-1]
newpath = old.rsplit('/', 1)[0] + '/' + new
files[newpath] = d
assert len(files) == 673
for n, d0 in before.items():
    if n.endswith('.js'):
        assert files[n] == d0 and oldname.encode() not in d0
header = files['_headers']
pins = {}
refs = []


def remap(d):
    return d.replace(oldname.encode(), new.encode())


script = re.compile(rb'<script\b[^>]*>(.*?)</script>', re.S)
for n, d0 in before.items():
    if not n.endswith(('.html', '.txt')):
        continue
    d1 = remap(d0)
    if d1 == d0:
        continue
    files[n] = d1
    refs.append(n)
    if n.endswith('.html'):
        for match in script.finditer(d0):
            a = match.group(1)
            b = remap(a)
            if a != b:
                k = base64.b64encode(hashlib.sha256(a).digest())
                v = base64.b64encode(hashlib.sha256(b).digest())
                assert k not in pins or pins[k] == v
                pins[k] = v
for k, v in pins.items():
    assert header.count(k) >= 1
    header = header.replace(k, v)
files['_headers'] = header
assert len(refs) == 10 and len(pins) == 2, (len(refs), len(pins))
assert all(oldname.encode() not in d for n, d in files.items() if n.endswith(('.html', '.txt')))
fixture = stage / 'candidate'
assert not fixture.exists()
fixture.mkdir()
for n, d in files.items():
    f = fixture.joinpath(*PurePosixPath(n).parts)
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_bytes(d)
subprocess.run(['node', '--check', str(fixture / newpath)], check=True)
archive = stage / 'Yumi-web-R12-DIRECTIONAL-QUALITY-CANDIDATE.zip'
with zipfile.ZipFile(archive, 'x', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for n, d in sorted(files.items()):
        i = zipfile.ZipInfo(n, date_time=(2026, 12, 26, 0, 0, 0))
        i.compress_type = zipfile.ZIP_DEFLATED
        i.external_attr = 0o100644 << 16
        z.writestr(i, d, compresslevel=9)
manifest = {
    'status': 'ISOLATED_R12_AGGREGATE_NOT_DEPLOYED',
    'base_directional_sha256': sha(base.read_bytes()),
    'R11_sha256': '9422daab8993d1fd759c37ec060724c5ce166f2b654a667ac6451c8bf8bc76a6',
    'zip_sha256': sha(archive.read_bytes()),
    'zip_bytes': archive.stat().st_size,
    'candidate_files': len(files),
    'new_recall_chunk': {
        'old_path': old,
        'before_sha256': sha(before[old]),
        'new_path': newpath,
        'after_sha256': sha(files[newpath]),
    },
    'refs': len(refs),
    'inline_csp_pins': len(pins),
    'all_cf444_existing_js_byte_exact': True,
    'workers_data_css_session_unchanged': True,
    'changes': {
        n: {'before': sha(before[n]), 'after': sha(d)}
        for n, d in files.items()
        if n in before and d != before[n]
    },
}
(stage / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf8')
print(json.dumps({k: v for k, v in manifest.items() if k != 'changes'}, indent=2))
