(self.webpackChunk_N_E=self.webpackChunk_N_E||[]).push([[8485],{3572:(e,r,t)=>{"use strict";t.d(r,{ReviewPage:()=>f});var n=t(95155),i=t(50910),l=t(65342),s=t(35483),a=t(25804),o=t(72078),d=t(75901),c=t(79548),u=t(89239),h=t(36190),p=t(29473),qaReact=t(12115),uxStart=t(951019),uxLocale=t(28366);function f(){let uxLang=(0,uxLocale.Ym)(),e=(0,i.c)("study"),r=(0,i.c)("common"),t=(0,i.c)("mistakes"),f=(0,i.k)(),m=(0,a.iZ)(),v=m.data?.active_course_id??null,j=(0,d.Z1)(v),x=(0,d.GX)(v),y=uxStart.useStart(v?[{course_id:v,kind:"review"},{course_id:v,kind:"practice"}]:[]),b=(0,s.rd)(),_=y.recoveryError==="NOTHING_TO_REVIEW"||"NOTHING_TO_REVIEW"===(0,l.xo)(y.error),qaStartGate=(0,qaReact.useRef)(!1);(0,qaReact.useEffect)(()=>{qaStartGate.current=!1},[y.accountOwner,y.accountEpoch]);function g(e,fresh=!1){if(!v||qaStartGate.current||y.isPending)return;qaStartGate.current=!0;y.mutate({course_id:v,kind:e,client_new:fresh===!0},{onSuccess:e=>{qaStartGate.current=!1;b.push(`/session/open?id=${encodeURIComponent(e.session_id)}`)},onError:e=>{qaStartGate.current=!1;(e?.code==="NOTHING_TO_REVIEW"||"NOTHING_TO_REVIEW"===(0,l.xo)(e))&&j.refetch()}})}return(0,n.jsxs)("section",{className:"stack-large",children:[(0,n.jsx)(h.O,{title:r("review"),detail:e("reviewIntro"),scene:"return",children:v&&(0,n.jsx)(u.$,{asChild:!0,variant:"secondary",children:(0,n.jsx)(s.N_,{href:"/review/mistakes",children:t("title")})})}),(0,n.jsx)(uxStart.RecoveryPanel,{controller:y,locale:uxLang,onAction:(kind,fresh)=>g(kind,fresh)}),j.data&&!j.isError&&j.data.memory_scope==="directional"&&Number.isSafeInteger(j.data.pending_concepts)&&j.data.pending_concepts>0&&(0,n.jsxs)("div",{className:"panel stack","data-yumi-directional-pending":"",children:[(0,n.jsx)("p",{className:"small muted",children:uxLang==="vi"?`Có ${j.data.pending_concepts} mục từ có ít nhất một kỹ năng cần hiệu chỉnh lịch ôn chiều này. Ôn lại bài đã hoàn thành trong khóa này.`:`For ${j.data.pending_concepts} entries, at least one skill needs recalibration in this direction. Revisit a completed lesson in this course.`}),(0,n.jsx)("div",{children:(0,n.jsx)(s.N_,{href:"/learn",prefetch:!1,className:"concept-action-chip",children:uxLang==="vi"?"Xem các bài học":"See course lessons"})})]}),v?j.isError?(0,n.jsx)(c.Xb,{retry:()=>void j.refetch()}):j.data?(0,n.jsxs)(n.Fragment,{children:[(0,n.jsxs)("dl",{className:"score-grid",children:[(0,n.jsxs)("div",{children:[(0,n.jsx)("dt",{children:e("dueNow")}),(0,n.jsx)("dd",{children:(0,n.jsx)("strong",{className:"mono-value",children:j.data.due_now})})]}),(0,n.jsxs)("div",{children:[(0,n.jsx)("dt",{children:e("dueToday")}),(0,n.jsx)("dd",{children:(0,n.jsx)("strong",{className:"mono-value",children:j.data.due_today})})]}),(0,n.jsxs)("div",{children:[(0,n.jsx)("dt",{children:e("learned")}),(0,n.jsx)("dd",{children:(0,n.jsx)("strong",{className:"mono-value",children:j.data.learned})})]})]}),(0,n.jsxs)("dl",{className:"review-secondary-stats",children:[(0,n.jsxs)("div",{children:[(0,n.jsx)("dt",{children:e("mature")}),(0,n.jsx)("dd",{children:(0,n.jsx)("strong",{className:"mono-value",children:f.number(j.data.mature)})})]}),(0,n.jsxs)("div",{children:[(0,n.jsx)("dt",{children:e("retention7d")}),(0,n.jsx)("dd",{children:null!==j.data.retention_7d?(0,n.jsx)("strong",{className:"mono-value",children:f.number(j.data.retention_7d,{style:"percent"})}):(0,n.jsxs)(n.Fragment,{children:[(0,n.jsx)("strong",{className:"mono-value","aria-label":e("retentionNeedsMore"),children:"—"}),(0,n.jsx)("span",{className:"small muted review-stat-caption",children:e("retentionNeedsMore")})]})})]})]}),(0,n.jsxs)("div",{className:"panel stack review-action-card",children:[!(y.isError&&_)&&(0,n.jsx)("p",{className:"review-action-summary muted",children:j.data.due_now>0?e("reviewReady",{count:j.data.due_now}):e("nothingDue")}),(0,n.jsxs)("div",{className:"line",children:[(0,n.jsx)(u.$,{disabled:!j.data.due_now||y.isPending||y.blocksStart("review"),onClick:()=>g("review"),children:e("startReview")}),(0,n.jsx)(u.$,{variant:"secondary",disabled:!j.data.learned||y.isPending||y.blocksStart("practice"),onClick:()=>g("practice"),children:e("practice")})]}),y.isError&&!y.recoveryHandled&&(_?(0,n.jsx)("p",{role:"alert",className:"alert small",children:e("nothingDue")}):(0,n.jsx)(c.Xb,{}))]}),(0,n.jsx)(p.O,{words:x,userId:m.data?.id}),(0,n.jsxs)("div",{className:"panel between",children:[(0,n.jsxs)("div",{className:"stack",children:[(0,n.jsx)("h2",{children:e("recallSprintCta")}),(0,n.jsx)("p",{className:"small muted",children:e("recallSprintNote")})]}),(0,n.jsx)(u.$,{asChild:!0,variant:"secondary",children:(0,n.jsx)(s.N_,{href:"/play/recall",prefetch:!1,children:e("startSprintCta")})})]})]}):(0,n.jsx)(c.Rh,{}):(0,n.jsx)(s.N_,{href:"/onboarding",className:"text-link action-link",children:e("chooseCourse")})]})}},32747:(e,r,t)=>{"use strict";t.d(r,{F:()=>l});let n=e=>"boolean"==typeof e?`${e}`:0===e?"0":e,i=function(){for(var e,r,t=0,n="",i=arguments.length;t<i;t++)(e=arguments[t])&&(r=function e(r){var t,n,i="";if("string"==typeof r||"number"==typeof r)i+=r;else if("object"==typeof r)if(Array.isArray(r)){var l=r.length;for(t=0;t<l;t++)r[t]&&(n=e(r[t]))&&(i&&(i+=" "),i+=n)}else for(n in r)r[n]&&(i&&(i+=" "),i+=n);return i}(e))&&(n&&(n+=" "),n+=r);return n},l=(e,r)=>t=>{var l;if((null==r?void 0:r.variants)==null)return i(e,null==t?void 0:t.class,null==t?void 0:t.className);let{variants:s,defaultVariants:a}=r,o=Object.keys(s).map(e=>{let r=null==t?void 0:t[e],i=null==a?void 0:a[e];if(null===r)return null;let l=n(r)||n(i);return s[e][l]}),d=t&&Object.entries(t).reduce((e,r)=>{let[t,n]=r;return void 0===n||(e[t]=n),e},{});return i(e,o,null==r||null==(l=r.compoundVariants)?void 0:l.reduce((e,r)=>{let{class:t,className:n,...i}=r;return Object.entries(i).every(e=>{let[r,t]=e;return Array.isArray(t)?t.includes({...a,...d}[r]):({...a,...d})[r]===t})?[...e,t,n]:e},[]),null==t?void 0:t.class,null==t?void 0:t.className)}},36190:(e,r,t)=>{"use strict";t.d(r,{O:()=>o,t:()=>a});var n=t(95155),i=t(5772),l=t(64356),s=t.n(l);function a({scene:e}){return(0,n.jsx)(i.A,{"data-notebook-print":e,className:s().print,src:"/images/yumi-atlas/notebook-"+e+".svg",width:288,height:176,alt:"","aria-hidden":"true",unoptimized:!0})}function o({title:e,detail:r,scene:t,headingRef:i,children:l}){return(0,n.jsxs)("header",{className:s().heading,children:[(0,n.jsx)("h1",{ref:i,tabIndex:i?-1:void 0,children:e}),(0,n.jsx)(a,{scene:t}),(0,n.jsx)("p",{children:r}),l&&(0,n.jsx)("div",{className:s().actions,children:l})]})}},50910:(e,r,t)=>{"use strict";t.d(r,{c:()=>l,k:()=>s});var n=t(28366);function i(e,r){return(...e)=>{try{return r(...e)}catch{throw Error(void 0)}}}let l=i(0,n.c3),s=i(0,n.kc)},54850:(e,r,t)=>{"use strict";t.d(r,{DX:()=>p});var n=t(12115),i=t.t(n,2),l=Object.defineProperty,s=(e,r)=>l(e,"name",{value:r,configurable:!0});function a(e,r){if("function"==typeof e)return e(r);null!=e&&(e.current=r)}function o(...e){return r=>{let t=!1,n=e.map(e=>{let n=a(e,r);return t||"function"!=typeof n||(t=!0),n});if(t)return()=>{for(let r=0;r<n.length;r++){let t=n[r];"function"==typeof t?t():a(e[r],null)}}}}function d(...e){return n.useCallback(o(...e),e)}s(a,"setRef"),s(o,"composeRefs"),s(d,"useComposedRefs");var c=Object.defineProperty,u=(e,r)=>c(e,"name",{value:r,configurable:!0});function h(e){let r=n.forwardRef((r,t)=>{let{children:i,...l}=r,s=null,a=!1,o=[];i=g(i),n.Children.forEach(i,e=>{if(x(e)){a=!0;let r="child"in e.props?e.props.child:e.props.children;for(;b(r)&&"function"==typeof k;)r=k(r._payload);s=m(e,r),o.push(s?.props?.children)}else o.push(e)}),s?s=n.cloneElement(s,void 0,o):!a&&1===n.Children.count(i)&&n.isValidElement(i)&&(s=i);let c=s?j(s):void 0,u=d(t,c);if(!s){if(i||0===i)throw Error(a?E(e):w(e));return i}let h=v(l,s.props??{});return s.type!==n.Fragment&&(h.ref=t?u:c),n.cloneElement(s,h)});return r.displayName=`${e}.Slot`,r}u(h,"createSlot");var p=h("Slot"),f=Symbol.for("radix.slottable");u(function(e){let r=u(e=>"child"in e?e.children(e.child):e.children,"Slottable");return r.displayName=`${e}.Slottable`,r.__radixId=f,r},"createSlottable");var m=u((e,r)=>"child"in e.props?n.isValidElement(r)?n.cloneElement(r,void 0,e.props.children(r.props.children)):null:n.isValidElement(r)?r:null,"getSlottableElementFromSlottable");function v(e,r){let t={...r};for(let n in r){let i=e[n],l=r[n];/^on[A-Z]/.test(n)?i&&l?t[n]=(...e)=>{let r=l(...e);return i(...e),r}:i&&(t[n]=i):"style"===n?t[n]={...i,...l}:"className"===n?t[n]=[i,l].filter(Boolean).join(" "):"aria-describedby"===n&&(t[n]=N(l,i))}return{...e,...t}}function j(e){let r=Object.getOwnPropertyDescriptor(e.props,"ref")?.get,t=r&&"isReactWarning"in r&&r.isReactWarning;return t?e.ref:(t=(r=Object.getOwnPropertyDescriptor(e,"ref")?.get)&&"isReactWarning"in r&&r.isReactWarning)?e.props.ref:e.props.ref||e.ref}function x(e){return n.isValidElement(e)&&"function"==typeof e.type&&"__radixId"in e.type&&e.type.__radixId===f}u(v,"mergeProps"),u(j,"getElementRef"),u(x,"isSlottable");var y=Symbol.for("react.lazy");function b(e){return null!=e&&"object"==typeof e&&"$$typeof"in e&&e.$$typeof===y&&"_payload"in e&&_(e._payload)}function _(e){return"object"==typeof e&&null!==e&&"then"in e}function g(e){let r=e;for(;b(r)&&"function"==typeof k;)r=k(r._payload);return r}function N(...e){let r=new Set;for(let t of e)if("string"==typeof t)for(let e of String(t).trim().split(/\s+/))e&&r.add(e);return r.size>0?Array.from(r).join(" "):void 0}u(b,"isLazyComponent"),u(_,"isPromiseLike"),u(g,"useUnwrappedLazy"),u(N,"concatAriaDescribedby");var w=u(e=>`${e} failed to slot onto its children. Expected a single React element child or \`Slottable\`.`,"createSlotError"),E=u(e=>`${e} failed to slot onto its \`Slottable\`. Expected \`Slottable\` to receive a single React element child.`,"createSlottableError"),k=i[" use ".trim().toString()]},64356:e=>{e.exports={print:"notebook-prints_print__JIaPz",heading:"notebook-prints_heading__yJ6hi",actions:"notebook-prints_actions__yrtLP",aside:"notebook-prints_aside__1poRv"}},65595:(e,r,t)=>{Promise.resolve().then(t.t.bind(t,4623,23)),Promise.resolve().then(t.bind(t,3572))},951019:(module,exports,require)=>{
// Scoped, non-secret start intent state. Only the distinct keyed API route is ever used.
const React=require(12115), jsx=require(95155), q=require(35625), mut=require(48934), auth=require(25804), api=require(24253), authMemory=require(59196);
const START_PATH='/v1/sessions/idempotent', SESSION_PATH='/v1/sessions/{session_id}';
const SALT='yumi:session-start:v1:salt', PREFIX='yumi:session-start:v1:';
const LEGACY_SALT='yumi:legacy-resume:v2:salt', LEGACY_PREFIX='yumi:legacy-resume:v2:';
const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/u;
const NONCE=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;
const HEX=/^[0-9a-f]{64}$/u;
const KINDS=new Set(['lesson','review','practice']);
const STATES=new Set(['pending','ready','uncertain','conflict','expired','rejected','unsupported']);
const REASONS=new Set(['NEW','PENDING','UNKNOWN','BUSY','UNSUPPORTED','CONFLICT','EXPIRED','REJECTED','NOTHING_TO_REVIEW','COMPLETE','AUTH','UNCERTAIN','RATE_LIMIT','ABANDON_DENIED']);
const MAX_LOCAL_AGE=86400000, MAX_RETRY=9999*1000;
class StartError extends Error {constructor(code){super(code);this.name='SessionStartError';this.code=code;}}
function fail(code){throw new StartError(code);}
function uuid(value){return typeof value==='string'&&UUID.test(value);}
function frozenZone(value){
 if(typeof value!=='string'||!value||value.length>64||!/^[A-Za-z0-9_+/-]+$/u.test(value))fail('STORAGE');
 try{new Intl.DateTimeFormat('en',{timeZone:value}).format(0);}catch{fail('STORAGE');}
 return value;
}
function intentOf(value){
 if(!value||!KINDS.has(value.kind)||!uuid(value.course_id))fail('INPUT');
 if(value.kind==='lesson'){if(!uuid(value.lesson_id))fail('INPUT');return {course_id:value.course_id,kind:'lesson',lesson_id:value.lesson_id};}
 if(value.lesson_id!=null)fail('INPUT');return {course_id:value.course_id,kind:value.kind};
}
async function hash(value){try{const bytes=new TextEncoder().encode(value);return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');}catch{fail('STORAGE');}}
function nonce(){try{const value=crypto.randomUUID();if(!NONCE.test(value))fail('STORAGE');return value;}catch{fail('STORAGE');}}
function storage(kind){try{return globalThis[kind];}catch{fail('STORAGE');}}
function put(s,key,value){try{s.setItem(key,value);if(s.getItem(key)!==value)fail('STORAGE');}catch{fail('STORAGE');}}
function saltFor(s,key){let value;try{value=s.getItem(key);}catch{fail('STORAGE');}if(value==null){value=nonce();put(s,key,value);}if(!NONCE.test(value))fail('STORAGE');return value;}
async function contextOf(owner,spec,kind='sessionStorage'){
 if(!uuid(owner))fail('AUTH');const s=storage(kind),legacy=kind==='localStorage',salt=saltFor(s,legacy?LEGACY_SALT:SALT),scope=await hash('yumi:scope:v1:'+salt+':'+owner),intent=await hash(JSON.stringify([scope,spec.course_id,spec.kind,spec.lesson_id||null]));
 return {storage:s,scope,intent,key:(legacy?LEGACY_PREFIX:PREFIX)+scope+':'+intent};
}
function canonicalWire(spec,tz,key,abandon){
 const result={client_tz:frozenZone(tz),course_id:spec.course_id,kind:spec.kind,...(spec.kind==='lesson'?{lesson_id:spec.lesson_id}:{}),allow_listen:false,allow_speak:false,client_nonce:key};
 if(abandon){if(!NONCE.test(abandon))fail('STORAGE');result.abandon_attempt_id=abandon;result.confirm_abandon=true;}
 return result;
}
function validRecord(data,ctx,spec){
 if(!data||Object.getPrototypeOf(data)!==Object.prototype||data.v!==1||data.scope!==ctx.scope||data.intent!==ctx.intent||data.kind!==spec.kind||!NONCE.test(data.nonce)||!HEX.test(data.bodyHash)||!STATES.has(data.state)||!REASONS.has(data.reason)||!Number.isSafeInteger(data.created)||data.created<1||data.created>Date.now()+5000||!Number.isSafeInteger(data.retryAt)||data.retryAt<0||data.retryAt>Date.now()+MAX_RETRY+5000)fail('STORAGE');
 frozenZone(data.tz);
 if(data.abandonId!=null&&!NONCE.test(data.abandonId))fail('STORAGE');
 if(data.state==='uncertain'&&!NONCE.test(data.recoveryId))fail('STORAGE');
 if(data.recoveryId!=null&&!NONCE.test(data.recoveryId))fail('STORAGE');
 const allowed=new Set(['v','scope','intent','kind','nonce','bodyHash','tz','created','state','reason','retryAt','abandonId','recoveryId']);
 if(Object.keys(data).some(k=>!allowed.has(k)))fail('STORAGE');
 return data;
}
function getRecord(ctx,spec){let raw;try{raw=ctx.storage.getItem(ctx.key);}catch{fail('STORAGE');}if(raw==null)return null;if(raw.length>1024)fail('STORAGE');let data;try{data=JSON.parse(raw);}catch{fail('STORAGE');}return validRecord(data,ctx,spec);}
function saveRecord(ctx,spec,record){validRecord(record,ctx,spec);const raw=JSON.stringify(record);if(raw.length>1024)fail('STORAGE');put(ctx.storage,ctx.key,raw);return record;}
function canNew(record){return !!record&&['ready','uncertain','conflict','expired','rejected'].includes(record.state);}
function retryTime(response,fallback=2){const h=response&&response.headers&&response.headers.get('Retry-After');const seconds=h&&/^\d{1,4}$/.test(h)?Math.max(1,Number(h)):fallback;return Date.now()+Math.min(MAX_RETRY,seconds*1000);}
function asCode(result){const value=result&&((result.error&&result.error.code)||(result.data&&result.data.code));return typeof value==='string'?value:'';}
// Local correlation only, NOT JWT validation/authentication. The server still verifies the bearer.
function tokenMatchesOwner(token,owner){
 try{
  if(typeof token!=='string'||token.length>16384||!uuid(owner))return false;
  const parts=token.split('.');if(parts.length!==3||parts.some(p=>!p)||parts[1].length>4096||!/^[A-Za-z0-9_-]+$/u.test(parts[1]))return false;
  const payload=parts[1].replace(/-/g,'+').replace(/_/g,'/');const decoded=atob(payload+'='.repeat((4-payload.length%4)%4));
  const claims=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(decoded,c=>c.charCodeAt(0))));
  return !!claims&&typeof claims.sub==='string'&&claims.sub===owner;
 }catch{return false;}
}
function verifiedToken(owner){const token=authMemory.iD();if(!tokenMatchesOwner(token,owner))fail('AUTH');return token;}
function sameOwner(client,owner,token){return client.getQueryData(auth.ue)?.id===owner&&typeof token==='string'&&authMemory.iD()===token&&tokenMatchesOwner(token,owner);}
function ownerCheck(client,owner,token){if(!sameOwner(client,owner,token))fail('AUTH');}
async function boundedCall(method,url,opts){const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),30000);try{return await api.Mf[method](url,{...opts,signal:ctrl.signal});}finally{clearTimeout(timer);}}
function ownedSession(session,spec,id){
 if(!session||!uuid(session.session_id)||(id&&session.session_id!==id)||session.course_id!==spec.course_id||session.kind!==spec.kind||((spec.kind==='lesson')?session.lesson_id!==spec.lesson_id:session.lesson_id!=null)||typeof session.status!=='string')return false;
 return true;
}
function activeSession(session,spec,id){return ownedSession(session,spec,id)&&session.status==='active'&&typeof session.expires_at==='string'&&Date.parse(session.expires_at)>Date.now()&&Array.isArray(session.exercises)&&Array.isArray(session.results);}
// Existing legacy lesson resume only. Migrate exact owned pointer to hashed install scope after successful GET and readback.
async function resumeLegacy(client,owner,spec,token){
 if(spec.kind!=='lesson')return null;
 let ctx=null,s=null,oldKey='yumi:lesson-session:v1:'+owner+':'+spec.course_id+':'+spec.lesson_id;
 try{s=storage('localStorage');ctx=await contextOf(owner,spec,'localStorage');}catch{fail('LEGACY_UNKNOWN');}ownerCheck(client,owner,token);
 let raw=null,source=null;try{raw=s.getItem(ctx.key);source=raw==null?oldKey:ctx.key;if(raw==null)raw=s.getItem(oldKey);}catch{return null;}
 if(raw==null)return null;
 if(raw.length>256)fail('LEGACY_UNKNOWN');let saved;try{saved=JSON.parse(raw);}catch{fail('LEGACY_UNKNOWN');}
 if(!saved||!uuid(saved.id)||!Number.isSafeInteger(saved.until)||Object.keys(saved).some(k=>!['v','id','until'].includes(k)))fail('LEGACY_UNKNOWN');
 ownerCheck(client,owner,token);
 // Even an expired pointer is an exact historical known ID. Only explicit current own GET verifies it; no speculative start on failure.
 let result;try{result=await boundedCall('GET',SESSION_PATH,{params:{path:{session_id:saved.id}}});}catch{fail('LEGACY_UNKNOWN');}
 ownerCheck(client,owner,token);
 const status=result.response.status;
 if(status===404||status===410)return null; // old raw pointer is not erased without successful owned migration
 if(status!==200)fail('LEGACY_UNKNOWN');
 const session=result.data;if(!ownedSession(session,spec,saved.id))fail('LEGACY_UNKNOWN');
 if(!activeSession(session,spec,saved.id)){
    if(session.status==='completed'||(Number.isFinite(Date.parse(session.expires_at))&&Date.parse(session.expires_at)<=Date.now())){return null;}
    fail('LEGACY_UNKNOWN');
 }
 if(source===oldKey){try{const pointer=JSON.stringify({v:2,id:session.session_id,until:Date.parse(session.expires_at)});put(s,ctx.key,pointer);ownerCheck(client,owner,token);if(s.getItem(ctx.key)===pointer&&s.getItem(oldKey)===raw)s.removeItem(oldKey);}catch{/* The confirmed existing lesson remains usable; leave old pointer if migration couldn't be verified. */}}
 ownerCheck(client,owner,token);return session;
}
async function clearLegacyAfterKeyed(client,owner,spec,token){
 if(spec.kind!=='lesson')return;
 try{ownerCheck(client,owner,token);const ctx=await contextOf(owner,spec,'localStorage');ownerCheck(client,owner,token);const oldKey='yumi:lesson-session:v1:'+owner+':'+spec.course_id+':'+spec.lesson_id;for(const key of [ctx.key,oldKey]){const raw=ctx.storage.getItem(key);if(raw!=null&&ctx.storage.getItem(key)===raw)ctx.storage.removeItem(key);}}catch{/* Confirmed new session remains usable; never scan other keys. */}
}
async function startIntent(client,owner,input,token=verifiedToken(owner)){
 const spec=intentOf(input),fresh=input.client_new===true;ownerCheck(client,owner,token);
 const ctx=await contextOf(owner,spec);ownerCheck(client,owner,token);
 const run=async()=>{
  ownerCheck(client,owner,token);let record=getRecord(ctx,spec),abandon=null;
  if(record&&Date.now()-record.created>MAX_LOCAL_AGE&&record.state!=='uncertain')record=saveRecord(ctx,spec,{...record,state:'expired',reason:'EXPIRED',retryAt:0});
  if(fresh){if(!canNew(record))fail('NEW_NOT_SAFE');if(record.state==='uncertain')abandon=record.recoveryId;record=null;}
  if(!record){
   // Preserve only previously confirmed legacy lesson resume, and never silently create a second keyed intent.
   if(!fresh){const previous=await resumeLegacy(client,owner,spec,token);if(previous)return previous;}
   const tz=frozenZone(auth.qA()),key=nonce(),wire=canonicalWire(spec,tz,key,abandon);
   record={v:1,scope:ctx.scope,intent:ctx.intent,kind:spec.kind,nonce:key,bodyHash:await hash(JSON.stringify(wire)),tz,created:Date.now(),state:'pending',reason:'NEW',retryAt:0,...(abandon?{abandonId:abandon}:{})};
   ownerCheck(client,owner,token);saveRecord(ctx,spec,record); // MUST be durable before any POST.
  } else {
   if(['conflict','expired','rejected','uncertain'].includes(record.state))fail(record.reason);
   if(record.retryAt>Date.now())fail('WAIT');
  }
  const wire=canonicalWire(spec,record.tz,record.nonce,record.abandonId);
  if(await hash(JSON.stringify(wire))!==record.bodyHash)fail('STORAGE');
  ownerCheck(client,owner,token);let result;
  // Distinct route only. No capability probes, custom headers, legacy POST fallback or automatic retry.
  try{result=await boundedCall('POST',START_PATH,{body:wire});}catch{ownerCheck(client,owner,token);saveRecord(ctx,spec,{...record,state:'pending',reason:'UNKNOWN',retryAt:0});fail('UNKNOWN');}
  ownerCheck(client,owner,token);const status=result.response.status,code=asCode(result),data=result.data||result.error;
  const update=(state,reason,extra={})=>saveRecord(ctx,spec,{...record,state,reason,retryAt:0,...extra});
  if(status===200||status===201){
   if(activeSession(result.data,spec)){update('ready','NEW');await clearLegacyAfterKeyed(client,owner,spec,token);ownerCheck(client,owner,token);return result.data;}
   if(ownedSession(result.data,spec)&&result.data.status==='completed'){update('expired','COMPLETE');fail('COMPLETE');}
   update('pending','UNKNOWN');fail('UNKNOWN');
  }
  if(status===202&&code==='SESSION_START_PENDING'){update('pending','PENDING',{retryAt:retryTime(result.response)});fail('PENDING');}
  if(status===409&&code==='SESSION_START_UNCERTAIN'&&data&&NONCE.test(data.recovery_id)){update('uncertain','UNCERTAIN',{recoveryId:data.recovery_id});fail('UNCERTAIN');}
  if(status===429){update('pending','RATE_LIMIT',{retryAt:retryTime(result.response,30)});fail('WAIT');}
  if(status===409&&code==='SESSION_START_ABANDON_NOT_ALLOWED'){update('conflict','ABANDON_DENIED');fail('ABANDON_DENIED');}
  if(status===409&&code==='SESSION_START_KEY_CONFLICT'){update('conflict','CONFLICT');fail('CONFLICT');}
  if(status===409&&code==='SESSION_START_ALREADY_PENDING'){update('pending','BUSY',{retryAt:retryTime(result.response)});fail('BUSY');}
  if(status===410&&code==='SESSION_START_EXPIRED'){update('expired','EXPIRED');fail('EXPIRED');}
  if(status===404&&code!=='SESSION_START_REJECTED'){update('unsupported','UNSUPPORTED');fail('UNSUPPORTED');}
  if(status===401||status===403&&code!=='SESSION_START_REJECTED'){update('pending','AUTH');fail('AUTH');}
  if(status>=400&&status<500&&(code==='SESSION_START_REJECTED'||status===400||status===428)){
   const reason=data&&data.reason_code==='NOTHING_TO_REVIEW'?'NOTHING_TO_REVIEW':'REJECTED';update('rejected',reason);fail(reason);
  }
  update('pending','UNKNOWN');fail('UNKNOWN');
 };
 // Per-tab storage; cross-tab simultaneous starts are fenced by the server. Lock same scope+intent if available.
 const locks=globalThis.navigator?.locks;return locks?.request?locks.request('yumi:session-start:'+ctx.intent,run):run();
}
function useStart(intents){
 const client=(0,q.jE)(),profile=(0,auth.iZ)(),owner=profile.data?.id??null,currentToken=authMemory.iD(),epoch=React.useRef({token:currentToken,n:0}),dispatchToken=React.useRef(null);
 if(epoch.current.token!==currentToken)epoch.current={token:currentToken,n:epoch.current.n+1};
 const signature=JSON.stringify(intents),[records,setRecords]=React.useState([]),[storageError,setStorageError]=React.useState(false),[localError,setLocalError]=React.useState(null),recordsOwner=React.useRef(null),errorOwner=React.useRef(null);
 const refresh=React.useCallback(async()=>{
  if(!owner){setRecords([]);return;}
  try{const token=verifiedToken(owner),specs=JSON.parse(signature),next=[];ownerCheck(client,owner,token);
   for(const value of specs){const spec=intentOf(value),ctx=await contextOf(owner,spec);ownerCheck(client,owner,token);const record=getRecord(ctx,spec);if(record)next.push({...record,...(Date.now()-record.created>MAX_LOCAL_AGE&&record.state!=='uncertain'?{state:'expired',reason:'EXPIRED',retryAt:0}:{}),kind:spec.kind});}
   if(sameOwner(client,owner,token)){recordsOwner.current=owner;setRecords(next);setStorageError(false);}
  }catch(error){if(client.getQueryData(auth.ue)?.id===owner){recordsOwner.current=null;setRecords([]);errorOwner.current=owner;if(error instanceof StartError&&error.code==='AUTH'){setLocalError('AUTH');setStorageError(false);}else setStorageError(true);}}
 },[client,owner,signature,epoch.current.n]);
 React.useEffect(()=>{setRecords([]);setLocalError(null);void refresh();},[refresh]);
 const mutation=(0,mut.n)({retry:false,networkMode:'always',mutationFn:async value=>{
  errorOwner.current=owner;setLocalError(null);if(!owner)fail('AUTH');const token=verifiedToken(owner);dispatchToken.current=token;const spec=intentOf(value),allowed=JSON.parse(signature).some(x=>JSON.stringify(intentOf(x))===JSON.stringify(spec));if(!allowed)fail('INPUT');
  return startIntent(client,owner,value,token);
 },onSuccess:session=>{if(sameOwner(client,owner,dispatchToken.current))client.setQueryData(['session',session.session_id],session);},onError:error=>{if(client.getQueryData(auth.ue)?.id===owner){errorOwner.current=owner;setLocalError(error instanceof StartError?error.code:'UNKNOWN');}},onSettled:()=>{void refresh();}});
 // Avoid exposing stale other-account records during render; only count records from currently hydrated owner effect.
 React.useEffect(()=>{mutation.reset();},[owner,epoch.current.n]);
 const safeRecords=recordsOwner.current===owner&&tokenMatchesOwner(currentToken,owner)?records:[];
 const safeMutate=(value,opts={})=>{const captured=owner;let token;try{token=verifiedToken(captured);ownerCheck(client,captured,token);}catch{errorOwner.current=captured;setLocalError('AUTH');opts.onError?.(new StartError('AUTH'));return;}
  const abortUI=()=>{if(client.getQueryData(auth.ue)?.id===captured){errorOwner.current=captured;setLocalError('AUTH');}opts.onError?.(new StartError('AUTH'));};
  mutation.mutate(value,{...opts,onSuccess:(...args)=>{if(sameOwner(client,captured,token))opts.onSuccess?.(...args);else abortUI();},onError:(...args)=>{if(sameOwner(client,captured,token))opts.onError?.(...args);else abortUI();},onSettled:(...args)=>{if(sameOwner(client,captured,token))opts.onSettled?.(...args);}});};
 return {...mutation,mutate:safeMutate,accountOwner:owner,accountEpoch:epoch.current.n,recoveryRecords:safeRecords,recoveryError:errorOwner.current===owner?localError:null,storageError:errorOwner.current===owner&&storageError,hasRecord:kind=>safeRecords.some(r=>r.kind===kind),blocksStart:kind=>safeRecords.some(r=>r.kind===kind||["pending","uncertain","unsupported"].includes(r.state)),recoveryHandled:mutation.error instanceof StartError};
}
const messages={vi:{title:'Khôi phục yêu cầu phiên học',kind:{lesson:'Bài học',review:'Ôn tập',practice:'Luyện tập'},pending:'Yêu cầu đã gửi nhưng chưa xác nhận được phiên học. Kiểm tra lại cùng yêu cầu; không tạo phiên khác.',busy:'Một yêu cầu khác của tài khoản đang được xử lý. Hãy quay lại tab trước hoặc đợi rồi kiểm tra lại.',wait:'Máy chủ yêu cầu đợi thêm một chút rồi kiểm tra lại.',ready:'Yêu cầu trước đã được xác nhận. Mở lại phiên nếu còn hoạt động, hoặc chủ động bắt đầu phiên mới.',uncertain:'Máy chủ chưa thể xác nhận lần tạo trước. Phiên cũ có thể đã được tạo. Chỉ chọn phiên mới nếu anh/chị chấp nhận điều này.',conflict:'Thông tin yêu cầu không còn khớp với lần gửi cũ. Không tự động gửi phiên khác.',abandonDenied:'Mã xác nhận bỏ yêu cầu cũ không còn được chấp nhận. Nếu muốn, hãy xác nhận lại việc tạo phiên mới; máy chủ sẽ kiểm tra yêu cầu còn tồn tại.',expired:'Yêu cầu trước đã hết hạn hoặc phiên không còn mở. Có thể chủ động bắt đầu phiên mới.',rejected:'Máy chủ từ chối yêu cầu trước. Hãy kiểm tra lựa chọn trước khi bắt đầu phiên mới.',nothing:'Hiện không có mục phù hợp để ôn. Hãy học thêm hoặc thử phiên mới khi có dữ liệu.',unsupported:'Tính năng khôi phục phiên chưa sẵn sàng trên máy chủ. Tải lại trang hoặc thử lại cùng yêu cầu sau.',auth:'Phiên đăng nhập đã thay đổi. Đăng nhập đúng tài khoản rồi kiểm tra lại.',storage:'Không thể lưu an toàn mã yêu cầu trên trình duyệt. Không gửi phiên mới; kiểm tra bộ nhớ trang rồi thử lại.',legacy:'Chưa xác minh được phiên bài học đã lưu. Thử lại để khôi phục, không tự động tạo phiên mới.',retry:'Kiểm tra / thử lại cùng yêu cầu',resume:'Mở lại phiên trước',fresh:'Bắt đầu phiên mới',confirm:'Xác nhận bắt đầu phiên mới',cancel:'Hủy',warning:'Phiên trước có thể đã được tạo hoặc vẫn tồn tại. Xác nhận nếu muốn bắt đầu một phiên khác.',pendingWait:'Đang xử lý…'},en:{title:'Recover a session request',kind:{lesson:'Lesson',review:'Review',practice:'Practice'},pending:'The request was sent but the session is not confirmed. Check the same request; do not create another session.',busy:'Another request for this account is still being processed. Return to the earlier tab or wait and check again.',wait:'The server asks you to wait briefly before checking again.',ready:'The previous request was confirmed. Resume it if still active, or deliberately start a new session.',uncertain:'The server cannot confirm the earlier creation. A previous session may exist. Only start a new session if you accept that possibility.',conflict:'The saved request no longer matches the earlier request. Another session will not be created automatically.',abandonDenied:'The previous abandonment confirmation is no longer accepted. Deliberately confirm a new request if you wish; the server will check for unresolved attempts.',expired:'The previous request expired or the session is no longer active. You may deliberately start a new session.',rejected:'The server rejected the previous request. Check your choices before starting a new session.',nothing:'There are no matching items to review yet. Learn more or start a new session when data is available.',unsupported:'Session recovery is not available on the server yet. Reload or check the same request later.',auth:'The signed-in account changed. Sign in to the same account and check again.',storage:'The browser could not safely save the request key. No new session was sent; check site storage and try again.',legacy:'The saved lesson session could not be confirmed. Try recovering it again; no new session was created automatically.',retry:'Check / retry same request',resume:'Resume previous session',fresh:'Start new session',confirm:'Confirm new session',cancel:'Cancel',warning:'The earlier session may have been created or still exist. Confirm if you intend to start a different session.',pendingWait:'Processing…'}};
function RecoveryPanel({controller,locale,onAction}){
 const t=messages[locale==='vi'?'vi':'en'],[confirm,setConfirm]=React.useState(null),records=controller.recoveryRecords||[],local=controller.recoveryError;
 React.useEffect(()=>{if(!records.some(r=>r.intent===confirm&&canNew(r)))setConfirm(null);},[confirm,records]);
 if(!records.length&&!controller.storageError&&!local)return null;
 function text(record){if(record.state==='uncertain')return t.uncertain;if(record.state==='ready')return t.ready;if(record.state==='conflict')return record.reason==='ABANDON_DENIED'?t.abandonDenied:t.conflict;if(record.state==='expired')return t.expired;if(record.state==='unsupported')return t.unsupported;if(record.state==='rejected')return record.reason==='NOTHING_TO_REVIEW'?t.nothing:t.rejected;if(record.reason==='BUSY')return t.busy;if(record.reason==='AUTH')return t.auth;if(record.retryAt>Date.now()||local==='WAIT')return t.wait;return t.pending;}
 const standaloneError=controller.storageError||local==='STORAGE'||local==='INPUT'?t.storage:local==='LEGACY_UNKNOWN'?t.legacy:local==='AUTH'?t.auth:!records.length&&local?t.pending:null;
 return jsx.jsxs('section',{className:'panel stack','data-yumi-session-recovery':'v1','aria-label':t.title,children:[jsx.jsx('h2',{children:t.title}),standaloneError&&jsx.jsx('p',{role:'alert',children:standaloneError}),...records.map(record=>jsx.jsxs('div',{className:'stack','data-start-state':record.state,children:[jsx.jsx('strong',{children:t.kind[record.kind]}),jsx.jsx('p',{role:'status',className:'small',children:text(record)}),confirm===record.intent?jsx.jsxs('div',{className:'stack',children:[jsx.jsx('p',{role:'alert',children:t.warning}),jsx.jsxs('div',{className:'line',children:[jsx.jsx('button',{type:'button',className:'concept-action-chip',disabled:controller.isPending,onClick:()=>{setConfirm(null);onAction(record.kind,true);},children:t.confirm}),jsx.jsx('button',{type:'button',className:'concept-action-chip',onClick:()=>setConfirm(null),children:t.cancel})]})]}):jsx.jsxs('div',{className:'line',children:[!['uncertain','conflict','expired','rejected'].includes(record.state)&&jsx.jsx('button',{type:'button',className:'concept-action-chip',disabled:controller.isPending,onClick:()=>onAction(record.kind,false),children:controller.isPending?t.pendingWait:record.state==='ready'?t.resume:t.retry}),canNew(record)&&jsx.jsx('button',{type:'button',className:'concept-action-chip',disabled:controller.isPending,onClick:()=>setConfirm(record.intent),children:t.fresh})]})]},record.intent))]});
}
module.exports={useStart,RecoveryPanel};

}},e=>{e.O(0,[470,1848,3895,8437,5997,5153,2367,3561,8174,8441,3794,7358],()=>e(e.s=65595)),_N_E=e.O()}]);