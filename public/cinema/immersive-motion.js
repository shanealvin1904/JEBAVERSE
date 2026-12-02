/* Input-driven depth and one-time section entrances, separate from the hero glyph spring. */
function immersiveHeroTarget(x,y,rect){
 const nx=Math.max(-1,Math.min(1,(x-rect.left)/Math.max(1,rect.width)*2-1));
 const ny=Math.max(-1,Math.min(1,(y-rect.top)/Math.max(1,rect.height)*2-1));
 return {x:-nx*9,y:-ny*6,lx:50+nx*38,ly:50+ny*38,glow:1};
}
class ImmersiveHeroMotion{
 constructor(allowed){this.allowed=allowed;this.host=null;this.frame=null;this.lastTime=0;this.resting=false;this.values={x:0,y:0,lx:50,ly:50,glow:0};this.target={...this.values};this.tick=this.tick.bind(this)}
 point(host,x,y){
  if(!this.allowed())return this.reset();
  if(this.host!==host){this.reset();this.host=host;host.classList.add('immersive-pointer-active')}
  this.resting=false;this.target=immersiveHeroTarget(x,y,host.getBoundingClientRect());this.wake();
 }
 leave(){if(!this.host)return;this.resting=true;this.target={x:0,y:0,lx:50,ly:50,glow:0};this.wake()}
 wake(){if(this.host&&this.allowed()&&this.frame===null){this.lastTime=0;this.frame=requestAnimationFrame(this.tick)}}
 paint(){
  const style=this.host.style,v=this.values;
  style.setProperty('--immersive-scene-x',v.x.toFixed(2)+'px');style.setProperty('--immersive-scene-y',v.y.toFixed(2)+'px');
  style.setProperty('--immersive-light-x',v.lx.toFixed(2)+'%');style.setProperty('--immersive-light-y',v.ly.toFixed(2)+'%');style.setProperty('--immersive-light-opacity',v.glow.toFixed(3));
 }
 tick(time){
  this.frame=null;
  if(!this.host?.isConnected||!this.allowed())return this.reset();
  const dt=this.lastTime?Math.min(2,(time-this.lastTime)/16.67):1,ease=1-Math.pow(.82,dt);this.lastTime=time;let moving=false;
  for(const key of ['x','y','lx','ly','glow']){this.values[key]+=(this.target[key]-this.values[key])*ease;if(Math.abs(this.target[key]-this.values[key])>(key==='glow'?.003:.025))moving=true}
  if(!moving)this.values={...this.target};
  this.paint();
  if(moving)this.frame=requestAnimationFrame(this.tick);else if(this.resting)this.reset();
 }
 reset(){
  if(this.frame!==null)cancelAnimationFrame(this.frame);this.frame=null;this.lastTime=0;
  if(this.host){this.host.classList.remove('immersive-pointer-active');for(const key of ['--immersive-scene-x','--immersive-scene-y','--immersive-light-x','--immersive-light-y','--immersive-light-opacity'])this.host.style.removeProperty(key)}
  this.host=null;this.resting=false;this.values={x:0,y:0,lx:50,ly:50,glow:0};this.target={...this.values};
 }
}
(() => {
 const body=document.body,main=document.querySelector('#main');
 if(!main||!body.classList.contains('immersive-edition')||!body.classList.contains('noir-edition'))return;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)'),fine=matchMedia('(pointer: fine)');
 const sectionSelector='.shelf,.discovery-row,.taste-panel,.discovery-divider,.social-feed-heading,.social-sidebar,.bottom>.feature';
 const tracked=new Map(),entered=new WeakSet();let active=true,scanPending=false;
 const paused=()=>reduced.matches||body.classList.contains('motion-off')||body.classList.contains('brand-motion-off');
 const available=()=>active&&!paused()&&!document.hidden&&!body.classList.contains('page-asleep');
 const pointer=new ImmersiveHeroMotion(()=>available()&&fine.matches);
 const settle=node=>{
  entered.add(node);intersection?.unobserve(node);
  if(tracked.get(node)==='hero')node.querySelector('.kinetic-title')?.classList.remove('immersive-headline-enter');
  else{node.classList.remove('immersive-reveal-visible');node.classList.add('immersive-reveal-static')}
 };
 const reveal=node=>{
  if(entered.has(node)||!available())return;
  entered.add(node);intersection?.unobserve(node);
  if(tracked.get(node)==='hero')node.querySelector('.kinetic-title')?.classList.add('immersive-headline-enter');
  else node.classList.add('immersive-reveal-visible');
 };
 const intersection=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(entries=>{
  if(!active)return;
  for(const entry of entries){if(!entry.isIntersecting)continue;if(paused())settle(entry.target);else reveal(entry.target)}
 },{threshold:.06,rootMargin:'0px 0px -3% 0px'});
 function clean(){
  for(const node of tracked.keys())if(!node.isConnected){intersection?.unobserve(node);tracked.delete(node)}
  if(pointer.host&&!pointer.host.isConnected)pointer.reset();
 }
 function sync(){
  if(!active)return;
  clean();if(!available()||!fine.matches)pointer.reset();
  for(const node of tracked.keys()){
   if(entered.has(node)){if(!available())settle(node);continue;}
   if(document.hidden||body.classList.contains('page-asleep'))continue;
   const rect=node.getBoundingClientRect();
   if(rect.height>0&&rect.bottom>0&&rect.top<(innerHeight||1)*.97){if(paused())settle(node);else reveal(node)}
  }
 }
 function register(node,kind,index){
  if(tracked.has(node))return;
  tracked.set(node,kind);
  if(kind==='section'){node.classList.add('immersive-reveal');node.style.setProperty('--immersive-reveal-delay',Math.min(index*30,150)+'ms')}
  if(!intersection)settle(node);else intersection.observe(node);
 }
 function scan(){
  clean();let index=0;
  for(const node of main.querySelectorAll(sectionSelector))register(node,'section',index++);
  for(const node of main.querySelectorAll('.editorial-hero-grid'))register(node,'hero',0);
  sync();
 }
 const scheduleScan=()=>{
  if(!active||scanPending)return;scanPending=true;
  queueMicrotask(()=>{scanPending=false;if(active)scan()});
 };
 const content=new MutationObserver(scheduleScan),preference=new MutationObserver(sync);
 const observe=()=>{content.observe(main,{childList:true,subtree:true});preference.observe(body,{attributes:true,attributeFilter:['class']})};
 document.addEventListener('pointermove',event=>{
  if(!available()||!fine.matches||event.pointerType==='touch')return;
  const hero=event.target.closest?.('.editorial-hero-grid');
  if(hero&&main.contains(hero)&&!hero.closest('[inert]'))pointer.point(hero,event.clientX,event.clientY);else pointer.leave();
 },{passive:true});
 document.addEventListener('pointerout',event=>{
  if(pointer.host&&!(event.relatedTarget instanceof Node&&pointer.host.contains(event.relatedTarget)))pointer.leave();
 },{passive:true});
 addEventListener('scroll',()=>pointer.reset(),{passive:true});
 reduced.addEventListener('change',sync);fine.addEventListener('change',sync);document.addEventListener('visibilitychange',sync);
 document.addEventListener('animationend',event=>{
  if(event.animationName==='immersiveSectionIn'&&tracked.has(event.target))settle(event.target);
  if(event.animationName==='immersiveHeadlineIn')event.target.classList?.remove('immersive-headline-enter');
 });
 addEventListener('pagehide',()=>{
  active=false;pointer.reset();content.disconnect();preference.disconnect();intersection?.disconnect();
  for(const node of tracked.keys())if(entered.has(node))settle(node);
 });
 addEventListener('pageshow',event=>{
  if(!event.persisted)return;active=true;observe();
  for(const node of tracked.keys())if(node.isConnected&&!entered.has(node))intersection?.observe(node);
  scan();
 });
 observe();scan();
})();
