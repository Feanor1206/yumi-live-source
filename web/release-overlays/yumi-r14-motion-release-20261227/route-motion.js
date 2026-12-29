/* Stateless UI motion only. Pathnames are memory-only; no storage, network, auth or focus writes. */
let uxRouteMotionPath=null,uxRouteMotionRun=null;
function uxRouteMotion(main,path,locale){
  if(typeof path!=="string"||typeof locale!=="string"||typeof window.matchMedia!=="function")return;
  const key=locale+"|"+path,previous=uxRouteMotionPath;
  uxRouteMotionPath=key;
  if(uxRouteMotionRun){uxRouteMotionRun();uxRouteMotionRun=null}
  if(!previous||previous===key||!main||typeof main.animate!=="function"||document.visibilityState!=="visible")return;
  const reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
  if(reduced.matches)return;
  // Large lists, user input and session pages move only their title, never rows or exercises.
  const titleOnly=["/dictionary","/words","/assistant","/lesson/open","/session/open","/session/done"].some(p=>path===p||path.startsWith(p+"/"));
  const target=titleOnly?main.querySelector("h1"):main;
  if(!target||!target.isConnected||!main.querySelector("h1"))return;
  const current=document.activeElement;
  if(current&&target.contains(current)&&current.matches("input,textarea,select,[contenteditable=true]"))return;
  let animation;
  try{animation=target.animate([
    {opacity: .94,transform:"translate3d(0,5px,0)"},
    {opacity: 1,transform:"translate3d(0,0,0)"}
  ],{duration:220,easing:"cubic-bezier(.22,1,.36,1)",fill:"none"});animation.id="yumi-r14-route"}catch{try{animation?.cancel()}catch{}return}
  let cleaned=false;
  function finish(cancel=false){
    if(cleaned)return;cleaned=true;
    main.removeEventListener("pointerdown",interact,true);
    main.removeEventListener("keydown",interact,true);
    reduced.removeEventListener?.("change",preference);
    window.removeEventListener("pagehide",hide);
    if(uxRouteMotionRun===cancelRun)uxRouteMotionRun=null;
    if(cancel){try{animation.cancel()}catch{}}
  }
  function cancelRun(){finish(true)}
  function interact(){cancelRun()}
  function preference(e){if(e.matches)cancelRun()}
  function hide(){cancelRun()}
  uxRouteMotionRun=cancelRun;
  main.addEventListener("pointerdown",interact,true);
  main.addEventListener("keydown",interact,true);
  reduced.addEventListener?.("change",preference);
  window.addEventListener("pagehide",hide,{once:true});
  animation.onfinish=()=>finish(false);animation.oncancel=()=>finish(false);
  return cancelRun;
}
