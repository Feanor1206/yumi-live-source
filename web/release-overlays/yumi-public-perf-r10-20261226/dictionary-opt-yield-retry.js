(self.webpackChunk_N_E=self.webpackChunk_N_E||[]).push([[9687],{1148:(e,t,r)=>{Promise.resolve().then(r.bind(r,72119))},4623:()=>{},29762:e=>{e.exports={gloss:"dictionary-readings_gloss__Yykul",variants:"dictionary-readings_variants__6_4_7"}},30432:e=>{e.exports={matches:"study-ink_matches__sMPPX",recall:"study-ink_recall__dGpHw",drawInk:"study-ink_drawInk__E_QIN"}},31885:(e,t,r)=>{"use strict";function n(e){let t=[...e];for(let e=t.length-1;e>0;e-=1){let r=Math.floor(Math.random()*(e+1));[t[e],t[r]]=[t[r],t[e]]}return t}r.d(t,{k:()=>n})},34762:(e,t,r)=>{"use strict";r.d(t,{A:()=>l});var n=r(95155),a=r(50910),i=r(12115),s=r(98009);function l({concept:e,coverLang:t=null,showAskYumi:r=!1,actions:c}){let o=(0,a.c)("player"),d=(0,a.c)("common"),u=(0,a.c)("study"),p=e.expressions.filter(e=>e.is_primary),[m,h]=(0,i.useState)(!1),x=p.find(e=>"bi"===e.lang)?.text??p[0]?.text??"",f=!!(r&&x||c);return(0,n.jsxs)("div",{className:f?"concept-view concept-view-split":"concept-view",children:[(0,n.jsx)("div",{className:"concept-terms",children:p.map((e,r)=>{let a=null!==t&&e.lang===t,i=a&&!m;return(0,n.jsxs)("div",{className:"between concept-row",children:[(0,n.jsxs)("div",{className:"concept-entry",children:[(0,n.jsx)("span",{className:"concept-lang-pill",children:d(e.lang)}),!i&&(0===r?(0,n.jsx)("strong",{className:"concept-headword",lang:e.lang,children:e.text}):(0,n.jsx)("span",{className:"concept-translation",lang:e.lang,children:e.text})),a&&(0,n.jsx)("button",{type:"button",className:i?"concept-cover-btn":"concept-action-chip concept-cover-toggle","aria-expanded":m,onClick:()=>h(e=>!e),children:i?u("tapToReveal"):u("hideAgain")},"cover-toggle")]}),e.audio[0]&&(0,n.jsx)("audio",{controls:!0,preload:"none","aria-label":i?o("listen"):`${o("listen")} ${e.text}`,src:e.audio[0].url})]},e.expression_id)})}),f&&(0,n.jsxs)("div",{className:"concept-actions",children:[r&&x&&(0,n.jsx)(s.F,{href:`/assistant?q=${encodeURIComponent(x)}`,query:x,mode:"ask",className:"concept-action-chip","aria-label":`${d("askYumi")}: ${x}`,children:d("askYumi")}),c]})]})}},36190:(e,t,r)=>{"use strict";r.d(t,{O:()=>c,t:()=>l});var n=r(95155),a=r(5772),i=r(64356),s=r.n(i);function l({scene:e}){return(0,n.jsx)(a.A,{"data-notebook-print":e,className:s().print,src:"/images/yumi-atlas/notebook-"+e+".svg",width:288,height:176,alt:"","aria-hidden":"true",unoptimized:!0})}function c({title:e,detail:t,scene:r,headingRef:a,children:i}){return(0,n.jsxs)("header",{className:s().heading,children:[(0,n.jsx)("h1",{ref:a,tabIndex:a?-1:void 0,children:e}),(0,n.jsx)(l,{scene:r}),(0,n.jsx)("p",{children:t}),i&&(0,n.jsx)("div",{className:s().actions,children:i})]})}},49207:(e,t,r)=>{"use strict";r.d(t,{$t:()=>i,Ci:()=>s,HV:()=>l,oy:()=>a});var n=r(31885);function a(e){let t=new Set,r=new Set,n=[];for(let{id:a,expressions:i}of e){let e=i.find(e=>"bi"===e.lang&&e.is_primary)?.text.trim(),s=i.find(e=>"vi"===e.lang&&e.is_primary)?.text.trim();if(!e||!s)continue;let l=e.normalize("NFC").toLowerCase(),c=s.normalize("NFC").toLowerCase();t.has(l)||r.has(c)||(t.add(l),r.add(c),n.push({id:a,bi:e,vi:s}))}return n}function i(e,t){let r=(0,n.k)(e).slice(0,t).flatMap(e=>["bi","vi"].map(t=>({id:`${e.id}:${t}`,pairId:e.id,lang:t,text:e[t]})));return{cards:(0,n.k)(r),open:[],matched:[],moves:0,feedback:null}}function s(e,t){if(2===e.open.length||e.open.includes(t))return e;let r=e.cards.find(e=>e.id===t);if(!r||e.matched.includes(r.pairId))return e;let n=e.cards.find(t=>t.id===e.open[0]);return n?n.pairId===r.pairId?{...e,open:[],matched:[...e.matched,r.pairId],moves:e.moves+1,feedback:"match"}:{...e,open:[n.id,t],moves:e.moves+1,feedback:"mismatch"}:{...e,open:[t],feedback:null}}function l(e,t){return e.open===t&&2===t.length?{...e,open:[]}:e}},62610:(e,t,r)=>{"use strict";r.d(t,{R7:()=>c,x0:()=>o});var n=r(49207),a=r(18502);r(77071);let i=a.w.concepts.filter(e=>"published"===e.status);function s(e){return`32c97ce8-3323-7000-8000-${e.toString(16).padStart(12,"0")}`}let l=null;function c(){if(l)return l.map(e=>({...e}));let e=0,t=new Map;for(let n of i){var r;let a=s(e+=1),i=n.expressions.map(t=>({expression_id:s(e+=1),lang:"vi"===t.lang?"vi":"bi",text:t.text,is_primary:!!t.is_primary,accepted_variants:"accepted_variants"in t&&Array.isArray(t.accepted_variants)?[...t.accepted_variants]:[],tokens:"tokens"in t&&Array.isArray(t.tokens)?[...t.tokens]:null,audio:[]}));t.set(n.external_id,{concept_id:a,kind:"phrase"===(r=n.kind)||"sentence"===r?r:"word",level:n.level??1,pos:"pos"in n?n.pos??null:null,gloss_en:n.gloss_en??null,expressions:i})}for(let e of i){if(!("links"in e)||!Array.isArray(e.links))continue;let r=t.get(e.external_id);if(!r)continue;let n=e.links.map(e=>t.get(e)?.concept_id).filter(e=>"string"==typeof e);n.length&&(r.linked_concept_ids=n)}return(l=[...t.values()]).map(e=>({...e}))}function o(){let e,t,r;return(e=(0,n.oy)(i.map(({external_id:e,expressions:t})=>({id:e,expressions:t}))),t=["halo","tankio tumas","wota","tata"],r=e=>{let r=t.indexOf(e.toLowerCase());return -1===r?100:r},e.sort((e,t)=>r(e.bi)-r(t.bi)).slice(0,4).map(({bi:e,vi:t})=>({bi:e,vi:t}))).map(e=>e.bi)}},64356:e=>{e.exports={print:"notebook-prints_print__JIaPz",heading:"notebook-prints_heading__yJ6hi",actions:"notebook-prints_actions__yrtLP",aside:"notebook-prints_aside__1poRv"}},72119:(e,t,r)=>{"use strict";r.r(t),r.d(t,{default:()=>Z});var n=r(95155),a=r(12115),i=r(73321);r(4623);var s=r(8026),l=r(41265),c=r(37206),o=r(50910),d=r(28366),u=r(35483);function p(e,t){let r="string"==typeof e&&e.length<=100?e.normalize("NFC").trim().replace(/\s+/gu," "):"";return{text:r,language:r&&("bi"===t||"vi"===t)?t:""}}var m=r(25804),h=r(75901),x=r(3750),f=r(22540),g=r(79548),j=r(89239),v=r(26378),y=r(34762),_=r(2239),k=r(97757),b=r.n(k);function w({term:e}){let t=(0,a.useId)(),r="currentColor",i="var(--folio-paper)";return(0,n.jsxs)("svg",{className:b().print,viewBox:"0 0 120 96",fill:"none","aria-hidden":"true",focusable:"false",children:[(0,n.jsx)("defs",{children:(0,n.jsx)("pattern",{id:t,width:"3.4",height:"3.4",patternUnits:"userSpaceOnUse",children:(0,n.jsx)("circle",{cx:".85",cy:".85",r:".72",fill:r})})}),(0,n.jsx)("circle",{cx:"68",cy:"49",r:"39",fill:`url(#${t})`,opacity:".42"}),"halo"===e?(0,n.jsxs)(n.Fragment,{children:[(0,n.jsx)("path",{d:"M68 36c18 0 32 9 32 22 0 7-4 13-12 17l3 12-17-9c-20 2-36-7-36-20s13-22 30-22Z",fill:i,stroke:r,strokeWidth:"2.4"}),(0,n.jsx)("path",{d:"M44 15c20 0 36 11 36 25S64 65 44 65l-6-.4-18 12 4-18C14 54 9 47 9 40c0-14 15-25 35-25Z",fill:r}),[30,44,58].map(e=>(0,n.jsx)("circle",{cx:e,cy:"40",r:"3",fill:i},e)),(0,n.jsx)("path",{d:"m85 50 7 2m-11 4 13 3m-16 3 12 3",stroke:r,strokeWidth:"1.5"})]}):"tankyu tumas"===e?(0,n.jsxs)(n.Fragment,{children:[(0,n.jsx)("path",{d:"M62 63C58 81 43 88 22 85c7-13 20-25 37-25m5 3c12-8 26-6 39 1-13 9-25 11-39 4",fill:r}),(0,n.jsx)("path",{d:"m31 81 22-13m22-3 18-1",stroke:i,strokeWidth:"1.5"}),(0,n.jsxs)("g",{transform:"translate(60 46)",children:[[0,72,144,216,288].map(e=>(0,n.jsxs)("g",{transform:`rotate(${e})`,children:[(0,n.jsx)("path",{d:"M0 4c-11-3-22-15-18-27 1-5 6-9 10-6 2-8 9-8 14-2 7 8 6 22-6 35Z",fill:i,stroke:r,strokeWidth:"1.8"}),(0,n.jsx)("path",{d:"M-10-23c1 10 4 17 10 25m-4-26c3 8 3 14 3 19",stroke:r,strokeWidth:"1.15"})]},e)),(0,n.jsx)("circle",{r:"5",fill:r}),(0,n.jsx)("path",{d:"M0 0 18-18",stroke:r,strokeWidth:"2.5"}),(0,n.jsx)("circle",{cx:"18",cy:"-18",r:"3.7",fill:r})]})]}):"wota"===e?(0,n.jsxs)(n.Fragment,{children:[(0,n.jsx)("path",{d:"M62 8c-5 17-26 35-26 51a25 25 0 0 0 50 0c0-16-16-31-24-51Z",fill:r}),(0,n.jsx)("path",{d:"M59 26c-1 8-15 23-16 33m3 8c2 5 5 8 10 9",stroke:i,strokeWidth:"2.4",strokeLinecap:"round"}),(0,n.jsxs)("g",{stroke:r,strokeWidth:"1.8",strokeLinecap:"round",children:[(0,n.jsx)("path",{d:"M24 61c-13 3-18 8-12 12 5 4 14 6 23 7m57-15c11 3 15 6 12 10-3 4-10 6-21 8"}),(0,n.jsx)("path",{d:"M18 83c16 7 45 10 69 4m9-2 7-3"})]})]}):"kakae"===e?(0,n.jsxs)(n.Fragment,{children:[(0,n.jsx)("path",{d:"M73 39c-2-14 6-27 23-32-1 18-7 29-23 32Z",fill:r}),(0,n.jsx)("path",{d:"M74 38 90 17",stroke:i,strokeWidth:"1.6"}),(0,n.jsx)("path",{d:"M19 52c-1 19 15 35 38 36 21 0 36-15 39-36Z",fill:r}),(0,n.jsx)("ellipse",{cx:"58",cy:"50",rx:"39",ry:"14",fill:i,stroke:r,strokeWidth:"2.5",transform:"rotate(-4 58 50)"}),(0,n.jsx)("ellipse",{cx:"58",cy:"51",rx:"31",ry:"8",fill:`url(#${t})`,transform:"rotate(-4 58 51)"}),(0,n.jsx)("path",{d:"m29 64 6 10m2-8 7 14m1-13 5 15m3-14 3 15m4-15 1 15m6-16-1 14m8-16-3 13m9-14-4 10",stroke:i,strokeWidth:"1.2"})]}):(0,n.jsx)("path",{d:"M31 18h56v60H31z M41 33h36m-36 12h26m-26 12h30",stroke:r,strokeWidth:"2.3"})]})}function N({terms:e,label:t,onLookUp:r}){return(0,n.jsxs)("div",{className:"panel stack dictionary-starters "+b().guide,children:[(0,n.jsx)("p",{className:"small muted",children:t}),(0,n.jsx)("div",{className:b().strip,role:"group","aria-label":t,children:e.map((e,t)=>(0,n.jsxs)("button",{className:b().folio,type:"button",lang:"bi","data-term":e,onClick:()=>r(e),children:[(0,n.jsxs)("span",{className:b().serial,"aria-hidden":"true",children:[String(t+1).padStart(2,"0")," / BI"]}),(0,n.jsx)(w,{term:e}),(0,n.jsxs)("span",{className:b().footer,children:[(0,n.jsx)("strong",{children:e}),(0,n.jsx)(_.fl,{"aria-hidden":"true"})]})]},e))})]})}var S=r(29762),z=r.n(S);function C(e){return e.trim().normalize("NFC").toLowerCase()}function E({concept:e,term:t}){let r=(0,o.c)("study"),a=(0,o.c)("common"),i=(0,d.Ym)(),s=["bi","vi"].map(t=>({lang:t,forms:function(e,t){let r=e.expressions.filter(e=>e.lang===t),n=new Set(r.filter(e=>e.is_primary).map(e=>C(e.text))),a=[];for(let e of r)for(let t of e.is_primary?e.accepted_variants:[e.text,...e.accepted_variants]){let e=C(t);!e||n.has(e)||(n.add(e),a.push(t.trim()))}return a}(e,t)})).filter(({forms:e})=>e.length>0),l=C(t),c=s.some(({forms:e})=>e.some(e=>C(e)===l));return(0,n.jsxs)(n.Fragment,{children:["en"===i&&e.gloss_en&&(0,n.jsxs)("p",{className:z().gloss,children:[(0,n.jsx)("span",{children:r("dictionaryEnglish")})," ",(0,n.jsx)("span",{lang:"en",children:e.gloss_en})]}),s.length>0&&(0,n.jsxs)("details",{className:z().variants,open:c,children:[(0,n.jsx)("summary",{children:r("dictionaryForms")}),(0,n.jsx)("dl",{children:s.map(({lang:e,forms:t})=>(0,n.jsxs)("div",{children:[(0,n.jsx)("dt",{children:a(e)}),(0,n.jsx)("dd",{lang:e,children:t.join(" \xb7 ")})]},e))})]})]})}var A=r(36190),M=r(64356),P=r.n(M),W=r(30432),I=r.n(W);let R=(0,c.default)(()=>r.e(8146).then(r.bind(r,88146)),{loadableGenerated:{webpack:()=>[88146]},loading:()=>(0,n.jsx)(g.Rh,{})});var dyQ=r(26708),dyApi=r(24253),dyFetch=r(59196),dyBrowse=r(950372),dyCopy={"vi":{"browse":"Mở Kho từ","search":"Tra toàn bộ Kho từ","helper":"209 từ và 8.458 mẫu câu Bislama–Việt. Tra trực tiếp ngay trên trang này.","pending":"Đang tra mục từ luyện học…","empty":"Chưa có mục từ luyện học khớp. Kết quả tham khảo được hiển thị ở Kho từ phía trên.","failed":"Từ điển chưa phản hồi. Thử lại hoặc tra trong Kho từ.","retry":"Thử lại","placeholder":"Ví dụ: halo, nước"},"en":{"browse":"Open Wordbank","search":"Search full Wordbank","helper":"209 terms and 8,458 Bislama–Vietnamese examples. Search directly on this page.","pending":"Looking up learning entries…","empty":"No learning dictionary entry matched. See Wordbank reference results above.","failed":"The dictionary could not respond. Try again or search Wordbank.","retry":"Try again","placeholder":"For example: halo, nước"}};function useYumiDictionaryLookup(term,lang,limit=20){return (0,dyQ.I)({queryKey:["dictionary",term,lang,limit],enabled:!!term,staleTime:120000,retry:false,refetchOnWindowFocus:false,queryFn:async({signal})=>{const controller=new AbortController();const forward=()=>controller.abort(signal.reason);if(signal.aborted)forward();else signal.addEventListener("abort",forward,{once:true});const clock=setTimeout(()=>controller.abort(),8000);try{return (0,dyApi.Qp)(await dyApi.Qs.GET("/v1/dictionary",{params:{query:{q:term,lang:lang||void 0,limit}},fetch:dyFetch.de,credentials:"omit",signal:controller.signal})).items}finally{clearTimeout(clock);signal.removeEventListener("abort",forward)}}})}function O({initialQuery:e="",initialLanguage:t="",starterTerms:r=[]}){let i=(0,o.c)("study"),s=(0,o.c)("common"),locale=(0,d.Ym)()==="en"?"en":"vi",copy=dyCopy[locale],[draft,setDraft]=(0,a.useState)(e);let l=(0,a.useRef)(null),c=(0,a.useRef)(null),u=(0,a.useRef)(null),m=(0,a.useRef)(null),[x,f]=(0,a.useState)(()=>p(e,t)),y=useYumiDictionaryLookup(x.text,x.language),dyExact=dyBrowse.useApprovedExactMatches(x.text,x.language,y.data),_=!!(x.text&&y.data?.length===0&&!y.isError&&!dyExact.length);function k(e){var t;let r;l.current&&(l.current.value=e.text),setDraft(e.text),c.current&&(c.current.value=e.language);let n=(t=window.location.href,r=new URL(t),e.text?r.searchParams.set("q",e.text):r.searchParams.delete("q"),e.language&&e.text?r.searchParams.set("lang",e.language):r.searchParams.delete("lang"),r);n.href!==window.location.href&&window.history.pushState(null,"",n),f(t=>t.text===e.text&&t.language===e.language?t:e)}return(0,a.useEffect)(()=>{m.current&&!y.isPending&&u.current&&((document.activeElement===document.body||document.activeElement===m.current)&&(u.current.focus(),window.matchMedia?.("(max-width:440px)").matches&&u.current.scrollIntoView?.({block:"start",behavior:"auto"})),m.current=null)},[x,y.isPending]),(0,a.useEffect)(()=>{const r=p(e,t);l.current&&(l.current.value=r.text);setDraft(r.text);c.current&&(c.current.value=r.language);f(o=>o.text===r.text&&o.language===r.language?o:r)},[e,t]),(0,a.useEffect)(()=>{function e(){let e,t;m.current=null;let r=(e=new URLSearchParams(window.location.search),p((t=t=>{let r=e.getAll(t);return 1===r.length?r[0]:void 0})("q"),t("lang")));l.current&&(l.current.value=r.text),setDraft(r.text),c.current&&(c.current.value=r.language),f(r)}return window.addEventListener("popstate",e),()=>window.removeEventListener("popstate",e)},[]),(0,n.jsxs)("section",{className:"stack-large",children:[(0,n.jsx)(v.Y,{title:s("dictionary"),detail:x.text?(locale==="vi"?"Tra từ và mẫu câu Bislama–Việt.":"Search Bislama–Vietnamese terms and phrases."):i("dictionaryIntro")}),(0,n.jsxs)("form",{className:"panel dictionary-form",onSubmit:function(e){e.preventDefault(),m.current=window.matchMedia?.("(max-width:440px)").matches?document.activeElement:null,k(p(l.current?.value,c.current?.value))},role:"search","aria-label":s("dictionary"),method:"get",children:[(0,n.jsxs)("label",{className:"field",children:[(0,n.jsx)("span",{children:i("searchTerm")}),(0,n.jsx)("input",{ref:l,className:"control",name:"q",type:"search",enterKeyHint:"search",autoCapitalize:"none",spellCheck:!1,maxLength:100,defaultValue:e,placeholder:copy.placeholder,onChange:event=>setDraft(event.currentTarget.value)})]}),(0,n.jsxs)("label",{className:"field",children:[(0,n.jsx)("span",{children:i("searchLanguage")}),(0,n.jsxs)("select",{ref:c,className:"control",name:"lang",defaultValue:t,children:[(0,n.jsx)("option",{value:"",children:i("both")}),(0,n.jsx)("option",{value:"bi",children:s("bi")}),(0,n.jsx)("option",{value:"vi",children:s("vi")})]})]}),(0,n.jsxs)("div",{className:"line",children:[(0,n.jsx)(j.$,{type:"submit",children:i("search")}),x.text&&(0,n.jsx)(j.$,{type:"button",variant:"plain",onClick:function(){m.current=null,k({text:"",language:""}),l.current?.focus()},children:i("dictionaryNewLookup")})]})]}),!x.text&&(0,n.jsxs)("div",{className:"line",children:[(0,n.jsx)("a",{className:"concept-action-chip",href:"/"+locale+"/wordbank"+(p(draft,"").text?"?q="+encodeURIComponent(p(draft,"").text):""),children:p(draft,"").text?copy.search:copy.browse}),(0,n.jsx)("span",{className:"small muted",children:copy.helper})]}),!!x.text&&(0,n.jsx)("div",{role:"region","aria-label":i("dictionaryResultLabel"),ref:u,tabIndex:-1,className:"stack",children:[(0,n.jsx)(dyBrowse.ReferenceSearch,{term:x.text,language:x.language,locale},JSON.stringify([x.text,x.language])),(0,n.jsx)("h2",{children:locale==="vi"?"Mục từ luyện học":"Learning dictionary entries"}),y.isError?(0,n.jsxs)("div",{className:"panel stack",children:[(0,n.jsx)("p",{role:"alert",children:copy.failed}),(0,n.jsx)("div",{children:(0,n.jsx)(j.$,{type:"button",variant:"secondary",onClick:()=>void y.refetch(),children:copy.retry})})]}):y.isPending?(0,n.jsx)("p",{role:"status",className:"panel muted",children:copy.pending}):y.data.length?(0,n.jsx)(L,{query:x,initial:y.data},JSON.stringify([x.text,x.language])):(0,n.jsxs)("div",{className:"panel stack "+P().aside,children:[(0,n.jsx)("p",{role:"status",children:copy.empty}),(0,n.jsx)(A.t,{scene:"trail"}),x.language&&(0,n.jsx)("div",{children:(0,n.jsx)(j.$,{type:"button",variant:"secondary",onClick:()=>{m.current=document.activeElement,k({text:x.text,language:""})},children:i("dictionaryBoth")})})]})]}),(0,n.jsx)(dyBrowse.VocabularyBrowse,{locale}),(!x.text||_)&&r.length>0&&(0,n.jsx)(N,{label:i("trySearching"),terms:r,onLookUp:function(e){m.current=document.activeElement,k(p(e,c.current?.value==="vi"?"bi":c.current?.value))}})]})}function L({query:e,initial:t}){let r=(0,o.c)("study"),[i,s]=(0,a.useState)(!1),l=(0,a.useId)();return(0,n.jsxs)(n.Fragment,{children:[(0,n.jsx)("div",{id:l,className:"stack "+I().matches,children:i?(0,n.jsx)(F,{query:e,initial:t}):(0,n.jsx)($,{concepts:t,term:e.text})}),t.length>=20&&(0,n.jsx)("div",{children:(0,n.jsx)(j.$,{variant:"secondary","aria-expanded":i,"aria-controls":l,onClick:()=>s(!i),children:r(i?"dictionaryLess":"dictionaryMore")})})]})}function F({query:e,initial:t}){let r=(0,o.c)("study"),a=useYumiDictionaryLookup(e.text,e.language,50);return(0,n.jsxs)(n.Fragment,{children:[(0,n.jsx)($,{concepts:a.data??t,term:e.text}),a.isPending&&(0,n.jsx)(g.Rh,{}),a.isError&&(0,n.jsx)(g.Xb,{error:a.error,retry:()=>void a.refetch()}),a.data?.length===50&&(0,n.jsx)("p",{className:"small muted",children:r("dictionaryCap")})]})}function $({concepts:e,term:t}){let r=(0,o.c)("study"),i=(0,o.c)("mnemonics"),s=(0,a.useId)(),l=(0,m.iZ)(),c=l.data,d=!!c?.id&&!l.isPending&&!l.isError,[p,h]=(0,a.useState)(null),[j,v]=(0,a.useState)(null),_=(0,x.U7)(c?.id),k=(0,x.Xt)(c?.id),b=(0,x.Iu)(c?.id),w=(0,x.H5)(c?.id),N=k.isError||b.isError,S=N&&null!==j&&e.some(e=>e.concept_id===j),z=(0,a.useMemo)(()=>new Set((_.data??[]).map(e=>e.conceptId)),[_.data]),C=(0,a.useMemo)(()=>(0,f.lZ)(w.data??[]),[w.data]);return(0,n.jsxs)("section",{className:"stack",children:[(0,n.jsxs)("div",{className:"between",children:[(0,n.jsx)("p",{className:"small muted mono-value",role:"status",children:r("resultsShown",{count:e.length})}),d&&z.size>0&&(0,n.jsx)(u.N_,{href:"/play/recall?source=saved",prefetch:!1,className:"concept-action-chip",children:r("dictionaryPractise")})]}),l.isError&&(0,n.jsx)(g.Xb,{error:l.error,retry:()=>void l.refetch()}),N&&!S&&(0,n.jsx)("p",{role:"alert",className:"alert small",children:i("saveError")}),(0,n.jsx)("ul",{className:"panel divide",children:e.map(e=>{let a,l,o=(a=e.expressions.find(e=>"bi"===e.lang&&e.is_primary)??e.expressions.find(e=>"bi"===e.lang),l=e.expressions.find(e=>"vi"===e.lang&&e.is_primary)??e.expressions.find(e=>"vi"===e.lang),a&&l?{conceptId:e.concept_id,bi:a.text,vi:l.text,glossEn:e.gloss_en??void 0,audioUrl:a.audio[0]?.url}:null),u=d&&z.has(e.concept_id),m=d?C.get(e.concept_id):void 0,x=m?(0,f.tJ)(m):"",g=d&&p===e.concept_id,S=`${s}-${e.concept_id}`;return(0,n.jsxs)("li",{className:"word-list-item stack",children:[(0,n.jsx)(y.A,{concept:e,showAskYumi:!0,actions:d?(0,n.jsxs)(n.Fragment,{children:[o&&(0,n.jsx)("button",{type:"button",className:"concept-action-chip","aria-pressed":u,disabled:!d||_.isPending||k.isPending||b.isPending,onClick:()=>{k.reset?.(),b.reset?.(),v(e.concept_id),u?b.mutate(e.concept_id):k.mutate(o)},children:u?r("savedToRecall"):r("saveToRecall")}),(0,n.jsx)("button",{type:"button",className:"concept-action-chip","aria-expanded":g,disabled:!d||w.isPending,"aria-controls":g?S:void 0,onClick:()=>h(g?null:e.concept_id),children:m?i("edit"):i("add")})]}):null}),(0,n.jsx)(E,{concept:e,term:t}),N&&j===e.concept_id&&(0,n.jsx)("p",{role:"alert",className:"alert small",children:i("saveError")}),x&&!g&&(0,n.jsxs)("p",{className:"mnemonic-preview small",children:[(0,n.jsxs)("strong",{children:[i("title"),": "]}),x]}),g&&(0,n.jsx)("div",{id:S,children:(0,n.jsx)(R,{conceptId:e.concept_id,userId:c?.id,initial:m,onClose:()=>h(null)},c?.id??"guest")})]},e.concept_id)})})]})}var q=r(62610);function U(){let e=(0,i.useSearchParams)(),{text:t,language:r}=p(e.getAll("q").length===1?e.get("q"):void 0,e.getAll("lang").length===1?e.get("lang"):void 0);return(0,n.jsx)(s.AppProviders,{children:(0,n.jsx)(l.AppShell,{allowGuests:!0,children:(0,n.jsx)(dyBrowse.ApprovedCorpusProvider,{children:(0,n.jsx)(O,{initialQuery:t,initialLanguage:r,starterTerms:(0,q.x0)()})})})})}function Z(){const e=typeof document==="undefined"?"vi":document.documentElement.lang;return(0,n.jsx)(a.Suspense,{fallback:(0,n.jsx)("div",{role:"status","aria-busy":!0,className:"panel muted",children:e==="en"?"Loading the dictionary…":"Đang mở từ điển…"}),children:(0,n.jsx)(U,{})})}},950372:(module,exports,require)=>{"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ApprovedCorpusProvider = ApprovedCorpusProvider;
exports.useApprovedExactMatches = useApprovedExactMatches;
exports.ApprovedExactMatches = ApprovedExactMatches;
exports.VocabularyBrowse = VocabularyBrowse;
exports.ReferenceSearch = ReferenceSearch;
const jsx_runtime_1 = require(95155);
const react_1 = require(12115);
const manifestUrl = '/wordbank-static/v1/dictionary-browse-45fa8db31df0.json';
const stylesheet = '/wordbank-static/v1/dictionary-inline-ce3221b0233d.css';
const size = 8;
const words = ['Từ vựng', 'Vocabulary'];
const examples = ['Câu ví dụ', 'Example sentences'];
const corpus = [['Khám phá từ vựng', 'Explore vocabulary'], ['Chủ đề', 'Topic'], ['Tất cả chủ đề', 'All topics'], ['Đang tải Kho từ…', 'Loading vocabulary…'],
    ['Không tải được nội dung này.', 'This collection could not load.'], ['Thử lại', 'Try again'], ['Trang trước', 'Previous page'], ['Trang sau', 'Next page'],
    ['Chưa có nội dung trong chủ đề này.', 'No entries in this topic.'], ['Duyệt từ và câu Việt–Bislama ngay tại đây.', 'Browse Bislama terms and Vietnamese translations here.'],
    ['từ', 'terms'], ['câu', 'sentences'], ['Chọn một chủ đề để xem toàn bộ câu của chủ đề đó.', 'Choose a topic to see all its examples.']];
const topicId = /^[a-z0-9-]{1,90}$/u;
const topicFile = /^\/wordbank-data\/[a-z0-9-]+\/topics\/[a-z0-9-]+\.json$/u;
const isCount = (n) => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 && n <= 10000;
function isObject(value) {
    return !!value && typeof value === 'object' && !Array.isArray(value);
}
function isRow(row) {
    return Array.isArray(row) && row.length === 4 && typeof row[0] === 'string' &&
        (row[1] === 'w' || row[1] === 's') && typeof row[2] === 'string' && typeof row[3] === 'string';
}
function isManifest(data) {
    if (!isObject(data) || data.v !== 1 || !isObject(data.counts) || !isCount(data.counts.words) ||
        !isCount(data.counts.sentences) || !Array.isArray(data.topics) || data.topics.length > 100)
        return false;
    const ids = new Set();
    let words = 0, sentences = 0;
    for (const t of data.topics) {
        if (!isObject(t) || typeof t.id !== 'string' || !topicId.test(t.id) || ids.has(t.id) ||
            typeof t.vi !== 'string' || typeof t.en !== 'string' || !isCount(t.words) || !isCount(t.sentences) ||
            !Array.isArray(t.rows) || t.rows.length > 500 || !t.rows.every(isRow) ||
            t.rows.filter(r => r[1] === 'w').length !== t.words || !Array.isArray(t.files) ||
            t.files.length > 20 || t.files.length === 0 || !t.files.every(f => isObject(f) && typeof f.url === 'string' &&
            topicFile.test(f.url) && isCount(f.count)))
            return false;
        ids.add(t.id);
        words += t.words;
        sentences += t.sentences;
    }
    return words === data.counts.words && sentences === data.counts.sentences;
}
async function load(url, signal) {
    const r = await fetch(url, { credentials: 'omit', signal });
    if (!r.ok)
        throw Error('Content unavailable');
    return r.json();
}
const CorpusContext = (0, react_1.createContext)({ manifest: null, error: false, retry: 0, reload: () => { } });
function ApprovedCorpusProvider({ children }) {
    const [manifest, setManifest] = (0, react_1.useState)(null);
    const [error, setError] = (0, react_1.useState)(false);
    const [retry, reload] = (0, react_1.useState)(0);
    (0, react_1.useEffect)(() => {
        if (manifest)
            return;
        const c = new AbortController();
        const timer = setTimeout(() => c.abort(), 9000);
        let active = true;
        load(manifestUrl, c.signal).then(data => {
            if (!isManifest(data))
                throw Error('Unexpected collection');
            if (active)
                setManifest(data);
        }).catch(() => { if (active)
            setError(true); }).finally(() => clearTimeout(timer));
        return () => { active = false; clearTimeout(timer); c.abort(); };
    }, [manifest, retry]);
    return (0, jsx_runtime_1.jsx)(CorpusContext.Provider, { value: { manifest, error, retry, reload: () => { setError(false); reload(n => n + 1); } }, children: children });
}
const raw = (s) => s.normalize('NFC').trim().replace(/\s+/gu, ' ').toLowerCase();
const foldNormalized = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/[\u0111]/gu, 'd');
const folded = (s) => foldNormalized(raw(s));
function useApprovedExactMatches(term, language, remote) {
    const { manifest } = (0, react_1.useContext)(CorpusContext);
    if (!manifest || !term)
        return [];
    const q = raw(term);
    if (!q)
        return [];
    const all = manifest.topics.flatMap(t => t.rows.filter(row => row[1] === 'w'));
    const literal = all.filter(row => (language !== 'bi' && raw(row[2]) === q) || (language !== 'vi' && raw(row[3]) === q));
    // Accent-insensitive recovery only applies to unaccented Vietnamese input.
    // An explicitly accented query must not silently change into another word.
    // A nonaccented exact Bislama spelling still takes priority in both-languages mode.
    const pool = literal.length || language === 'bi' || folded(q) !== q ? literal : all.filter(row => folded(row[2]) === q);
    const seen = new Set();
    return pool.filter(row => {
        const vi = raw(row[2]), bi = raw(row[3]), key = JSON.stringify([vi, bi]);
        if (seen.has(key))
            return false;
        seen.add(key);
        return !remote?.some(({ expressions }) => expressions?.some(x => x.lang === 'vi' && raw(x.text) === vi) &&
            expressions?.some(x => x.lang === 'bi' && raw(x.text) === bi));
    });
}
function ApprovedExactMatches({ rows, locale }) {
    if (!rows.length)
        return null;
    return (0, jsx_runtime_1.jsxs)("div", { className: "panel stack yumi-browse", children: [(0, jsx_runtime_1.jsx)("h2", { children: locale === 'vi' ? 'K\u1ebft qu\u1ea3 t\u1eeb Kho t\u1eeb' : 'Matches from Wordbank' }), (0, jsx_runtime_1.jsx)("ul", { className: "yumi-browse-grid", "aria-label": locale === 'vi' ? 'T\u1eeb kh\u1edbp trong Kho t\u1eeb' : 'Wordbank exact entries', children: rows.map(([id, , vi, bi]) => (0, jsx_runtime_1.jsxs)("li", { children: [(0, jsx_runtime_1.jsx)("strong", { lang: "bi", children: bi }), (0, jsx_runtime_1.jsx)("span", { lang: "vi", children: vi })] }, id)) })] });
}
// Exact current reviewed Wordbank aggregate. Public reference only; no learner writes.
const referencePack = Object.freeze({ url: '/wordbank-static/v1/all-43370d34f2b8463d.gz', sha: '43370d34f2b8463d1b055119f43ecbcea61a604f706ece18cc75f8c649fbd594', bytes: 327405, rawBytes: 1079749, words: 209, sentences: 8458, topics: 52 });
let validatedReferencePromise, referenceNeedsFresh = false;
async function readReference(manifest) {
    if (validatedReferencePromise) return validatedReferencePromise;
    const task = (async () => {
        if (typeof DecompressionStream !== 'function' || !globalThis.crypto?.subtle || manifest.counts.words !== referencePack.words || manifest.counts.sentences !== referencePack.sentences || manifest.topics.length !== referencePack.topics) throw Error('Reference unavailable');
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 12000);
        try {
            const response = await fetch(referencePack.url, { credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', signal: controller.signal, cache: referenceNeedsFresh ? 'reload' : 'default' });
            if (!response.ok || response.url !== new URL(referencePack.url, location.origin).href) throw Error('Reference unavailable');
            const reader = response.body.getReader();
            const chunks = []; let total = 0;
            for (;;) {
                const { done, value } = await reader.read();
                if (done) break;
                total += value.byteLength;
                if (total > referencePack.bytes) { await reader.cancel(); throw Error('Reference size'); }
                chunks.push(value);
            }
            if (total !== referencePack.bytes) throw Error('Reference size');
            const compressed = new Uint8Array(total); let offset = 0;
            for (const chunk of chunks) { compressed.set(chunk, offset); offset += chunk.byteLength; }
            const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', compressed)), x => x.toString(16).padStart(2, '0')).join('');
            if (digest !== referencePack.sha) throw Error('Reference integrity');
            const expanded = await new Response(new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
            if (expanded.byteLength !== referencePack.rawBytes) throw Error('Reference size');
            const groups = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(expanded));
            if (!Array.isArray(groups) || groups.length !== referencePack.topics) throw Error('Reference shape');
            const seen = new Set(); let words = 0, sentences = 0;
            const result = []; let processed = 0;
            for (let index = 0; index < groups.length; index++) {
                const topic = manifest.topics[index], rows = groups[index];
                if (!Array.isArray(rows) || rows.length !== topic.words + topic.sentences || rows.filter(r => Array.isArray(r) && r[1] === 'w').length !== topic.words) throw Error('Reference topic');
                for (const row of rows) {
                    if (!isRow(row) || !/^[A-Za-z0-9_-]{1,96}$/u.test(row[0]) || seen.has(row[0]) || !row[2].trim() || !row[3].trim() || row[2].length > 1500 || row[3].length > 1500) throw Error('Reference row');
                    seen.add(row[0]); if (row[1] === 'w') words++; else sentences++;
                    const vi = raw(row[2]); result.push({ row, topic, bi: raw(row[3]), vi, viFold: foldNormalized(vi) });
                    if (++processed % 512 === 0) {
                        if (typeof globalThis.scheduler?.yield === 'function') await globalThis.scheduler.yield();
                        else await new Promise(resolve => setTimeout(resolve, 0));
                    }
                }
            }
            if (words !== referencePack.words || sentences !== referencePack.sentences) throw Error('Reference counts');
            return result;
        } finally { clearTimeout(timer); }
    })();
    validatedReferencePromise = task;
    try { const entries = await task; referenceNeedsFresh = false; return entries; } catch (error) { if (validatedReferencePromise === task) { validatedReferencePromise = undefined; referenceNeedsFresh = true; } throw error; }
}
function referenceGrade(field, plan) {
    const { query, prefix, parts } = plan;
    if (field === query) return 0;
    if (field.startsWith(prefix)) return 1;
    let at = field.indexOf(query);
    if (at !== -1) {
        for (; at !== -1; at = field.indexOf(query, at + 1)) {
            const end = at + query.length;
            if ((at === 0 || field[at - 1] === ' ') && (end === field.length || field[end] === ' ')) return 2;
        }
        return 3;
    }
    if (parts.length > 1 && parts.every(part => field.includes(part))) return 4;
    return 99;
}
function referenceMatches(entries, term, language) {
    const query = raw(term);
    if (!query) return [];
    const plan = { query, prefix: query + ' ', parts: query.split(/\s+/u) };
    const recover = folded(query) === query;
    const hits = [];
    for (const entry of entries) {
        let rank = 99;
        if (language !== 'vi') rank = Math.min(rank, referenceGrade(entry.bi, plan));
        if (language !== 'bi') {
            rank = Math.min(rank, referenceGrade(entry.vi, plan));
            if (recover) { const recovery = referenceGrade(entry.viFold, plan); if (recovery < 99) rank = Math.min(rank, recovery + 0.5); }
        }
        if (rank < 99) hits.push({ entry, rank });
    }
    return hits.sort((a, b) => a.rank - b.rank || Number(a.entry.row[1] !== 'w') - Number(b.entry.row[1] !== 'w')).map(hit => hit.entry);
}
function ReferenceSearch({ term, language, locale }) {
    const vi = locale === 'vi';
    const copy = vi ? {
        heading:'Kết quả Kho từ và mẫu câu', help:'209 từ, 8.458 mẫu câu Bislama–Việt. Mục tham khảo, không tính vào tiến độ học.', loading:'Đang tra toàn bộ Kho từ…', failed:'Chưa tải được toàn bộ Kho từ trong trang này. Bạn vẫn có thể mở Kho từ riêng hoặc thử lại.', retry:'Thử lại', open:'Mở Kho từ đầy đủ', none:'Không tìm thấy mục tham khảo phù hợp. Thử từ ngắn hơn hoặc đổi ngôn ngữ.', all:'Tất cả', words:'Từ', sentences:'Mẫu câu', categories:'Loại kết quả', found:'mục tham khảo', previous:'Trang trước', next:'Trang sau', word:'Từ vựng', sentence:'Mẫu câu'
    } : {
        heading:'Wordbank and example matches', help:'209 terms, 8,458 Bislama–Vietnamese examples. Reference only, not learning progress.', loading:'Searching the full Wordbank…', failed:'The full Wordbank could not load here. Open it separately or retry.', retry:'Try again', open:'Open full Wordbank', none:'No matching reference entry. Try a shorter query or change the lookup language.', all:'All', words:'Terms', sentences:'Examples', categories:'Result type', found:'reference entries', previous:'Previous page', next:'Next page', word:'Vocabulary', sentence:'Example sentence'
    };
    const { manifest, error: manifestError, reload: reloadManifest } = (0, react_1.useContext)(CorpusContext);
    const [entries, setEntries] = (0, react_1.useState)(null), [error, setError] = (0, react_1.useState)(false), [retry, setRetry] = (0, react_1.useState)(0), [mode, setMode] = (0, react_1.useState)('all'), [page, setPage] = (0, react_1.useState)(0);
    const localeFormat = new Intl.NumberFormat(vi ? 'vi-VN' : 'en-US');
    (0, react_1.useEffect)(() => {
        if (!manifest) return;
        let active = true; setError(false);
        readReference(manifest).then(rows => { if (active) setEntries(rows); }).catch(() => { if (active) setError(true); });
        return () => { active = false; };
    }, [manifest, retry]);
    const hits = (0, react_1.useMemo)(() => entries ? referenceMatches(entries, term, language) : [], [entries, term, language]);
    const shown = mode === 'all' ? hits : hits.filter(x => x.row[1] === mode);
    const per = 8, pages = Math.max(1, Math.ceil(shown.length / per)), current = Math.min(page, pages - 1), id = (0, react_1.useId)();
    const href = '/' + locale + '/wordbank?q=' + encodeURIComponent(term);
    const fallback = useApprovedExactMatches(term, language);
    const fmt = n => localeFormat.format(n);
    const choices = [['all', copy.all, hits.length], ['w', copy.words, hits.filter(x=>x.row[1]==='w').length], ['s', copy.sentences, hits.filter(x=>x.row[1]==='s').length]];
    const j = jsx_runtime_1;
    return (0,j.jsxs)('section',{className:'panel stack yumi-browse', 'aria-labelledby':id, 'data-yumi-full-reference':'v1', children:[
        (0,j.jsxs)('div',{className:'yumi-browse-head',children:[(0,j.jsxs)('div',{children:[(0,j.jsx)('h2',{id,children:copy.heading}),(0,j.jsx)('p',{className:'small muted',children:copy.help})]})]}),
        manifestError || error ? (0,j.jsxs)('div',{role:'alert',className:'stack',children:[(0,j.jsx)('p',{children:copy.failed}),(0,j.jsx)(ApprovedExactMatches,{rows:fallback,locale}),(0,j.jsx)('div',{children:(0,j.jsx)('button',{type:'button',className:'concept-action-chip',onClick:()=>{if(manifestError)reloadManifest();else {setError(false);setRetry(n=>n+1);}},children:copy.retry})})]}): !entries ? (0,j.jsx)('p',{role:'status',children:copy.loading}): (0,j.jsxs)(j.Fragment,{children:[
            (0,j.jsx)('div',{className:'yumi-browse-modes',role:'group','aria-label':copy.categories,children:choices.map(([key,label,n])=>(0,j.jsx)('button',{type:'button',className:'concept-action-chip','aria-pressed':mode===key,onClick:()=>{setMode(key);setPage(0);},children:label+' ('+fmt(n)+')'},key))}),
            (0,j.jsx)('p',{role:'status','aria-live':'polite',className:'sr-only',children:fmt(shown.length)+' '+copy.found}),
            !shown.length ? (0,j.jsx)('p',{children:copy.none}): (0,j.jsxs)(j.Fragment,{children:[
                (0,j.jsx)('ul',{className:'yumi-browse-grid',style:{gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,20rem),1fr))'},'aria-label':copy.heading,children:shown.slice(current*per,(current+1)*per).map(({row,topic})=>(0,j.jsxs)('li',{children:[(0,j.jsx)('small',{className:'muted',children:(row[1]==='w'?copy.word:copy.sentence)+' · '+topic[locale]}),(0,j.jsx)('strong',{lang:'bi',children:row[3]}),(0,j.jsx)('span',{lang:'vi',children:row[2]})]},row[0]))}),
                (0,j.jsxs)('div',{className:'yumi-browse-pages',children:[(0,j.jsx)('button',{type:'button',className:'concept-action-chip',disabled:current===0,onClick:()=>setPage(n=>Math.max(0,n-1)),children:copy.previous}),(0,j.jsx)('p',{role:'status',className:'small muted',children:fmt(current*per+1)+'–'+fmt(Math.min((current+1)*per,shown.length))+' / '+fmt(shown.length)}),(0,j.jsx)('button',{type:'button',className:'concept-action-chip',disabled:current+1>=pages,onClick:()=>setPage(n=>Math.min(pages-1,n+1)),children:copy.next})]})]})]}),(0,j.jsx)('div',{children:(0,j.jsx)('a',{className:'concept-action-chip',href,children:copy.open})})]});
}

function VocabularyBrowse({ locale }) {
    const lng = locale === 'vi' ? 0 : 1;
    const id = (0, react_1.useId)();
    const { manifest, error, reload: reloadManifest } = (0, react_1.useContext)(CorpusContext);
    const [mode, setMode] = (0, react_1.useState)('words');
    const [topic, setTopic] = (0, react_1.useState)('');
    const [page, setPage] = (0, react_1.useState)(0);
    const [bucket, setBucket] = (0, react_1.useState)(null);
    const [retry, reload] = (0, react_1.useState)(0);
    const topics = manifest?.topics.filter(t => t[mode] > 0) ?? [];
    const chosen = topics.find(t => t.id === topic) ?? (mode === 'sentences' ? topics[0] : undefined);
    const chosenId = chosen?.id;
    const sentenceMode = mode === 'sentences';
    (0, react_1.useEffect)(() => {
        if (!sentenceMode || !chosenId || !manifest)
            return;
        const selected = manifest.topics.find(t => t.id === chosenId);
        if (!selected || bucket?.key === chosenId)
            return;
        const c = new AbortController();
        const timer = setTimeout(() => c.abort(), 9000);
        let active = true;
        Promise.all(selected.files.map(async (f) => {
            if (!topicFile.test(f.url))
                throw Error('Unexpected topic file');
            return load(f.url, c.signal).then(part => {
                if (part.v !== 1 || part.topic !== chosenId || !Array.isArray(part.rows) || part.rows.length !== f.count || !part.rows.every(isRow))
                    throw Error('Unexpected topic');
                return part.rows;
            });
        })).then(parts => {
            const rows = parts.flat().filter(row => row[1] === 's');
            if (rows.length !== selected.sentences)
                throw Error('Incomplete topic');
            if (active)
                setBucket({ key: chosenId, rows });
        }).catch(() => { if (active) {
            c.abort();
            setBucket({ key: chosenId, rows: [], failed: true });
        } }).finally(() => clearTimeout(timer));
        return () => { active = false; clearTimeout(timer); c.abort(); };
    }, [sentenceMode, chosenId, manifest, retry, bucket]);
    const rows = sentenceMode ? (bucket?.key === chosenId ? bucket?.rows ?? [] : []) : (chosen ? [chosen] : topics).flatMap(t => t.rows.filter(r => r[1] === 'w'));
    const rowTotal = sentenceMode ? chosen?.sentences ?? 0 : rows.length;
    const pages = Math.max(1, Math.ceil(rowTotal / size));
    const current = Math.min(page, pages - 1);
    const failed = error || (sentenceMode && bucket?.key === chosenId && bucket?.failed);
    const pending = !failed && (!manifest || (sentenceMode && Boolean(chosenId) && bucket?.key !== chosenId));
    const fmt = (number) => number.toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US');
    const label = sentenceMode ? examples[lng] : words[lng];
    return (0, jsx_runtime_1.jsxs)("section", { "aria-labelledby": id + '-title', className: "panel stack yumi-browse", children: [(0, jsx_runtime_1.jsx)("link", { rel: "stylesheet", href: stylesheet, precedence: "default" }), (0, jsx_runtime_1.jsxs)("div", { className: "yumi-browse-head", children: [(0, jsx_runtime_1.jsxs)("div", { children: [(0, jsx_runtime_1.jsx)("h2", { id: id + '-title', children: corpus[0][lng] }), (0, jsx_runtime_1.jsx)("p", { className: "small muted", children: corpus[9][lng] })] }), manifest && (0, jsx_runtime_1.jsxs)("p", { className: "small yumi-browse-count", children: [fmt(manifest.counts.words), " ", corpus[10][lng], " \u00B7 ", fmt(manifest.counts.sentences), " ", corpus[11][lng]] })] }), (0, jsx_runtime_1.jsxs)("div", { className: "yumi-browse-controls", children: [(0, jsx_runtime_1.jsxs)("div", { role: "group", "aria-label": lng ? 'Entry type' : 'Loại nội dung', className: "yumi-browse-modes", children: [(0, jsx_runtime_1.jsx)("button", { className: "concept-action-chip", type: "button", "aria-pressed": !sentenceMode, onClick: () => { setMode('words'); setTopic(''); setPage(0); }, children: words[lng] }), (0, jsx_runtime_1.jsx)("button", { className: "concept-action-chip", type: "button", "aria-pressed": sentenceMode, onClick: () => { setMode('sentences'); setTopic(''); setPage(0); }, children: examples[lng] })] }), (0, jsx_runtime_1.jsxs)("label", { className: "field", children: [(0, jsx_runtime_1.jsx)("span", { children: corpus[1][lng] }), (0, jsx_runtime_1.jsxs)("select", { className: "control", value: chosen?.id ?? '', disabled: topics.length === 0, onChange: e => { setTopic(e.target.value); setPage(0); }, children: [!sentenceMode && (0, jsx_runtime_1.jsx)("option", { value: "", children: corpus[2][lng] }), topics.map(t => (0, jsx_runtime_1.jsxs)("option", { value: t.id, children: [t[locale], " (", fmt(t[mode]), ")"] }, t.id))] })] })] }), sentenceMode && (0, jsx_runtime_1.jsx)("p", { className: "small muted", children: corpus[12][lng] }), failed ? (0, jsx_runtime_1.jsxs)("div", { role: "alert", className: "stack", children: [(0, jsx_runtime_1.jsx)("p", { children: corpus[4][lng] }), (0, jsx_runtime_1.jsx)("div", { children: (0, jsx_runtime_1.jsx)("button", { type: "button", className: "concept-action-chip", onClick: () => { if (!manifest) {
                                reloadManifest();
                                return;
                            } setBucket(null); reload(n => n + 1); }, children: corpus[5][lng] }) })] }) : pending ? (0, jsx_runtime_1.jsx)("p", { role: "status", className: "small", children: corpus[3][lng] })
                : rows.length === 0 ? (0, jsx_runtime_1.jsx)("p", { role: "status", className: "small", children: corpus[8][lng] })
                    : (0, jsx_runtime_1.jsxs)(jsx_runtime_1.Fragment, { children: [(0, jsx_runtime_1.jsx)("ul", { className: "yumi-browse-grid", "aria-label": label, children: rows.slice(current * size, (current + 1) * size).map(([rowId, , vi, bi]) => (0, jsx_runtime_1.jsxs)("li", { children: [(0, jsx_runtime_1.jsx)("strong", { lang: "bi", children: bi }), (0, jsx_runtime_1.jsx)("span", { lang: "vi", children: vi })] }, rowId)) }), (0, jsx_runtime_1.jsxs)("div", { className: "yumi-browse-pages", children: [(0, jsx_runtime_1.jsx)("button", { className: "concept-action-chip", type: "button", disabled: current === 0, onClick: () => setPage(n => Math.max(0, n - 1)), children: corpus[6][lng] }), (0, jsx_runtime_1.jsxs)("p", { role: "status", className: "small muted", children: [fmt(current * size + 1), "\u2013", fmt(Math.min((current + 1) * size, rowTotal)), " / ", fmt(rowTotal)] }), (0, jsx_runtime_1.jsx)("button", { className: "concept-action-chip", type: "button", disabled: current + 1 >= pages, onClick: () => setPage(n => Math.min(pages - 1, n + 1)), children: corpus[7][lng] })] })] })] });
}
},77071:(e,t,r)=>{"use strict";r.d(t,{S8:()=>u,UV:()=>m,mr:()=>f,nK:()=>x,sS:()=>d,xo:()=>l});let n=/[\u2019\u2018\u02bc]/g,a=/[\u201c\u201d]/g,i=/[.,!?;:"()\u2026\u2013\u2014-]/g,s=/\s+/g,l=[{lang:"bi",variant:"tangkyu",canonical:"tankyu"},{lang:"bi",variant:"orait",canonical:"oraet"},{lang:"bi",variant:"blo",canonical:"blong"}];function c(e){let t=new Map;for(let r of e){if("bi"!==r.lang)continue;let e=r.variant.normalize("NFC").toLowerCase().trim(),n=r.canonical.normalize("NFC").toLowerCase().trim();e&&n&&t.set(e,n)}return t}let o=c(l);function d(e){return e.normalize("NFD").replace(/\p{Mn}/gu,"").replace(/đ/g,"d").replace(/Đ/g,"D").normalize("NFC")}function u(e,t,r=l){let d=e.normalize("NFC").toLowerCase().replace(n,"'").replace(a,'"').replace(i," ").replace(s," ").trim();if("bi"!==t||!d)return d;let p=r===l?o:c(r);return p.size?d.split(" ").map(e=>p.get(e)??e).join(" "):d}function p(e,t){if(e===t)return 0;let r=Array.from(e),n=Array.from(t),a=r.length,i=n.length;if(0===a)return i;if(0===i)return a;let s=Array.from({length:i+1},(e,t)=>t),l=Array(i+1).fill(0);for(let e=1;e<=a;e+=1){l[0]=e;let t=r[e-1];for(let e=1;e<=i;e+=1){let r=+(t!==n[e-1]),a=(s[e]??0)+1,i=(l[e-1]??0)+1,c=(s[e-1]??0)+r;l[e]=Math.min(a,i,c)}let a=s;s=l,l=a}return s[i]??0}function m(e,t){if(!e||!t||e===t)return!1;let r=e.split(" ").filter(Boolean),n=t.split(" ").filter(Boolean);if(r.length<2||r.length!==n.length)return!1;let a=[...r].sort(),i=[...n].sort();return a.every((e,t)=>e===i[t])}function h(e,t){let r=Array.from(e),n=Array.from(t),a=r.length,i=n.length,s=Array.from({length:a+1},()=>Array(i+1).fill(0));for(let e=1;e<=a;e+=1)for(let t=1;t<=i;t+=1)s[e][t]=r[e-1]===n[t-1]?s[e-1][t-1]+1:Math.max(s[e-1][t],s[e][t-1]);let l=[],c=a,o=i;for(;c>0||o>0;)c>0&&o>0&&r[c-1]===n[o-1]?(l.push({kind:"equal",text:r[c-1]}),c-=1,o-=1):o>0&&(0===c||s[c][o-1]>=s[c-1][o])?(l.push({kind:"ins",text:n[o-1]}),o-=1):(l.push({kind:"del",text:r[c-1]}),c-=1);l.reverse();let d=[];for(let e of l){let t=d.at(-1);t&&t.kind===e.kind?t.text+=e.text:d.push({...e})}return d}function x(e,t){let r=[],n=new Set,a=e=>{let t=e.trim();!t||n.has(t)||(n.add(t),r.push(t))};for(let r of e.expressions)if(r.lang===t)for(let e of(a(r.text),r.accepted_variants??[]))a(e);return r}function f({answer:e,accepted:t,lang:r,exerciseType:n="translate_typing",orthographyVariants:a=l}){let i=u(e,r,a),s=t.map(e=>({raw:e,normalized:u(e,r,a)})),c=s[0];if(!c)return{verdict:"incorrect",code:"WRONG_ANSWER",grade:1,normalizedAnswer:i,matchedExpected:"",distance:Array.from(i).length,isWordOrderSwap:!1,diff:h(i,"")};let o=s.find(e=>e.normalized===i);if(o)return{verdict:"correct",code:null,grade:3,normalizedAnswer:i,matchedExpected:o.raw,distance:0,isWordOrderSwap:!1,diff:h(i,o.normalized)};if("vi"===r){let e=d(i),t=s.find(t=>d(t.normalized)===e);if(t)return{verdict:"almost",code:"WRONG_DIACRITICS",grade:2,normalizedAnswer:i,matchedExpected:t.raw,distance:p(i,t.normalized),isWordOrderSwap:!1,diff:h(i,t.normalized)}}if("bi"===r&&"word_bank"!==n){let e=null;for(let t of s){let r=function(e){let t=Array.from(e).length;return t<4?0:t<=9?1:2}(t.normalized);if(0===r)continue;let n=p(i,t.normalized);n<=r&&(!e||n<e.distance)&&(e={raw:t.raw,normalized:t.normalized,distance:n})}if(e)return{verdict:"almost",code:"TYPO",grade:3,normalizedAnswer:i,matchedExpected:e.raw,distance:e.distance,isWordOrderSwap:!1,diff:h(i,e.normalized)}}let x=s.find(e=>m(i,e.normalized));if(x)return{verdict:"incorrect",code:"WRONG_ANSWER",grade:1,normalizedAnswer:i,matchedExpected:x.raw,distance:p(i,x.normalized),isWordOrderSwap:!0,diff:h(i,x.normalized)};let g={raw:c.raw,normalized:c.normalized,distance:p(i,c.normalized)};for(let e of s.slice(1)){let t=p(i,e.normalized);t<g.distance&&(g={raw:e.raw,normalized:e.normalized,distance:t})}return{verdict:"incorrect",code:"WRONG_ANSWER",grade:1,normalizedAnswer:i,matchedExpected:g.raw,distance:g.distance,isWordOrderSwap:!1,diff:h(i,g.normalized)}}},97757:e=>{e.exports={guide:"dictionary-folios_guide__0zHBD",strip:"dictionary-folios_strip__mAVrK",folio:"dictionary-folios_folio__ETBnO",serial:"dictionary-folios_serial__OxDZP",print:"dictionary-folios_print__OCPQb",footer:"dictionary-folios_footer__WP1UO"}}},e=>{e.O(0,[470,1848,3895,8437,5997,5153,2367,2105,2239,3561,2382,6802,8441,3794,7358],()=>e(e.s=1148)),_N_E=e.O()}]);