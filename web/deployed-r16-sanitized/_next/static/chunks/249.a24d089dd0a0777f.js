(self.webpackChunk_N_E=self.webpackChunk_N_E||[]).push([[249],{2084:(e,t,s)=>{"use strict";s.r(t),s.d(t,{YumiPetChat:()=>u});var a=s(95155);s(69666),s(2949);var i=s(12115),n=s(50910),r=s(8026),c=s(82648),l=s(35483),o=s(77047);function dyInstallChatModal(dialog,close,setModal,restore){
 const mq=window.matchMedia("(max-width: 639px)");
 const initialFocus=document.activeElement;
 const stage=dialog.closest(".yumi-pet-stage");
 const changed=new Map();
 const visible=el=>el instanceof HTMLElement&&el.isConnected&&el.getClientRects().length>0&&getComputedStyle(el).visibility!=="hidden"&&!el.closest("[inert]")&&!el.hasAttribute("disabled");
 const controls=()=>Array.from(dialog.querySelectorAll('a[href],button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex]:not([tabindex="-1"])')).filter(el=>visible(el)&&!el.closest('[aria-hidden="true"]')&&el.tabIndex>=0);
 const focusFirst=()=>{const first=controls()[0]||dialog.querySelector('h2[tabindex="-1"]');first?.focus({preventScroll:true})};
 const clearInert=()=>{for(const [el,before] of changed)el.inert=before;changed.clear()};
 const sync=()=>{
   setModal(mq.matches);
   clearInert();
   if(!mq.matches)return;
   const shell=document.querySelector(".yumi-shell");
   const targets=[...(shell&&!shell.contains(dialog)?[shell]:document.querySelectorAll('main#main-content, .site-header, .skip-link')), ...(stage?Array.from(stage.children).filter(el=>!el.contains(dialog)&&!el.classList.contains("yumi-pet-chat-backdrop")):[])];
   for(const el of targets){if(el instanceof HTMLElement&&!el.contains(dialog)&&!changed.has(el)){changed.set(el,el.inert);el.inert=true}}
 };
 const key=event=>{
   if(event.key==="Escape"){
     restore.requested=true;
     if(mq.matches){event.preventDefault();event.stopImmediatePropagation();close()}
     return;
   }
   // Global app shortcuts are background actions. Keep modal typing untouched.
   const target=event.target;
   const editable=target instanceof Element&&(target.closest("input,textarea,select")||target.isContentEditable);
   if(mq.matches&&!editable&&!event.metaKey&&!event.ctrlKey&&!event.altKey&&["?","y","/"].includes(event.key.toLowerCase())){
     event.preventDefault();event.stopImmediatePropagation();return;
   }
   if(!mq.matches||event.key!=="Tab")return;
   const items=controls(), first=items[0], last=items[items.length-1], active=document.activeElement;
   if(!first){event.preventDefault();focusFirst();return}
   if(event.shiftKey&&(active===first||active===dialog.querySelector('h2[tabindex="-1"]')||!dialog.contains(active))){event.preventDefault();last.focus()}
   else if(!event.shiftKey&&(active===last||!dialog.contains(active))){event.preventDefault();first.focus()}
 };
 const focus=event=>{if(mq.matches&&event.target instanceof Node&&!dialog.contains(event.target))focusFirst()};
 const pointer=event=>{if(event.target instanceof Element&&event.target.classList.contains("yumi-pet-chat-backdrop"))restore.requested=true};
 sync();mq.addEventListener("change",sync);
 document.addEventListener("keydown",key,true);document.addEventListener("focusin",focus,true);document.addEventListener("pointerdown",pointer,true);
 return ()=>{
   mq.removeEventListener("change",sync);document.removeEventListener("keydown",key,true);
   document.removeEventListener("focusin",focus,true);document.removeEventListener("pointerdown",pointer,true);clearInert();
   if(restore.requested)requestAnimationFrame(()=>{
      if(document.querySelector(".yumi-pet-chat"))return;
      const fallback=Array.from(document.querySelectorAll('.yumi-nav a[href$="/assistant"],.yumi-mobile-menu>button,.yumi-pet-trigger')).find(visible);
      const opener=visible(initialFocus)&&initialFocus!==document.body&&!dialog.contains(initialFocus)?initialFocus:fallback;
      opener?.focus({preventScroll:true});
   });
 };
}
function u({dialogId:e,locale:t,side:s,initialQuery:d,initialMode:h,requestKey:p,onBackToPet:m,onClose:y,onNavigate:f,onPoseChange:b,onBeat:v}){let x=(0,n.c)("pet"),j=(0,i.useId)(),g=(0,i.useRef)(null),[w,N]=(0,i.useState)(h),[k,S]=(0,i.useState)(d),[T,q]=(0,i.useState)(p),dyChatRef=(0,i.useRef)(null),dyRestore=(0,i.useRef)({requested:false}),dyClose=(0,i.useRef)(y),[dyModal,dySetModal]=(0,i.useState)(false);dyClose.current=y;(0,i.useEffect)(()=>{if(dyChatRef.current)return dyInstallChatModal(dyChatRef.current,()=>dyClose.current(),dySetModal,dyRestore.current)},[]);p!==T&&(q(p),N(h),S(d)),(0,i.useEffect)(()=>{g.current?.focus()},[p]);let C=function(e,t){let s=new URLSearchParams;if("ask"!==e)s.set("mode",e);else{let e=t.trim();e&&s.set("q",e)}let a=s.toString();return a?`/assistant?${a}`:"/assistant"}(w,k);return(0,a.jsxs)("div",{id:e,ref:dyChatRef,role:"dialog","aria-modal":dyModal,"aria-labelledby":j,className:"yumi-pet-chat","data-side":s,children:[(0,a.jsxs)("header",{className:"yumi-pet-chat-head",children:[(0,a.jsxs)("div",{className:"yumi-pet-chat-brand",children:[(0,a.jsx)("span",{className:"yumi-pet-chat-badge","aria-hidden":"true",children:(0,a.jsx)("img",{src:o.W.wave,alt:"",width:36,height:36,draggable:!1,decoding:"async",className:"yumi-pet-chat-avatar"})}),(0,a.jsxs)("div",{className:"yumi-pet-chat-titles",children:[(0,a.jsx)("h2",{ref:g,id:j,tabIndex:-1,className:"yumi-pet-chat-title",children:x("chatTitle")}),(0,a.jsx)("p",{className:"yumi-pet-chat-subtitle",children:x("chatSubtitle")})]})]}),(0,a.jsxs)("div",{className:"yumi-pet-chat-controls",children:[(0,a.jsx)("button",{type:"button",className:"yumi-pet-chat-icon-btn","aria-label":x("backToPet"),title:x("backToPet"),onClick:m,children:(0,a.jsx)("svg",{viewBox:"0 0 20 20",width:"18",height:"18",fill:"none",stroke:"currentColor",strokeWidth:"2",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true",focusable:"false",children:(0,a.jsx)("path",{d:"M12.5 5L7.5 10l5 5"})})}),(0,a.jsx)(l.N_,{href:C,prefetch:!1,className:"yumi-pet-chat-icon-btn","aria-label":x("expandAssistant"),title:x("expandAssistant"),onClick:f,children:(0,a.jsxs)("svg",{viewBox:"0 0 20 20",width:"17",height:"17",fill:"none",stroke:"currentColor",strokeWidth:"1.9",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true",focusable:"false",children:[(0,a.jsx)("path",{d:"M11.5 3.5h5v5"}),(0,a.jsx)("path",{d:"M16.5 3.5l-6.5 6.5"}),(0,a.jsx)("path",{d:"M9 4.5H5a1.5 1.5 0 0 0-1.5 1.5v9A1.5 1.5 0 0 0 5 16.5h9a1.5 1.5 0 0 0 1.5-1.5v-4"})]})}),(0,a.jsx)("button",{type:"button",className:"yumi-pet-chat-icon-btn yumi-pet-chat-close","aria-label":x("closeChat"),title:x("closeChat"),onClick:()=>{dyRestore.current.requested=true;y()},children:(0,a.jsx)("span",{"aria-hidden":"true",children:"\xd7"})})]})]}),(0,a.jsx)("div",{className:"yumi-pet-chat-body",children:(0,a.jsx)(r.AppProviders,{children:(0,a.jsx)(c.Q,{locale:t,initialQuery:d,initialMode:h,requestKey:p,compact:!0,onPoseChange:b,onBeat:v,onNavigate:f,onModeChange:N,onQuerySubmitted:S})})})]})}},2949:()=>{},8026:(e,t,s)=>{"use strict";s.d(t,{AppProviders:()=>o});var a=s(95155),i=s(26430),n=s(35625),r=s(12115);function c(){return new i.E({defaultOptions:{queries:{retry:!1,refetchOnWindowFocus:!1}}})}let l=c();function o({children:e}){let[t]=(0,r.useState)(()=>l??c());return(0,a.jsx)(n.Ht,{client:t,children:e})}},72078:(e,t,s)=>{"use strict";s.d(t,{A8:()=>d,CO:()=>o.C,GQ:()=>y,Qf:()=>m,Z8:()=>o.Z,cc:()=>u,jJ:()=>f,tU:()=>p,th:()=>h});var a=s(26708),i=s(30143),n=s(35625),r=s(48934),c=s(24253),l=s(25804),o=s(85531);function u(e,t){return("en"===t?e?.en??e?.vi:e?.vi??e?.en)??""}function d(){return(0,a.I)({queryKey:["courses"],staleTime:6e4,queryFn:async()=>(0,c.Qp)(await c.Qs.GET("/v1/courses")).items})}function h(e){return(0,i.j)({queryKey:["progress","completions",e],queryFn:async({signal:t})=>(0,c.Qp)(await c.qB.GET("/v1/me/courses/{course_id}/completions",{params:{path:{course_id:e}},signal:t})).items})}function p(e,t=0){let s=e??"";return{path:(0,a.I)({queryKey:["courses",s,"path"],enabled:!!e,staleTime:6e4,queryFn:async()=>(0,c.Qp)(await c.Qs.GET("/v1/courses/{course_id}/path",{params:{path:{course_id:s}}}))}),completions:(0,a.I)({...h(s),enabled:!!e,refetchInterval:()=>Date.now()<t&&1e3})}}function m(e){return(0,a.I)({queryKey:["lessons",e],staleTime:6e4,queryFn:async()=>(0,c.Qp)(await c.Qs.GET("/v1/lessons/{lesson_id}",{params:{path:{lesson_id:e}}}))})}function y(){let e=(0,n.jE)();return(0,r.n)({mutationFn:async e=>(0,c.Qp)(await c.Mf.POST("/v1/sessions",{body:{client_tz:(0,l.qA)(),...e,allow_listen:!1,allow_speak:!1}})),onSuccess:t=>e.setQueryData(["session",t.session_id],t)})}function f(e=!0){return(0,a.I)({queryKey:["progress","summary"],enabled:e,queryFn:async()=>(0,c.Qp)(await c.qB.GET("/v1/me/summary"))})}},85531:(e,t,s)=>{"use strict";s.d(t,{C:()=>i,Z:()=>a});let a=[10,20,30,50];function i(e,t,s,a){let i=new Map((s??[]).map(e=>[e.day,e.xp])),n=function(e){if(/^\d{4}-\d{2}-\d{2}$/.test(e)){let t=new Date(`${e}T00:00:00Z`);if(!Number.isNaN(t.getTime())&&t.toISOString().slice(0,10)===e)return t}return new Date(`${new Date().toISOString().slice(0,10)}T00:00:00Z`)}(t),r=n.toISOString().slice(0,10),c=(n.getUTCDay()+6)%7,l=new Date(n.getTime()-864e5*c);return e.map((e,t)=>{let s=new Date(l.getTime()+864e5*t).toISOString().slice(0,10),n=s===r,c=(i.get(s)??0)>0||n&&a;return{label:e,date:s,isToday:n,completed:c}})}}}]);