/* Heading entrances are independent of the hero's existing spring and glyph motion. */
(() => {
 const body=document.body;
 if(!body?.classList.contains('noir-edition'))return;
 const roots=[document.querySelector('#main'),document.querySelector('#onboardingContent')].filter(Boolean);
 if(!roots.length)return;
 const selector='.type-page-heading h2,.reviews-page-heading h1,.movie-title-heading h1,.review-edition-title h1,.welcome-story h1,.character-intro h1';
 const reduced=matchMedia('(prefers-reduced-motion: reduce)'),tracked=new Set(),entered=new WeakSet();
 let active=true,scheduled=false;
 const paused=()=>reduced.matches||body.classList.contains('motion-off')||body.classList.contains('brand-motion-off');
 const available=()=>active&&!paused()&&!document.hidden&&!body.classList.contains('page-asleep');
 const staticHeading=node=>{
  entered.add(node);node.classList.add('noir-reveal-static');node.classList.remove('noir-reveal-visible');intersection?.unobserve(node);
 };
 const reveal=node=>{
  if(entered.has(node))return;
  if(paused()){staticHeading(node);return;}
  if(!available())return;
  entered.add(node);node.classList.add('noir-reveal-visible');intersection?.unobserve(node);
 };
 const intersection=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(entries=>{
  if(!active)return;
  for(const entry of entries)if(entry.isIntersecting)reveal(entry.target);
 },{threshold:.08,rootMargin:'0px 0px -3% 0px'});
 function clean(){
  for(const node of tracked)if(!node.isConnected){intersection?.unobserve(node);tracked.delete(node);}
 }
 function syncAvailability(){
  if(!active)return;
  clean();
  for(const node of tracked){
   if(paused()){staticHeading(node);continue;}
   if(entered.has(node)){
    if(!available())staticHeading(node);
    continue;
   }
   if(available()){
    const rect=node.getBoundingClientRect();
    if(rect.height>0&&rect.bottom>0&&rect.top<(innerHeight||1)*.97)reveal(node);
   }
  }
 }
 function scan(){
  clean();
  let index=0;
  for(const root of roots)for(const node of root.querySelectorAll(selector)){
   if(tracked.has(node)||node.closest('.kinetic-title,[contenteditable="true"]')||!node.textContent.trim())continue;
   tracked.add(node);node.classList.add('noir-reveal');
   node.style.setProperty('--noir-reveal-delay',Math.min(index++*35,180)+'ms');
   if(paused()||!intersection)staticHeading(node);else intersection.observe(node);
  }
  syncAvailability();
 }
 function scheduleScan(){
  if(!active||scheduled)return;
  scheduled=true;queueMicrotask(()=>{scheduled=false;if(active)scan();});
 }
 const content=new MutationObserver(scheduleScan),preference=new MutationObserver(syncAvailability);
 const observe=()=>{
  for(const root of roots)content.observe(root,{childList:true,subtree:true});
  preference.observe(body,{attributes:true,attributeFilter:['class']});
 };
 document.addEventListener('visibilitychange',syncAvailability);
 reduced.addEventListener('change',syncAvailability);
 document.addEventListener('animationend',event=>{
  if(event.animationName==='noirHeadingReveal'&&tracked.has(event.target))staticHeading(event.target);
 });
 addEventListener('pagehide',()=>{
  active=false;content.disconnect();preference.disconnect();intersection?.disconnect();
  for(const node of tracked)if(entered.has(node))staticHeading(node);
 });
 addEventListener('pageshow',event=>{
  if(!event.persisted)return;
  active=true;observe();
  for(const node of tracked)if(node.isConnected&&!entered.has(node))intersection?.observe(node);
  scan();
 });
 observe();scan();
})();
