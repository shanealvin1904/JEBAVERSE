/* Familiar destinations in one keyboard-accessible typography menu. */
(() => {
 const header=document.querySelector('.app-header');
 if(!header||!document.body.classList.contains('studio-edition'))return;
 const toggle=document.createElement('button');toggle.type='button';toggle.className='studio-menu-toggle';toggle.textContent='Menu';toggle.setAttribute('aria-haspopup','dialog');toggle.setAttribute('aria-controls','studioNavigation');toggle.setAttribute('aria-expanded','false');
 const menu=document.createElement('dialog');menu.id='studioNavigation';menu.setAttribute('aria-labelledby','studioMenuTitle');
 menu.innerHTML='<button type="button" class="studio-menu-close" aria-label="Close navigation menu">Close</button><p class="studio-menu-heading" id="studioMenuTitle">Your universe</p><nav class="studio-menu-links" aria-label="Explore JEBAVERSE"><a class="studio-menu-link" href="#discover">Home</a><a class="studio-menu-link" href="#community">Reviews</a><a class="studio-menu-link" href="#journey">Your story</a><a class="studio-menu-link" href="#watchlist">Watchlist</a></nav><nav class="studio-menu-secondary" aria-label="Your film collection"><a href="#diary">Film diary</a><a href="#lists">Collections</a><a href="#stats">Viewing stats</a><a href="#account">Your account</a><a href="login.html?step=character">Change character</a></nav><div class="studio-menu-utility"></div>';
 header.append(toggle);document.body.append(menu);
 const motion=document.querySelector('.site-motion-control');if(motion)menu.querySelector('.studio-menu-utility').append(motion);
 const sync=()=>{
  const route=location.hash||'#discover';
  for(const link of menu.querySelectorAll('a')){if(link.getAttribute('href')===route)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current')}
 };
 const close=()=>{if(menu.open)menu.close()};
 toggle.onclick=()=>{sync();menu.showModal();toggle.setAttribute('aria-expanded','true')};
 menu.querySelector('.studio-menu-close').onclick=close;
 menu.addEventListener('close',()=>toggle.setAttribute('aria-expanded','false'));
 menu.addEventListener('click',event=>{if(event.target.closest('a'))close();else if(event.target===menu){const r=menu.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)close()}});
 const route=()=>{close();sync()};
 addEventListener('hashchange',route);
 addEventListener('pagehide',close);
 addEventListener('pageshow',sync);
 sync();
})();
