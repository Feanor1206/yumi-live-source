// Browser API subset of the SHA-pinned release/infra/routes.yaml (see verify-contract.mjs).
export const host='yumi.dieppie.id.vn';
export const origin='https://'+host;
export const listen=18480;
export const maxBody=16*1024;
export const maxResult=2*1024*1024;
export const releaseSha='57f5acec63affc628828c2cc71705485600afd71ecb64903bbee8753c91d37d7';
export const ports=Object.freeze({identity:18081,content:18082,session:18083,progress:18084,learner:18091});
export const idPattern='[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}';
const id=new RegExp('^'+idPattern+'$');
function literal(method,service,path,access,query='none') {
  const route='/api/'+service+'/v1'+path;
  return {method,service,route,access,query,isPattern:false};
}
function uuid(method,service,path) {
  return {...literal(method,service,path.replace('{id}',idPattern),'bearer'),isPattern:true};
}
export const rules=Object.freeze([
  literal('POST','identity','/auth/login','login'),
  literal('POST','identity','/auth/register','login'),
  literal('POST','identity','/auth/register-public','login'),
  literal('POST','identity','/auth/refresh','cookie'),
  literal('POST','identity','/auth/logout','cookie'),
  literal('GET','identity','/me','bearer'),
  literal('PATCH','identity','/me','bearer'),
  literal('PUT','identity','/me/password','bearer'),
  literal('GET','content','/courses','public'),
  uuid('GET','content','/courses/{id}/path'),
  uuid('GET','content','/lessons/{id}'),
  literal('GET','content','/concepts','bearer','concepts'),
  literal('GET','content','/dictionary','public','dictionary'),
  literal('POST','session','/sessions','bearer'),
  literal('POST','session','/sessions/idempotent','bearer'),
  uuid('GET','session','/sessions/{id}'),
  uuid('POST','session','/sessions/{id}/answers'),
  uuid('POST','session','/sessions/{id}/complete'),
  literal('GET','progress','/me/summary','bearer'),
  literal('GET','progress','/me/history','bearer','history'),
  uuid('GET','progress','/me/courses/{id}/completions'),
  literal('GET','learner','/me/stats','bearer','stats'),
  literal('GET','learner','/me/words','bearer','words'),
].map(Object.freeze));
const compiled=rules.map(r=>[r,r.isPattern?new RegExp('^'+r.route+'$'):null]);
const span=(a,b)=>s=>/^[1-9]\d{0,3}$/.test(s) && Number(s)>=a && Number(s)<=b;
const params=Object.freeze({
  none:{}, concepts:{ids:s=>s.split(',').length<=20 && s.split(',').every(v=>id.test(v))},
  dictionary:{q:s=>s.trim().length>0 && Array.from(s).length<=100, lang:s=>/^(bi|vi|en)$/.test(s), limit:span(1,50)},
  history:{days:span(1,365)}, stats:{course_id:s=>id.test(s)},
  words:{course_id:s=>id.test(s), sort:s=>/^(weakest|recent)$/.test(s), limit:span(1,50), cursor:s=>/^[A-Za-z0-9_=+./:-]{1,480}$/.test(s)},
});
const required=Object.freeze({concepts:'ids',dictionary:'q',stats:'course_id',words:'course_id'});
function queryOk(which,raw) {
  if(raw===null)return !required[which];
  if(!raw || /[?#]|%(?![a-fA-F0-9]{2})/.test(raw))return false;
  const shape=params[which], seen=new Set();
  for(const [k,v] of new URLSearchParams(raw)) {
    if(seen.has(k) || !Object.hasOwn(shape,k) || /[\u0000-\u001f\u007f\ufffd]/u.test(v) || !shape[k](v)) return false;
    seen.add(k);
  }
  return seen.size>0 && (!required[which] || seen.has(required[which]));
}
export function select(method,target) {
  if(typeof target!=='string'|| target.length>2048 || /[^\x21-\x7e]/.test(target))return null;
  const at=target.indexOf('?');
  const p=at<0?target:target.slice(0,at), q=at<0?null:target.slice(at+1);
  const found=compiled.find(([r,x])=>r.method===method && (x?x.test(p):r.route===p));
  if(!found || !queryOk(found[0].query,q))return null;
  const r=found[0];
  return {...r,requestTarget:target.slice(('/api/'+r.service).length)};
}
export function browserOrigin(method,originHeader,fetchSite) {
  if(originHeader!=null && originHeader!==origin)return false;
  if(fetchSite!=null && fetchSite!=='same-origin')return false;
  return method==='GET' || (originHeader===origin && fetchSite==='same-origin');
}
export const empty=(status)=>new Response(null,{status,headers:{
  'cache-control':'private, no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer',
}});
export function ingress(req) {
  const u=new URL(req.url);
  if(u.origin!==origin || !browserOrigin(req.method,req.headers.get('origin'),req.headers.get('sec-fetch-site'))) return null;
  return select(req.method,u.pathname+u.search);
}
