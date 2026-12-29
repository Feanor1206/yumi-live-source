def rep(s, a, b):
    assert s.count(a) == 1, (a[:180], s.count(a))
    return s.replace(a, b, 1)


def dashboard(s):
    pairs = [
        ('v=a(2239);function b(', 'v=a(2239),uxStart=a(951019);function b('),
        (
            'T=(0,m.GQ)(),$=(0,x.qg)()',
            'T=uxStart.useStart(_?[{course_id:_,kind:"review"},{course_id:_,kind:"practice"}]:[]),$=(0,x.qg)()',
        ),
        (
            'startGuard=(0,i.useRef)(!1);(0,i.useEffect)',
            'startGuard=(0,i.useRef)(!1);(0,i.useEffect)(()=>{startGuard.current=!1},[T.accountOwner,T.accountEpoch]),(0,i.useEffect)',
        ),
        (
            'et=T.isPending||T.isSuccess?T.variables?.kind:void 0',
            'et=T.isPending?T.variables?.kind:void 0',
        ),
        (
            'ei="NOTHING_TO_REVIEW"===(0,d.xo)(T.error)',
            'ei=T.recoveryError==="NOTHING_TO_REVIEW"||"NOTHING_TO_REVIEW"===(0,d.xo)(T.error)',
        ),
        (
            'function el(e){if(startGuard.current||T.isPending||T.isSuccess)return;startGuard.current=!0;T.mutate({course_id:U.id,kind:e},{onSuccess:e=>R.push(`/session/open?id=${encodeURIComponent(e.session_id)}`),onError:e=>{startGuard.current=!1;"NOTHING_TO_REVIEW"===(0,d.xo)(e)&&S.refetch()}})}',
            'function el(e,fresh=!1){if(startGuard.current||T.isPending)return;startGuard.current=!0;T.mutate({course_id:U.id,kind:e,client_new:fresh===!0},{onSuccess:e=>{startGuard.current=!1;R.push(`/session/open?id=${encodeURIComponent(e.session_id)}`)},onError:e=>{startGuard.current=!1;(e?.code==="NOTHING_TO_REVIEW"||"NOTHING_TO_REVIEW"===(0,d.xo)(e))&&S.refetch()}})}',
        ),
        (
            'disabled:T.isPending||T.isSuccess,onClick:()=>el("review")',
            'disabled:T.isPending||T.blocksStart("review"),onClick:()=>el("review")',
        ),
        (
            'en&&(0,t.jsx)("p",{role:"alert",className:"alert small",children:ei?D("nothingDue"):M("error")})]})]}),B&&',
            'en&&!T.recoveryHandled&&(0,t.jsx)("p",{role:"alert",className:"alert small",children:ei?D("nothingDue"):M("error")})]})]}),(0,t.jsx)(uxStart.RecoveryPanel,{controller:T,locale:E,onAction:(kind,fresh)=>el(kind,fresh)}),statsKnown&&S.data.memory_scope==="directional"&&Number.isSafeInteger(S.data.pending_concepts)&&S.data.pending_concepts>0&&(0,t.jsxs)("div",{className:"panel stack","data-yumi-directional-pending":"",children:[(0,t.jsx)("p",{className:"small muted",children:E==="vi"?`Có ${S.data.pending_concepts} mục từ có ít nhất một kỹ năng cần hiệu chỉnh lịch ôn chiều này. Ôn lại bài đã hoàn thành trong khóa này.`:`For ${S.data.pending_concepts} entries, at least one skill needs recalibration in this direction. Revisit a completed lesson in this course.`}),(0,t.jsx)("div",{children:(0,t.jsx)("a",{href:"#course-lessons",className:"concept-action-chip",children:E==="vi"?"Xem các bài học":"See course lessons"})})]}),B&&',
        ),
        (
            'pendingKind:et,dueNow:ea,noPracticeItems:T.isError&&T.variables?.kind==="practice"&&ei,error:T.isError&&T.variables?.kind==="practice"&&!ei,',
            'pendingKind:et??(T.blocksStart("practice")?"recover":void 0),dueNow:ea,noPracticeItems:T.isError&&T.variables?.kind==="practice"&&ei,error:T.isError&&T.variables?.kind==="practice"&&!ei&&!T.recoveryHandled,',
        ),
    ]
    for a, b in pairs:
        s = rep(s, a, b)
    return s


