// Generated from pinned 20-route contract. Do not edit.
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

/** Keep this Worker private. Disable public routes, workers.dev and preview URLs. */

export default {
  async fetch(request, env) {
    const rule = ingress(request);
    if (!rule) return empty(404);
    const secret = env.YUMI_ORIGIN_GUARD;
    if (typeof secret !== 'string' || !/^[a-f0-9]{64}$/.test(secret) || !env.YUMI_ORIGIN)
      return empty(503);
    const ip = request.headers.get('x-yumi-client-ip');
    if (!ip || !/^[a-fA-F0-9.:]{2,45}$/.test(ip)) return empty(503);
    const u = new URL(request.url);
    const headers = new Headers({
      'x-yumi-origin-guard': secret,
      'x-yumi-public-scheme': 'https',
      'x-yumi-client-ip': ip,
    });
    for (const k of ['origin', 'sec-fetch-site', 'content-type']) {
      const v = request.headers.get(k);
      if (v !== null) headers.set(k, v);
    }
    // Forward only the cookies required by this route.
    if (rule.access === 'cookie') {
      const raw = request.headers.get('cookie') || '';
      const found = raw
        .split(';')
        .map((x) => x.trim())
        .filter((x) => x.startsWith('bl_refresh='));
      if (found.length !== 1 || !/^bl_refresh=[A-Za-z0-9_-]{43}$/.test(found[0])) return empty(401);
      headers.set('cookie', found[0]);
    } else if (rule.access === 'bearer') {
      const token = request.headers.get('authorization');
      if (
        !token ||
        token.length > 8192 ||
        !/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)
      )
        return empty(401);
      headers.set('authorization', token);
    }
    try {
      // The VPC binding fixes the connector and port.
      // The URL supplies the host and path.
      const req = new Request('http://127.0.0.1:18480' + u.pathname + u.search, {
        method: request.method,
        headers,
        body: request.body,
        redirect: 'manual',
      });
      const result = await env.YUMI_ORIGIN.fetch(req);
      if (result.status >= 300 && result.status < 400) return empty(502);
      const checked = result.headers.get('cache-control');
      if (checked !== 'private, no-store') return empty(502);
      return result;
    } catch {
      return empty(502);
    }
  },
};
