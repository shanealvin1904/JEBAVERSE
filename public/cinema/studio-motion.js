/* Fit real title lines to their stage; scroll and fitting never share a transform. */
function studioTitleFitSize(base,width,available){
 if(!Number.isFinite(base)||base<=0)return 0;
 if(!Number.isFinite(width)||width<=0||!Number.isFinite(available)||available<=0)return base;
 return Math.min(base,base*Math.max(1,available-2)/width);
}
(() => {
 const body=document.body,main=document.querySelector('#main');
 if(!main||!body.classList.contains('studio-edition'))return;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)'),titles=new Set(),stages=new Set(),widths=new WeakMap();
 let active=true,frame=null,needsScan=true,needsFit=true;
 const motion=()=>active&&!reduced.matches&&!document.hidden&&!body.classList.contains('motion-off')&&!body.classList.contains('brand-motion-off')&&!body.classList.contains('page-asleep');
 const number=value=>Number.parseFloat(value)||0;
 function lineWidth(line){
  try{const range=document.createRange();range.selectNodeContents(line);const width=range.getBoundingClientRect().width;range.detach?.();if(width>0)return width}catch{}
  return line.scrollWidth||line.getBoundingClientRect().width;
 }
 function fit(title){
  if(!title.isConnected)return;
  const stage=title.closest('.editorial-hero-grid')||title.closest('.type-feature');
  if(!stage)return;
  const lines=[...title.querySelectorAll('.studio-title-line')];if(!lines.length)return;
  title.classList.remove('studio-title-wrapped');title.style.removeProperty('--studio-title-size');
  const style=getComputedStyle(title),base=number(style.fontSize);
  const available=Math.min(title.clientWidth-number(style.paddingLeft)-number(style.paddingRight),stage.clientWidth);
  if(base<=0||available<=0)return;
  const minimum=Math.min(base,Math.max(16,number(style.getPropertyValue('--studio-title-min'))||18));
  for(let index=0;index<lines.length;index++)lines[index].style.setProperty('--studio-title-line-index',String(index));
  let size=base;
  for(let pass=0;pass<3;pass++){
   const widest=Math.max(...lines.map(lineWidth));
   if(widest<=available-1)break;
   const next=studioTitleFitSize(size,widest,available);
   if(next<minimum){size=minimum;title.style.setProperty('--studio-title-size',size.toFixed(2)+'px');title.classList.add('studio-title-wrapped');break;}
   if(Math.abs(size-next)<.05)break;
   size=next;title.style.setProperty('--studio-title-size',size.toFixed(2)+'px');
  }
 }
 function scrollTitles(){
  for(const title of titles){
   if(!title.isConnected)continue;
   if(!motion()){title.style.removeProperty('--studio-title-shift');continue;}
   const stage=title.closest('.editorial-hero-grid')||title.closest('.type-feature');if(!stage)continue;
   const rect=stage.getBoundingClientRect(),progress=Math.max(0,Math.min(1,-rect.top/Math.max(1,rect.height)));
   title.style.setProperty('--studio-title-shift',(-Math.min(10,rect.height*.02)*progress).toFixed(2)+'px');
  }
 }
 const resize=typeof ResizeObserver==='undefined'?null:new ResizeObserver(entries=>{
  let changed=false;
  for(const entry of entries){const width=entry.contentRect.width,previous=widths.get(entry.target);widths.set(entry.target,width);if(previous===undefined||Math.abs(previous-width)>.5)changed=true;}
  if(changed)schedule(true);
 });
 function scan(){
  for(const title of titles)if(!title.isConnected)titles.delete(title);
  for(const title of main.querySelectorAll('.studio-film-title'))titles.add(title);
  const current=new Set();
  for(const title of titles){const stage=title.closest('.editorial-hero-grid')||title.closest('.type-feature');if(stage)current.add(stage);}
  for(const stage of stages)if(!stage.isConnected||!current.has(stage)){resize?.unobserve(stage);stages.delete(stage);widths.delete(stage);}
  for(const stage of current)if(!stages.has(stage)){stages.add(stage);resize?.observe(stage);}
 }
 function update(){
  frame=null;if(!active||document.hidden)return;
  const scanNow=needsScan,fitNow=needsFit;needsScan=false;needsFit=false;
  if(scanNow)scan();
  if(fitNow)for(const title of titles)fit(title);
  scrollTitles();
 }
 function schedule(fitAgain=false,scanAgain=false){
  needsFit=needsFit||fitAgain;needsScan=needsScan||scanAgain;
  if(active&&!document.hidden&&frame===null)frame=requestAnimationFrame(update);
 }
 function settleMotion(){
  if(!motion()){
   for(const title of titles)title.style.removeProperty('--studio-title-shift');
   for(const figure of main.querySelectorAll('.type-feature.is-spotlight-changing'))figure.classList.remove('is-spotlight-changing');
  }
  schedule();
 }
 const content=new MutationObserver(()=>schedule(true,true)),preference=new MutationObserver(settleMotion);
 const observe=()=>{content.observe(main,{childList:true,subtree:true,characterData:true});preference.observe(body,{attributes:true,attributeFilter:['class']});};
 addEventListener('resize',()=>schedule(true));addEventListener('scroll',()=>schedule(),{passive:true});reduced.addEventListener('change',settleMotion);
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden){if(frame!==null)cancelAnimationFrame(frame);frame=null;settleMotion();}else schedule(true,true);
 });
 document.fonts?.ready.then(()=>schedule(true));document.fonts?.addEventListener?.('loadingdone',()=>schedule(true));
 addEventListener('pagehide',()=>{
  active=false;if(frame!==null)cancelAnimationFrame(frame);frame=null;content.disconnect();preference.disconnect();resize?.disconnect();settleMotion();
 });
 addEventListener('pageshow',event=>{
  if(!event.persisted)return;active=true;observe();for(const stage of stages)if(stage.isConnected)resize?.observe(stage);schedule(true,true);
 });
 observe();schedule(true,true);
})();
