/* The visual edition composes existing controls; account and collection rules remain server-owned. */
let typeSpotlightState=null;
function typeFeaturedFilm(){
 let seed;try{seed=discoverySeed()?.film}catch{}
 const owner=account?.id||null,seedID=seed?.tmdb||null;
 if(typeSpotlightState?.owner===owner&&typeSpotlightState.seed===seedID){const selected=films.find(f=>f.tmdb===typeSpotlightState.tmdb);if(selected)return selected}
 return seed||films.find(f=>f.tmdb);
}
function typeFilmImage(value,size='w500'){
 if(typeof value!=='string')return '';const absolute=value.match(/^https:\/\/image\.tmdb\.org\/t\/p\/[a-z0-9]+(\/[\w.-]+\.(?:jpe?g|png|webp))$/i);return sceneImageURL(absolute?absolute[1]:value,size);
}
function studioTitleLines(value){
 const words=String(value).trim().split(/\s+/);if(words.length<2||String(value).length<=18)return [words.join(' ')];
 const count=String(value).length>48?3:2,lines=[];let remaining=[...words];
 for(let line=0;line<count-1;line++){
  const target=remaining.join(' ').length/(count-line);let best=1,distance=Infinity;
  for(let end=1;end<=remaining.length-(count-line-1);end++){const diff=Math.abs(remaining.slice(0,end).join(' ').length-target);if(diff<distance){distance=diff;best=end}}
  lines.push(remaining.splice(0,best).join(' '));
 }
 if(remaining.length)lines.push(remaining.join(' '));return lines;
}
function typeFilmFrame(f,intro){
 const figure=document.createElement('figure'),owner=account?.id;figure.className='type-feature noir-film-feature';
 figure.innerHTML='<img class="type-feature-scene" alt=""><div class="type-feature-shade"></div><div class="studio-image-window"><img class="studio-focus-scene" alt=""></div><div class="type-feature-top"><span>YOUR NEXT FRAME</span><span data-feature-reason></span></div><figcaption><h1 class="studio-film-title"><a class="studio-title-link"></a></h1><div class="studio-film-meta"><span data-feature-meta></span><p data-feature-summary></p><div class="studio-feature-actions"><a class="studio-feature-open">Explore film</a><button type="button" class="studio-review-action">Write a review</button></div></div></figcaption>';
 const image=figure.querySelector('.type-feature-scene'),focusImage=figure.querySelector('.studio-focus-scene'),title=figure.querySelector('h1'),link=figure.querySelector('.studio-title-link'),open=figure.querySelector('.studio-feature-open'),meta=figure.querySelector('[data-feature-meta]'),summary=figure.querySelector('[data-feature-summary]'),reason=figure.querySelector('[data-feature-reason]');
 let selection=0;
 image.onerror=()=>{image.hidden=true;figure.classList.add('type-feature-no-image')};focusImage.onerror=()=>{focusImage.hidden=true};
 figure.querySelector('.studio-review-action').onclick=()=>compose(Number(figure.dataset.film));
 figure.addEventListener('animationend',event=>{if(event.animationName==='immersiveFrameIn')figure.classList.remove('is-spotlight-changing')});
 figure.selectFilm=(film,manual=false)=>{
  const mid=Number(film.tmdb),token=++selection;
  figure.dataset.film=String(mid);image.hidden=false;focusImage.hidden=false;figure.classList.remove('type-feature-no-image');
  image.src=typeFilmImage(film.backdrop||film.image,'w1280');focusImage.src=image.src;
  const lines=studioTitleLines(film.title);title.dataset.lines=String(lines.length);title.setAttribute('aria-label',film.title);link.innerHTML=lines.map(line=>'<span class="studio-title-line">'+esc(line)+'</span>').join('');
  for(const action of [link,open]){action.href='#film/'+mid;action.setAttribute('aria-label','Explore '+film.title)}
  meta.textContent=[film.year,film.genre,film.minutes?film.minutes+' min':null].filter(Boolean).join(' · ');summary.textContent=film.synopsis||'';
  reason.textContent='From the collection';try{const seed=discoverySeed();if(seed?.film?.tmdb===mid)reason.textContent=seed.why}catch{}
  if(manual&&sceneMotionEnabled()&&!matchMedia('(prefers-reduced-motion: reduce)').matches){figure.classList.remove('is-spotlight-changing');void figure.offsetWidth;figure.classList.add('is-spotlight-changing')}
  movieDetails(mid).then(movie=>{
   if(token!==selection||!intro.isConnected||!figure.isConnected||account?.id!==owner)return;
   const url=typeFilmImage(movie.backdrop_path||movie.poster_path,'w1280');if(url){image.hidden=false;image.src=url;figure.classList.remove('type-feature-no-image')}
   const otherFrame=movie.images?.backdrops?.find(frame=>frame.file_path&&frame.file_path!==movie.backdrop_path&&frame.iso_639_1===null),focusURL=typeFilmImage(otherFrame?.file_path||movie.backdrop_path||movie.poster_path,'w1280');if(focusURL){focusImage.src=focusURL;focusImage.hidden=false}
   meta.textContent=[(movie.release_date||'').slice(0,4),movie.genres?.[0]?.name||film.genre||'Cinema',movie.runtime?movie.runtime+' min':null].filter(Boolean).join(' · ');summary.textContent=movie.overview||film.synopsis||'';
  }).catch(()=>{});
 };
 figure.selectFilm(f);
 return figure;
}
function typeFilmReel(featured,figure){
 const candidates=films.filter(f=>f.tmdb),picks=[featured],moods=new Set([featured.mood]);
 for(const film of candidates)if(picks.length<5&&!moods.has(film.mood)&&!picks.some(f=>f.tmdb===film.tmdb)){picks.push(film);moods.add(film.mood)}
 for(const film of candidates)if(picks.length<5&&!picks.some(f=>f.tmdb===film.tmdb))picks.push(film);
 const reel=document.createElement('div');reel.className='spotlight-reel';reel.setAttribute('aria-label','Featured film selection');
 reel.innerHTML='<span class="spotlight-reel-label">In rotation <small>Select a film</small></span><div class="spotlight-options"></div><div class="studio-step-controls"><button type="button" class="studio-step-prev" aria-label="Previous featured film">Previous</button><button type="button" class="studio-step-next" aria-label="Next featured film">Next</button></div><span class="spotlight-status sr-only" role="status" aria-live="polite"></span>';
 const options=reel.querySelector('.spotlight-options'),status=reel.querySelector('.spotlight-status');
 for(const film of picks){
  const button=document.createElement('button');button.type='button';button.className='spotlight-option';button.dataset.film=String(film.tmdb);button.title=film.title;button.setAttribute('aria-label','Show '+film.title+' in spotlight');button.setAttribute('aria-pressed',String(film.tmdb===featured.tmdb));
  button.innerHTML=`<img src="${esc(typeFilmImage(film.image,'w185'))}" alt="" loading="lazy"><span><b>${esc(film.title)}</b><small>${esc(film.year)} · ${esc(film.genre)}</small></span>`;
  button.querySelector('img').onerror=event=>{event.currentTarget.hidden=true};
  button.onclick=()=>{
   if(button.getAttribute('aria-pressed')==='true')return;
   let seed=null;try{seed=discoverySeed()?.film?.tmdb||null}catch{}
   typeSpotlightState={owner:account?.id||null,seed,tmdb:film.tmdb};
   for(const option of options.children)option.setAttribute('aria-pressed',String(option===button));
   figure.selectFilm(film,true);status.textContent='Now showing '+film.title+'. Select Explore film to open its page.';
  };
  options.append(button);
 }
 options.addEventListener('keydown',event=>{
  const buttons=[...options.querySelectorAll('button')],index=buttons.indexOf(event.target);if(index<0)return;
  let next;if(event.key==='ArrowRight')next=(index+1)%buttons.length;else if(event.key==='ArrowLeft')next=(index+buttons.length-1)%buttons.length;else if(event.key==='Home')next=0;else if(event.key==='End')next=buttons.length-1;else return;
  event.preventDefault();buttons[next].focus();buttons[next].click();
 });
 const step=direction=>{const buttons=[...options.querySelectorAll('button')],selected=buttons.findIndex(button=>button.getAttribute('aria-pressed')==='true');buttons[(selected+direction+buttons.length)%buttons.length]?.click()};
 reel.querySelector('.studio-step-prev').onclick=()=>step(-1);reel.querySelector('.studio-step-next').onclick=()=>step(1);
 return reel;
}
const typeEditionHome=homeSocial;
homeSocial=function(){
 typeEditionHome();const intro=main.querySelector('.editorial-intro'),grid=intro?.querySelector('.editorial-hero-grid'),copy=grid?.querySelector('.editorial-hero-copy');if(!intro||!grid||!copy)return;intro.classList.add('type-home','premium-home');const section=intro.closest('.social-home');section?.classList.add('premium-homepage','noir-home');intro.querySelector('.kinetic-ghost')?.remove();
 const notebook=grid.querySelector('.home-notebook');if(notebook){notebook.classList.add('type-personal-index');intro.insertBefore(notebook,intro.querySelector('.type-ribbon'));notebook.querySelector('h2').innerHTML='Your <em>film shelf.</em>';notebook.querySelectorAll('.notebook-links small').forEach(node=>node.remove())}
 homeTypeMotion?.destroy();homeTypeMotion=null;copy.remove();
 const f=typeFeaturedFilm();if(f){const feature=typeFilmFrame(f,intro),reel=typeFilmReel(f,feature),steps=[...reel.querySelectorAll('.studio-step-controls button')];reel.querySelector('.studio-step-controls')?.remove();grid.append(feature,reel,...steps)}
 const topline=intro.querySelector('.intro-topline .eyebrow');if(topline)topline.textContent='JEBAVERSE / A LIFE IN FILM';const edition=intro.querySelector('.edition-label');if(edition)edition.textContent='Your films. Your people. Your story.';
 const feedLabel=section?.querySelector('.social-feed-heading .eyebrow');if(feedLabel)feedLabel.textContent='The latest from your community';const heading=section?.querySelector('.social-feed-heading h2');if(heading&&socialScope==='all')heading.innerHTML='The <em>conversation.</em>';
 const welcome=section?.querySelector('.home-review-welcome'),socialMain=section?.querySelector('.social-main');if(welcome&&socialMain){welcome.querySelector('span')?.remove();socialMain.prepend(welcome)}
 const discoveryLabel=section?.querySelector('.discovery-divider>span');if(discoveryLabel)discoveryLabel.textContent='Something for tonight';const ribbon=intro.querySelector('.type-ribbon');if(ribbon)ribbon.classList.add('type-edition-ribbon');
};
const typeEditionRender=render;render=function(){document.body.classList.add('type-edition');typeEditionRender();decorateTypeEdition()};
function cleanTypeActionLabels(root){
 for(const control of root.querySelectorAll('button,a')){if(control.closest('.social-review h3,.review-author,.profile-favorite-films,.home-review-name,.home-review-film-name'))continue;const walker=document.createTreeWalker(control,NodeFilter.SHOW_TEXT);let node;while(node=walker.nextNode()){const value=node.nodeValue;if(!/[↗↘←→]/.test(value))continue;node.nodeValue=value.trim()==='←'?'‹':value.trim()==='→'?'›':value.replace(/[↗↘←→]/g,'').replace(/ {2,}/g,' ')}}
}
function decorateTypeEdition(){
 cleanTypeActionLabels(document);document.querySelector('.universe-menu>summary')?.setAttribute('aria-label','My universe');document.querySelector('#log')?.setAttribute('aria-label','Log a film');
 const route=page(),search=document.querySelector('#search').value.trim();document.body.dataset.typeView=search?'search':route.split('/')[0];
 main.querySelector(':scope>.heading')?.classList.add('type-page-heading');
 const film=main.querySelector('.movie-page'),title=film?.querySelector('.movie-title-heading'),layout=film?.querySelector('.movie-editorial-layout');if(title&&layout&&title.parentElement!==film){film.insertBefore(title,layout);film.classList.add('type-movie-stage')}
 const review=main.querySelector('.user-review-page'),reading=review?.querySelector('.review-edition-reading');if(reading&&!review.querySelector('.review-edition-title')){const heading=reading.querySelector(':scope>h1'),byline=reading.querySelector(':scope>.eyebrow'),layout=review.querySelector('.review-edition-layout');if(heading&&layout){const stage=document.createElement('header');stage.className='review-edition-title';if(byline)stage.append(byline);stage.append(heading);review.insertBefore(stage,layout);review.classList.add('type-review-stage')}}
 window.JebaTypeMotion?.sync(main);
}
let typeDecorateFrame=null;const typeEditionObserver=new MutationObserver(()=>{if(typeDecorateFrame!==null)return;typeDecorateFrame=requestAnimationFrame(()=>{typeDecorateFrame=null;decorateTypeEdition()})});typeEditionObserver.observe(main,{childList:true,subtree:true});typeEditionObserver.observe(dialog,{childList:true,subtree:true});
const typeRail=document.createElement('div');typeRail.className='type-edition-rail';typeRail.setAttribute('aria-hidden','true');typeRail.innerHTML='<span>JEBAVERSE</span><i></i><span>A place for film people.</span>';document.body.append(typeRail);
const typeFooter=document.createElement('div');typeFooter.className='type-footer-signature';typeFooter.setAttribute('aria-hidden','true');typeFooter.innerHTML='<span>JEBAVERSE<span class="type-stop">.</span></span><small>See you after the credits.</small>';document.querySelector('footer').prepend(typeFooter);
window.addEventListener('pageshow',event=>{if(event.persisted){typeEditionObserver.observe(main,{childList:true,subtree:true});typeEditionObserver.observe(dialog,{childList:true,subtree:true});decorateTypeEdition()}});
window.addEventListener('pagehide',()=>{typeEditionObserver.disconnect();if(typeDecorateFrame!==null)cancelAnimationFrame(typeDecorateFrame)});
render();
