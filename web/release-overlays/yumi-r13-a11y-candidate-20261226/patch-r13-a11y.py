from pathlib import Path


def ex(t, a, b):
    assert t.count(a) == 1, (a[:120], t.count(a))
    return t.replace(a, b, 1)


def words(t):
    t = ex(
        t,
        'T="off"===N?null:N;return',
        '''T="off"===N?null:N,uxSection=(0,a.useRef)(null),uxMore=(0,a.useRef)(null),uxCount=(0,a.useRef)(null),uxNoMatches=(0,a.useRef)(null),uxPageIntent=(0,a.useRef)(null);
 function uxLoadMore(event){if(event.detail===0||document.activeElement===event.currentTarget)uxPageIntent.current={origin:event.currentTarget,owner:C.data?.id,course:D,sort:j,filter:I,count:K.length};void M.fetchNextPage({cancelRefetch:false})}
 (0,a.useEffect)(()=>{const intent=uxPageIntent.current;if(!intent)return;if(intent.owner!==C.data?.id||intent.course!==D||intent.sort!==j||intent.filter!==I){uxPageIntent.current=null;return}if(M.isFetchingNextPage||M.isPending)return;uxPageIntent.current=null;if(document.activeElement!==document.body&&document.activeElement!==intent.origin)return;
 const node=M.isError?uxSection.current?.querySelector('[data-yumi-words-page-error] button'):K.length>intent.count?uxSection.current?.querySelectorAll('.word-list-item')[intent.count]:M.hasNextPage?uxMore.current:uxNoMatches.current??uxCount.current;
 if(node?.isConnected){node.focus({preventScroll:true});node.scrollIntoView({block:"center",inline:"nearest",behavior:"instant"})}
 },[C.data?.id,D,j,I,K.length,M.isFetchingNextPage,M.isPending,M.isError,M.hasNextPage]);return''',
    )
    t = ex(
        t,
        'className:"stack-large words-page",children:',
        'className:"stack-large words-page",ref:uxSection,children:',
    )
    t = ex(
        t,
        'className:"small muted mono-value words-count",role:"status",children:',
        'className:"small muted mono-value words-count",role:"status",tabIndex:-1,ref:uxCount,children:',
    )
    t = ex(
        t,
        'M.isError?(0,r.jsx)(m.Xb,{retry:()=>void M.refetch()}):M.isPending?',
        'M.isError?(0,r.jsx)("div",{"data-yumi-words-page-error":"",children:(0,r.jsx)(m.Xb,{retry:()=>void M.refetch()})}):M.isPending?',
    )
    t = ex(
        t,
        'className:"word-list-item stack",children:',
        'className:"word-list-item stack",tabIndex:-1,children:',
    )
    # Move focus to the empty result without adding a tab stop.
    t = ex(
        t,
        'className:"panel muted",children:M.hasNextPage?',
        'className:"panel muted",tabIndex:-1,ref:uxNoMatches,children:M.hasNextPage?',
    )
    t = ex(
        t,
        'disabled:M.isFetchingNextPage,onClick:()=>void M.fetchNextPage({cancelRefetch:false})',
        'disabled:M.isFetchingNextPage,ref:uxMore,onClick:uxLoadMore',
    )
    return t


def review(t):
    t = ex(
        t,
        'qaStartGate=(0,qaReact.useRef)(!1);(0,qaReact.useEffect)',
        '''qaStartGate=(0,qaReact.useRef)(!1),uxReviewSection=(0,qaReact.useRef)(null),uxForecastMore=(0,qaReact.useRef)(null),uxForecastIntent=(0,qaReact.useRef)(null);
 function uxLoadForecast(event){if(event.detail===0||document.activeElement===event.currentTarget)uxForecastIntent.current={origin:event.currentTarget,owner:m.data?.id,course:v};void uxWords.fetchNextPage({cancelRefetch:false})}
 (0,qaReact.useEffect)(()=>{const intent=uxForecastIntent.current;if(!intent)return;if(intent.owner!==m.data?.id||intent.course!==v){uxForecastIntent.current=null;return}if(uxWords.isFetchingNextPage||uxWords.isPending)return;uxForecastIntent.current=null;if(document.activeElement!==document.body&&document.activeElement!==intent.origin)return;const node=uxWords.isError?uxReviewSection.current?.querySelector('[data-yumi-forecast-error] button'):uxWords.hasNextPage?uxForecastMore.current:uxReviewSection.current?.querySelector('.fsrs-analytics-card h2');if(node?.isConnected){node.focus({preventScroll:true});node.scrollIntoView({block:"center",inline:"nearest",behavior:"instant"})}},[m.data?.id,v,x.length,uxWords.isFetchingNextPage,uxWords.isPending,uxWords.isError,uxWords.hasNextPage]);
 (0,qaReact.useEffect)''',
    )
    # NotebookHeading identifies the outer review section.
    t = ex(
        t,
        'className:"stack-large",children:[(0,n.jsx)(h.O,{title:r("review")',
        'className:"stack-large",ref:uxReviewSection,children:[(0,n.jsx)(h.O,{title:r("review")',
    )
    t = ex(
        t,
        'disabled:uxWords.isFetchingNextPage,onClick:()=>void uxWords.fetchNextPage({cancelRefetch:false})',
        'disabled:uxWords.isFetchingNextPage,ref:uxForecastMore,onClick:uxLoadForecast',
    )
    # Both the time zone error and the forecast need a heading that can receive focus.
    assert t.count('(0,r.jsx)("h2",{children:c("forecastTitle")})') == 2
    t = t.replace(
        '(0,r.jsx)("h2",{children:c("forecastTitle")})',
        '(0,r.jsx)("h2",{tabIndex:-1,children:c("forecastTitle")})',
    )
    return t


