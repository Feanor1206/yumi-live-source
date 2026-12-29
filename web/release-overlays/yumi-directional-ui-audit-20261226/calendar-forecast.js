function calendarForecast(words, now, timezone){
 if(!Number.isFinite(now)||typeof timezone!=='string'||timezone.length===0||timezone.length>100)return null;
 let format;
 try{format=new Intl.DateTimeFormat('en-GB',{timeZone:timezone,calendar:'gregory',numberingSystem:'latn',year:'numeric',month:'2-digit',day:'2-digit'});}catch{return null;}
 const dayIndex=value=>{
  if(!Number.isFinite(value))return null;
  const parts=Object.fromEntries(format.formatToParts(new Date(value)).map(p=>[p.type,p.value]));
  const year=Number(parts.year),month=Number(parts.month),day=Number(parts.day);
  if(!Number.isInteger(year)||!Number.isInteger(month)||!Number.isInteger(day))return null;
  // Calendar day ordinal, not elapsed24h: timezone offset/DST transitions are already resolved by Intl.
  const d=new Date(0);d.setUTCFullYear(year,month-1,day);d.setUTCHours(0,0,0,0);
  return d.getTime()/86400000;
 };
 const reference=dayIndex(now);if(reference===null)return null;
 const counts=Array(7).fill(0);let totalCards=0,beyondWindow=0;
 for(const word of words)for(const skill of word.skills){
  const ms=Date.parse(skill.due);if(!Number.isFinite(ms))continue;
  const day=dayIndex(ms);if(day===null)continue;
  const index=ms<=now?0:Math.max(0,day-reference);
  totalCards++;if(index<7)counts[index]++;else beyondWindow++;
 }
 const maxCount=Math.max(0,...counts);
 return {buckets:counts.map((count,dayOffset)=>({dayOffset,count,ratio:maxCount?count/maxCount:0})),maxCount,totalInWindow:counts.reduce((a,b)=>a+b,0),todayCount:counts[0],beyondWindow,totalCards};
}
