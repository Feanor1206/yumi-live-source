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