def review(s):
    pairs = [
        (
            'qaReact=t(12115);function f(){let e=',
            'qaReact=t(12115),uxStart=t(951019),uxLocale=t(28366);function f(){let uxLang=(0,uxLocale.Ym)(),e=',
        ),
        (
            'y=(0,o.GQ)(),b=(0,s.rd)()',
            'y=uxStart.useStart(v?[{course_id:v,kind:"review"},{course_id:v,kind:"practice"}]:[]),b=(0,s.rd)()',
        ),
        (
            '_="NOTHING_TO_REVIEW"===(0,l.xo)(y.error)',
            '_=y.recoveryError==="NOTHING_TO_REVIEW"||"NOTHING_TO_REVIEW"===(0,l.xo)(y.error)',
        ),
        (
            'qaStartGate=(0,qaReact.useRef)(!1);function g(e){if(!v||qaStartGate.current)return;qaStartGate.current=!0;y.mutate({course_id:v,kind:e},{onSuccess:e=>b.push(`/session/open?id=${encodeURIComponent(e.session_id)}`),onError:e=>{qaStartGate.current=!1,"NOTHING_TO_REVIEW"===(0,l.xo)(e)&&j.refetch()}})}',
            'qaStartGate=(0,qaReact.useRef)(!1);(0,qaReact.useEffect)(()=>{qaStartGate.current=!1},[y.accountOwner,y.accountEpoch]);function g(e,fresh=!1){if(!v||qaStartGate.current||y.isPending)return;qaStartGate.current=!0;y.mutate({course_id:v,kind:e,client_new:fresh===!0},{onSuccess:e=>{qaStartGate.current=!1;b.push(`/session/open?id=${encodeURIComponent(e.session_id)}`)},onError:e=>{qaStartGate.current=!1;(e?.code==="NOTHING_TO_REVIEW"||"NOTHING_TO_REVIEW"===(0,l.xo)(e))&&j.refetch()}})}',
        ),
        (
            'children:t("title")})})}),v?j.isError?',
            'children:t("title")})})}),(0,n.jsx)(uxStart.RecoveryPanel,{controller:y,locale:uxLang,onAction:(kind,fresh)=>g(kind,fresh)}),j.data&&!j.isError&&j.data.memory_scope==="directional"&&Number.isSafeInteger(j.data.pending_concepts)&&j.data.pending_concepts>0&&(0,n.jsxs)("div",{className:"panel stack","data-yumi-directional-pending":"",children:[(0,n.jsx)("p",{className:"small muted",children:uxLang==="vi"?`Có ${j.data.pending_concepts} mục từ có ít nhất một kỹ năng cần hiệu chỉnh lịch ôn chiều này. Ôn lại bài đã hoàn thành trong khóa này.`:`For ${j.data.pending_concepts} entries, at least one skill needs recalibration in this direction. Revisit a completed lesson in this course.`}),(0,n.jsx)("div",{children:(0,n.jsx)(s.N_,{href:"/learn",prefetch:!1,className:"concept-action-chip",children:uxLang==="vi"?"Xem các bài học":"See course lessons"})})]}),v?j.isError?',
        ),
        (
            'disabled:!j.data.due_now||y.isPending,onClick:()=>g("review")',
            'disabled:!j.data.due_now||y.isPending||y.blocksStart("review"),onClick:()=>g("review")',
        ),
        (
            'disabled:!j.data.learned||y.isPending,onClick:()=>g("practice")',
            'disabled:!j.data.learned||y.isPending||y.blocksStart("practice"),onClick:()=>g("practice")',
        ),
        (
            'y.isError&&(_?(0,n.jsx)("p",{role:"alert",className:"alert small",children:e("nothingDue")}):(0,n.jsx)(c.Xb,{}))',
            'y.isError&&!y.recoveryHandled&&(_?(0,n.jsx)("p",{role:"alert",className:"alert small",children:e("nothingDue")}):(0,n.jsx)(c.Xb,{}))',
        ),
    ]
    for a, b in pairs:
        s = rep(s, a, b)
    return s


def lesson(s):
    # Replace the caller so it can no longer start a legacy session or store a raw key.
    a = s.index('function usePinnedLessonResume(){')
    b = s.index('function j({detail:', a)
    s = s[:a] + s[b:]
    pairs = [
        ('v=n(29208),x=n(98009);let b=', 'v=n(29208),x=n(98009),uxStart=n(951019);let b='),
        (
            'w=usePinnedLessonResume(),k=(0,f.rd)()',
            'w=uxStart.useStart([{kind:"lesson",lesson_id:e.id,course_id:e.course_id}]),k=(0,f.rd)()',
        ),
        (
            '(0,i.useEffect)(()=>()=>{null!==P.current&&cancelAnimationFrame(P.current)},[])',
            '(0,i.useEffect)(()=>{qaStartGate.current=!1},[w.accountOwner,w.accountEpoch]),(0,i.useEffect)(()=>()=>{null!==P.current&&cancelAnimationFrame(P.current)},[])',
        ),
        (
            'function Q(){if(qaStartGate.current)return;qaStartGate.current=!0;w.mutate({kind:"lesson",lesson_id:e.id,course_id:e.course_id},{onSuccess:e=>k.push(`/session/open?id=${encodeURIComponent(e.session_id)}`),onError:()=>{qaStartGate.current=!1}})}',
            'function Q(fresh=!1){if(qaStartGate.current||w.isPending)return;qaStartGate.current=!0;w.mutate({kind:"lesson",lesson_id:e.id,course_id:e.course_id,client_new:fresh===!0},{onSuccess:e=>{qaStartGate.current=!1;k.push(`/session/open?id=${encodeURIComponent(e.session_id)}`)},onError:()=>{qaStartGate.current=!1}})}',
        ),
        (
            'disabled:w.isPending,onClick:Q,children:w.isPending?d("loading"):a("start")',
            'disabled:w.isPending||w.blocksStart("lesson"),onClick:()=>Q(!1),children:w.isPending?d("loading"):a("start")',
        ),
        (
            'w.isError&&(0,r.jsx)(h.Xb,{error:w.error})]}),$&&',
            'w.isError&&!w.recoveryHandled&&(0,r.jsx)(h.Xb,{error:w.error})]}),(0,r.jsx)(uxStart.RecoveryPanel,{controller:w,locale:n,onAction:(kind,fresh)=>Q(fresh)}),$&&',
        ),
        ('onStartLesson:Q,onComplete:', 'onStartLesson:()=>Q(!1),onComplete:'),
    ]
    for a, b in pairs:
        s = rep(s, a, b)
    return s


def inject(s, helper):
    marker = '},e=>{e.O('
    a = s.rfind(marker)
    assert a > 0 and '951019:' not in s
    return s[:a] + ',951019:(module,exports,require)=>{\n' + helper + '\n}' + s[a:]