def account(t):
    t = ex(t, '"aria-label":e+(void 0!==t?" "+t+" XP":"")+". "+d("accountMenu"),', '')
    t = ex(
        t,
        '(0,r.jsx)(w.D3,{className:"yumi-chevron"})]}),f&&',
        '(0,r.jsx)(w.D3,{className:"yumi-chevron"}),(0,r.jsx)("span",{className:"sr-only",children:d("accountMenu")})]}),f&&',
    )
    return t


def recovery(t):
    old = "const t=messages[locale==='vi'?'vi':'en'],[confirm,setConfirm]=React.useState(null),records=controller.recoveryRecords||[],local=controller.recoveryError;"
    new = (
        old
        + '''
 const heading=React.useRef(null),warning=React.useRef(null),freshButtons=React.useRef(new Map()),pendingFocus=React.useRef(null),focusRequest=React.useRef(null);
 function focusIfRetained(node,origin){if(!node?.isConnected)return;if(document.activeElement!==document.body&&document.activeElement!==origin)return;node.focus({preventScroll:true});node.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});}
 React.useEffect(()=>{const pending=pendingFocus.current;if(pending&&(pending.owner!==controller.accountOwner||pending.epoch!==controller.accountEpoch))pendingFocus.current=null;if(controller.isPending){if(!pendingFocus.current)pendingFocus.current={origin:document.activeElement,owner:controller.accountOwner,epoch:controller.accountEpoch};return;}const request=pendingFocus.current;if(!request)return;if(controller.isSuccess&&!local){pendingFocus.current=null;return;}if(heading.current&&(local||controller.storageError||records.some(record=>record.state!=='ready'))){pendingFocus.current=null;focusIfRetained(heading.current,request.origin);}},[controller.isPending,controller.isSuccess,controller.storageError,controller.accountOwner,controller.accountEpoch,local,records]);
 React.useEffect(()=>{const request=focusRequest.current;if(!request)return;if(request.kind==='warning'&&confirm===request.intent){focusRequest.current=null;focusIfRetained(warning.current,request.origin);}else if(request.kind==='fresh'&&confirm===null){focusRequest.current=null;focusIfRetained(freshButtons.current.get(request.intent)??heading.current,request.origin);}},[confirm,records]);'''
    )
    t = ex(t, old, new)
    t = ex(
        t, "jsx.jsx('h2',{children:t.title})", "jsx.jsx('h2',{ref:heading,tabIndex:-1,children:t.title})"
    )
    t = ex(
        t,
        "jsx.jsx('p',{role:'alert',children:t.warning})",
        "jsx.jsx('p',{role:'alert',ref:warning,tabIndex:-1,children:t.warning})",
    )
    t = ex(
        t,
        "onClick:()=>setConfirm(null),children:t.cancel",
        "onClick:()=>{focusRequest.current={kind:'fresh',intent:record.intent,origin:document.activeElement};setConfirm(null);},children:t.cancel",
    )
    t = ex(
        t,
        "onClick:()=>setConfirm(record.intent),children:t.fresh",
        "ref:node=>{if(node)freshButtons.current.set(record.intent,node);else freshButtons.current.delete(record.intent);},onClick:()=>{focusRequest.current={kind:'warning',intent:record.intent,origin:document.activeElement};setConfirm(record.intent);},children:t.fresh",
    )
    return t
