(function(){"use strict";
const $=id=>document.getElementById(id),locale=document.documentElement.lang==="en"?"en":"vi", root=$("wordbank"), b=24;
const t=locale==="en"?["All topics","Loading…","Couldn’t load the material. Please try again.","No matches. Try a shorter search or another topic.","entries","words","sentences","Page","Vocabulary","Example sentence"]:["Mọi chủ đề","Đang mở dữ liệu…","Chưa mở được kho học. Hãy thử lại.","Không có mục phù hợp. Thử từ ngắn hơn hoặc đổi chủ đề.","mục","từ","câu","Trang","Từ vựng","Mẫu câu"];
const ix=/^\/wordbank-data\/[a-z0-9-]+\/index\.json$/, tag=/^[a-z0-9]+(?:-[a-z0-9]+)*$/, rowId=/^[A-Za-z0-9_-]{1,96}$/, path=/^topics\/[a-z0-9-]+-\d{3}\.json$/;
const plain=v=>v.normalize("NFD").toLowerCase().replace(/[\u0300-\u036f]/g,"").replace(/đ/g,"d").replace(/[\s-]+/g," ").trim();
const topicsEn=Object.freeze({"bien-nghe-ca":"Sea & fishing","cam-xuc":"Emotions","cam-xuc-y-kien":"Feelings & opinions","chao-hoi":"Greetings","chao-hoi-gioi-thieu":"Greetings & introductions","cho-mua-ban":"Markets & shopping","co-the":"Body","con-nguoi":"People","cong-dong":"Community","cong-dong-le-hoi":"Community & festivals","cong-nghe":"Technology","cong-viec":"Work","dai-tu":"Pronouns","di-lai":"Transport","di-lai-chi-duong":"Travel & directions","dich-vu-hanh-chinh":"Services & administration","dien-thoai-cong-nghe":"Phones & technology","do-an":"Food","do-an-nau-an":"Food & cooking","do-vat":"Objects","dong-vat":"Animals","gia-dinh":"Family","giai-tri":"Entertainment","hanh-dong":"Actions","ke-chuyen-ke-hoach":"Stories & plans","mau-sac":"Colors","mo-ta":"Descriptions","mo-ta-mau-sac-so-sanh":"Descriptions, colors & comparisons","mua-ban":"Buying & selling","nghe-nghiep":"Occupations","ngon-ngu":"Language","nha-cua":"Homes","nha-cua-sinh-hoat":"Home & daily life","noi-chon":"Places","nong-nghiep-vuon":"Farming & gardening","quan-ao":"Clothing","quan-ao-co-the":"Clothing & the body","so-dem":"Numbers","so-dem-do-luong":"Counting & measurement","thanh-pho-noi-chon":"Cities & places","the-thao":"Sports","the-thao-giai-tri":"Sports & entertainment","thien-nhien":"Nature","thoi-gian":"Time","thoi-gian-lich-hen":"Time & appointments","thoi-tiet":"Weather","thoi-tiet-thien-nhien":"Weather & nature","tien-bac":"Money","truong-hoc":"School","truong-hoc-hoc-tieng":"School & language learning","tu-de-hoi":"Question words","yeu-cau-cau-hoi-loi-khuyen":"Requests, questions & advice"});
const topicName=x=>locale==="en"?(Object.hasOwn(topicsEn,x.id)?topicsEn[x.id]:x.vi):x.vi;
const fmt=n=>new Intl.NumberFormat(locale).format(n), cache=new Map();
let index, active=[], hits=[], p=0, epoch=0, delay, cards, pos=0, topicChosen=false, packed;
const aggregate=Object.freeze({path:"/wordbank-static/v1/all-43370d34f2b8463d.gz",sha:"43370d34f2b8463d1b055119f43ecbcea61a604f706ece18cc75f8c649fbd594",size:327405,raw:1079749,edition:"bislearning-v1-fb4ad4a52f6ee19f"});
const create=(name,value,lang)=>{const e=document.createElement(name);e.textContent=value;if(lang)e.lang=lang;return e;};
const status=value=>{$("results-count").textContent=value;};
function must(x){if(!x)throw Error("Word bank integrity check failed");}
async function read(url,limit,signal) {
 const a=new URL(url,location.origin); must(a.origin===location.origin);
 const r=await fetch(a,{credentials:"omit",referrerPolicy:"no-referrer",redirect:"error",signal});
 must(r.ok&&r.url===a.href);
 const n=Number(r.headers.get("content-length"));must(!n||n<=limit);
 const raw=await r.arrayBuffer();must(raw.byteLength<=limit);return raw;
}
const decode=d=>JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(d));
const cachedIndex=Object.freeze({path:"/wordbank-static/v1/index-afbbca8ee01f.json",sha:"afbbca8ee01f3fc6926128d08490a9e4b4be380d18844a398f0e874a96d5a603",size:19435,original:"/wordbank-data/bislearning-v1-fb4ad4a52f6ee19f/index.json"});
async function readIndex(){
 if(root.dataset.index===cachedIndex.original){
   try{const raw=await read(cachedIndex.path,cachedIndex.size);must(raw.byteLength===cachedIndex.size && (await hash(raw))===cachedIndex.sha);return decode(raw);}catch(_){/* verify canonical fallback */}
 }
 return decode(await read(root.dataset.index,524288));
}
const hash=async d=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",d))).map(n=>n.toString(16).padStart(2,"0")).join("");
const num=n=>Number.isSafeInteger(n)&&n>=0;
function verify(m) {
 must(m&&m.v===1&&tag.test(m.edition)&&m.counts&&Array.isArray(m.topics)&&m.topics.length>0&&m.topics.length<128);
 const known=new Set(), paths=new Set();let w=0,s=0;
 for(const x of m.topics){
   must(x&&tag.test(x.id)&&!known.has(x.id)&&typeof x.vi==="string"&&x.vi.trim()&&x.vi.length<=140&&num(x.wordCount)&&num(x.sentenceCount)&&Array.isArray(x.files)&&x.files.length>0&&x.files.length<=100);
   known.add(x.id);w+=x.wordCount;s+=x.sentenceCount;let calc=0;
   for(const f of x.files){
      must(f&&path.test(f.path)&&f.path.startsWith("topics/"+x.id+"-")&&!paths.has(f.path)&&/^[0-9a-f]{64}$/.test(f.sha256)&&num(f.bytes)&&f.bytes>32&&f.bytes<1e6&&num(f.count)&&f.count>0&&f.count<=2500);
      paths.add(f.path);calc+=f.count;
   }
   must(calc===x.wordCount+x.sentenceCount);
 }
 must(m.counts.words===w&&m.counts.sentences===s&&w+s<20001);
}
function declareRow(r,x) {
  must(Array.isArray(r)&&r.length===4&&typeof r[0]==="string"&&rowId.test(r[0])&&(r[1]==="w"||r[1]==="s")&&[r[2],r[3]].every(v=>typeof v==="string"&&v.trim()&&v.length<=1500));
  const vi=plain(r[2]),bi=plain(r[3]);
  return {row:r,topic:topicName(x),vi,bi,key:vi+" "+bi};
}
let packedNetwork;
function preloadPack(){
 if(!packedNetwork)packedNetwork=read(aggregate.path,aggregate.size).catch(()=>null);
 return packedNetwork;
}
async function getPacked(topics){
  if(!packed)packed=(async()=>{
    must(typeof DecompressionStream==="function" && index.edition===aggregate.edition);
    const bytes=await preloadPack();
    must(bytes);
    must(bytes.byteLength===aggregate.size && (await hash(bytes))===aggregate.sha);
    const expanded=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
    must(expanded.byteLength===aggregate.raw);
    const groups=decode(expanded);
    must(Array.isArray(groups)&&groups.length===topics.length);
    const all=groups.flatMap((rows,i)=>{
      const x=topics[i];
      must(Array.isArray(rows)&&rows.length===x.wordCount+x.sentenceCount&&rows.filter(r=>r[1]==="w").length===x.wordCount);
      return rows.map(r=>declareRow(r,x));
    });
    must(new Set(all.map(x=>x.row[0])).size===all.length);
    return all;
  })();
  try{return await packed;}catch(e){packed=undefined;packedNetwork=undefined;throw e;}
}
async function get(x,f) {
 if(cache.has(f.path))return cache.get(f.path);
 const req=(async()=>{
  const raw=await read(new URL(f.path,new URL(root.dataset.index,location.origin)),f.bytes);
  must(raw.byteLength===f.bytes&&(await hash(raw))===f.sha256);
  const d=decode(raw); must(d&&d.v===1&&d.topic===x.id&&Array.isArray(d.rows)&&d.rows.length===f.count);
  return d.rows.map(r=>declareRow(r,x));
 })();cache.set(f.path,req);
 try{return await req;}catch(e){cache.delete(f.path);throw e;}
}
async function load(topics) {
 if(topics===index.topics && typeof DecompressionStream==="function"){try{return await getPacked(topics);}catch(_){/* validated shard fallback */}}
 const work=topics.flatMap(x=>x.files.map(f=>[x,f])), all=new Array(work.length);let i=0;
 await Promise.all(Array.from({length:Math.min(4,work.length)},async()=>{
  for(;;){const job=i++;if(job>=work.length)return;all[job]=await get(...work[job]);}
 }));
 const rows=all.flat();let words=0,sentences=0;
 for(const x of topics){words+=x.wordCount;sentences+=x.sentenceCount;}
 must(new Set(rows.map(x=>x.row[0])).size===rows.length&&rows.length===words+sentences&&rows.filter(x=>x.row[1]==="w").length===words);
 return rows;
}
function render() {
 const total=Math.max(1,Math.ceil(hits.length/b));p=Math.max(0,Math.min(total-1,p));
 const frag=document.createDocumentFragment();
 for(const x of hits.slice(p*b,(p+1)*b)){
  const item=create("li","");item.className="entry";
  item.append(create("small",(x.row[1]==="w"?t[8]:t[9])+" · "+x.topic),create("p",x.row[3],"bi"),create("p",x.row[2],"vi"));frag.appendChild(item);
 }
 $("results").replaceChildren(frag);
 $("empty").toggleAttribute("hidden",!!hits.length);$("empty").textContent=t[3];
 $("pagination").toggleAttribute("hidden",total===1);$("page").textContent=t[7]+" "+(p+1)+"/"+total;
 $("prev").disabled=p<=0;$("next").disabled=p>=total-1;$("study").disabled=!hits.length;
 status(fmt(hits.length)+" "+t[4]);
}
function filter() {
 if($("results").getAttribute("aria-busy")==="true")return;
 const q=plain($("find").value), terms=q?q.split(" "):[],kind=$("kind").value;
 hits=active.filter(x=>(kind==="all"||x.row[1]===kind)&&terms.every(term=>x.key.includes(term)));
 if(q){
   const grade=x=>{const word=x.row[1]==="w",a=x.vi,b=x.bi;
     if(a===q||b===q)return word?0:1;
     if(a.startsWith(q+" ")||b.startsWith(q+" "))return word?2:3;
     if((" "+a+" ").includes(" "+q+" ")||(" "+b+" ").includes(" "+q+" "))return word?4:5;
     return word?6:7;
   };
   hits.sort((x,y)=>grade(x)-grade(y));
 }
 p=0;render();
}
async function select() {
 const thisRun=++epoch,id=$("topic").value;
 active=[];hits=[];$("results").replaceChildren();$("results").setAttribute("aria-busy","true");
 $("empty").hidden=true;$("retry").hidden=true;$("pagination").hidden=true;$("study").disabled=true;status(t[1]);
 try{const next=await load(id==="all"?index.topics:index.topics.filter(x=>x.id===id));
     if(thisRun!==epoch)return;active=next;$("results").setAttribute("aria-busy","false");filter();
 }catch(e){if(thisRun===epoch){status(t[2]);$("retry").hidden=false;$("results").setAttribute("aria-busy","false");}}
}
function face() {
 const row=cards[pos].row,reverse=$("direction").value==="vi";
 const a=$("prompt"),z=$("answer");a.textContent=row[reverse?2:3];a.lang=reverse?"vi":"bi";
 z.textContent=row[reverse?3:2];z.lang=reverse?"bi":"vi";z.hidden=true;
 $("study-position").textContent=(pos+1)+"/"+cards.length;$("flip").disabled=false;$("study-next").disabled=true;
}
async function start() {
 status(t[1]);$("retry").hidden=true;
 try{
  must(ix.test(root.dataset.index)&&crypto.subtle);
  const params=new URLSearchParams(location.search), leadTopic=params.get("topic"), leadQuery=(params.get("q")||"").trim();
  if(typeof DecompressionStream==="function" && root.dataset.index===cachedIndex.original && (leadTopic==="all" || (leadQuery.length&&leadQuery.length<=$("find").maxLength&&!Object.hasOwn(topicsEn,leadTopic))))preloadPack();
  const m=await readIndex();verify(m);
  must(new URL(root.dataset.index,location.origin).pathname.split("/")[2]===m.edition);
  index=m;const list=$("topic");list.replaceChildren(new Option(t[0],"all"));
  for(const x of m.topics)list.append(new Option(topicName(x)+" ("+fmt(x.wordCount+x.sentenceCount)+")",x.id));
  const query = new URLSearchParams(location.search);
  const incomingSearch = (query.get("q") || "").trim();
  const initialSearch = incomingSearch.length <= $("find").maxLength ? incomingSearch : "";
  const id = query.get("topic");
  const kind = query.get("kind");
  topicChosen = id==="all" || m.topics.some(topic=>topic.id===id);
  $("find").value = initialSearch;
  $("kind").value = kind==="s" || kind==="w" ? kind : "all";
  list.value=topicChosen?id:initialSearch?"all":m.topics[0].id;$("totals").textContent=fmt(m.counts.words)+" "+t[5]+" · "+fmt(m.counts.sentences)+" "+t[6];
  $("filters").disabled=false;await select();
 }catch(e){status(t[2]);$("retry").hidden=false;}
}
$("kind").onchange=filter;
$("topic").onchange=()=>{topicChosen=true;select();};
const scheduleSearch=()=>{clearTimeout(delay);delay=setTimeout(()=>{
 const list=$("topic");
 if(!topicChosen && list.value!=="all" && plain($("find").value)){list.value="all";select();return;}
 filter();
},110);};
$("find").oninput=e=>{if(!e.isComposing)scheduleSearch();};
$("find").oncompositionend=scheduleSearch;
$("retry").onclick=()=>index?select():start();
$("prev").onclick=()=>{p--;render();if($("prev").disabled)$("next").focus();};
$("next").onclick=()=>{p++;render();if($("next").disabled)$("prev").focus();};
$("study").onclick=()=>{if(!hits.length)return;cards=hits.slice(p*b,p*b+8);pos=0;face();$("study-dialog").showModal();};
$("close-study").onclick=()=>{$("study-dialog").close();};
$("study-dialog").onclose=()=>$("study").focus();
$("direction").onchange=()=>{if(cards)face();};
$("flip").onclick=()=>{$("answer").hidden=false;$("flip").disabled=true;$("study-next").disabled=false;$("study-next").focus();};
$("study-next").onclick=()=>{pos=(pos+1)%cards.length;face();$("flip").focus();};
start();
}());