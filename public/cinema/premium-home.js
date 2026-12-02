/* Home-only typography: one scheduled frame per input, no idle render loop. */
(() => {
 const main=document.querySelector('#main');
 if(!main)return;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let root=null,headings=[],frame=null,stopped=false;
 const cards=new Set();
 const cardObserver=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){entry.target.classList.add('activity-is-visible');cardObserver.unobserve(entry.target)}},{threshold:.08});
 const allowed=()=>!stopped&&!reduced.matches&&!document.hidden&&!document.body.classList.contains('motion-off')&&!document.body.classList.contains('page-asleep');
 function rollLabel(control){
  if(control.querySelector('.premium-roll-window'))return;
  const text=control.textContent.trim();
  if(!text)return;
  const window=document.createElement('span'),track=document.createElement('span');
  window.className='premium-roll-window';track.className='premium-roll-track';
  for(let copy=0;copy<2;copy++){
   const line=document.createElement('span');line.textContent=text;
   if(copy)line.setAttribute('aria-hidden','true');
   track.append(line);
  }
  window.append(track);control.replaceChildren(window);
 }
 function inkHeading(heading){
  if(heading.querySelector('.premium-ink-word'))return;
  const text=[...heading.childNodes].find(node=>node.nodeType===3&&node.textContent.trim());
  if(!text)return;
  const word=document.createElement('span');word.className='premium-ink-word';word.textContent=text.textContent;text.replaceWith(word);
 }
 function sync(){
  root=main.querySelector('.premium-home');
  if(root){
   const section=root.closest('.social-home');
   section.querySelectorAll('.social-feed-heading h2').forEach(inkHeading);
   section.querySelectorAll('.kinetic-remix-control,.social-feed-heading .text-action,.social-note button,.home-more-reviews,.home-review-read').forEach(rollLabel);
   section.querySelectorAll('.home-film-review').forEach((card,index)=>{if(cards.has(card))return;cards.add(card);card.style.setProperty('--review-index',String(index));if(cardObserver)cardObserver.observe(card);else card.classList.add('activity-is-visible')});
   headings=[...section.querySelectorAll('.premium-ink-word')];
  }else headings=[];
  schedule();
 }
 function update(){
  frame=null;
  for(const card of cards)if(!card.isConnected){cardObserver?.unobserve(card);cards.delete(card)}
  if(!root?.isConnected){root=null;headings=[];return;}
  if(!allowed()){
   root.style.removeProperty('--premium-heading-lift');root.style.removeProperty('--premium-heading-width');
   headings.forEach(node=>node.style.removeProperty('--premium-ink'));return;
  }
  const rect=root.querySelector('.editorial-hero-grid').getBoundingClientRect();
  const progress=Math.max(0,Math.min(1,-rect.top/Math.max(1,rect.height)));
  root.style.setProperty('--premium-heading-lift',(-18*progress).toFixed(2)+'px');
  root.style.setProperty('--premium-heading-width',(1+.045*progress).toFixed(4));
  const height=innerHeight||1;
  headings=headings.filter(node=>node.isConnected);
  for(const heading of headings){
   const r=heading.getBoundingClientRect(),fill=Math.max(0,Math.min(1,(height*.95-r.top)/(height*.5)));
   heading.style.setProperty('--premium-ink',(fill*100).toFixed(1)+'%');
  }
 }
 function schedule(){if(!stopped&&frame===null)frame=requestAnimationFrame(update)}
 function stop(){stopped=true;if(frame!==null)cancelAnimationFrame(frame);frame=null;observer.disconnect();state.disconnect();cardObserver?.disconnect();}
 function start(){stopped=false;observer.observe(main,{childList:true,subtree:true});state.observe(document.body,{attributes:true,attributeFilter:['class']});for(const card of cards)if(card.isConnected&&!card.classList.contains('activity-is-visible'))cardObserver?.observe(card);sync();}
 const observer=new MutationObserver(sync),state=new MutationObserver(schedule);
 addEventListener('scroll',schedule,{passive:true});addEventListener('resize',schedule,{passive:true});
 reduced.addEventListener('change',schedule);document.addEventListener('visibilitychange',schedule);
 addEventListener('pagehide',stop);addEventListener('pageshow',event=>{if(event.persisted)start()});
 start();
})();
