let spotlightId = null,
  spotlightVersion = 0,
  heroScene = null;
const spotlightChoices = [0, 1, 4, 5, 2];
function cinemaNavigation() {
  document.querySelector('#nav').innerHTML =
    [
      ['discover', 'Discover'],
      ['watchlist', 'Watchlist'],
      ['community', 'Community'],
      ['journey', 'Your story'],
    ]
      .map(
        ([id, label]) =>
          '<a href="#' +
          id +
          '" ' +
          (page() === id ? 'aria-current="page" class="active"' : '') +
          '>' +
          label +
          '</a>',
      )
      .join('') +
    '<details class="universe-menu"><summary>My universe <span>⌄</span></summary><div><a href="#diary">Film diary</a><a href="#lists">Collections</a><a href="#stats">Viewing stats</a><a href="#account">Your account</a><a href="login.html?step=character">Change character</a></div></details>';
}
card = function (f) {
  const image =
    typeof f.image === 'string' && /^https:\/\/image\.tmdb\.org\//.test(f.image) ? f.image : '';
  return (
    '<article class="card" data-movie="' +
    f.id +
    '"><button class="poster" onclick="detail(' +
    f.id +
    ')" aria-label="Explore ' +
    esc(f.title) +
    '">' +
    (image
      ? '<img src="' +
        esc(image) +
        '" alt="' +
        esc(f.title) +
        ' poster" loading="lazy" onerror="this.style.visibility=\'hidden\'">'
      : '<span class="poster-placeholder">' + esc(f.title) + '</span>') +
    '<span class="badge">' +
    (state.watch.includes(f.id) ? '✓ SAVED' : esc(f.genre || 'FILM')) +
    '</span><span class="card-open" aria-hidden="true">↗</span></button><div class="card-info"><h3>' +
    esc(f.title) +
    '</h3><p>' +
    esc(f.year) +
    '<span>' +
    esc(f.minutes ? f.minutes + ' min' : 'Explore film') +
    '</span></p></div></article>'
  );
};
function spotlightStep(direction) {
  const index = spotlightChoices.indexOf(spotlightId ?? 0);
  spotlightSelect(
    spotlightChoices[(index + direction + spotlightChoices.length) % spotlightChoices.length],
  );
}
function spotlightSelect(id) {
  spotlightId = id;
  const hero = main.querySelector('.hero');
  if (hero) paintSpotlight(hero);
}
async function paintSpotlight(hero) {
  const version = ++spotlightVersion;
  forgetScene(heroScene);
  heroScene = null;
  const seed = typeof discoverySeed === 'function' ? discoverySeed() : null,
    id = spotlightId ?? seed?.film?.id ?? 0,
    f = films[id] || films[0];
  hero.className = 'hero cinema-hero';
  hero.innerHTML =
    '<div id="heroBackdrop" class="scene-media" aria-hidden="true"></div><div class="hero-scrim"></div><div class="hero-content"><div class="hero-kicker"><i class="signal-dot"></i> THE SPOTLIGHT <span>CURATED BY JEBA</span></div><span class="hero-genre">' +
    esc(f.genre || 'Cinema') +
    ' / ' +
    esc(f.mood || 'Discovery') +
    '</span><h1>' +
    esc(f.title) +
    '</h1><div class="hero-meta"><span>' +
    esc(f.year) +
    '</span><span id="spotlightRuntime">' +
    (f.minutes ? f.minutes + ' min' : 'Discover the film') +
    '</span><span class="format-badge">A WORLD IN FRAMES</span></div><p class="hero-description">' +
    esc(f.synopsis) +
    '</p><div class="actions"><button class="primary" onclick="detail(' +
    f.id +
    ')">Explore the film <span>↗</span></button><button onclick="watch(' +
    f.id +
    ')">' +
    (state.watch.includes(f.id) ? '✓ In watchlist' : '＋ Watchlist') +
    '</button></div></div><div class="hero-side-note"><span>YOUR CINEMA, REIMAGINED</span><span class="orbital-mark" aria-hidden="true">◉</span><span id="heroFrameCount">SCENE 01</span></div><div class="spotlight-switcher"><div class="spotlight-label"><span class="eyebrow">PICK YOUR WORLD</span><strong>Stay a little<br>longer.</strong></div><div class="spotlight-posters">' +
    spotlightChoices
      .map(
        (i, index) =>
          '<button onclick="spotlightSelect(' +
          i +
          ')" aria-label="Spotlight ' +
          esc(films[i].title) +
          '" aria-pressed="' +
          (i === f.id) +
          '"><img src="' +
          esc(films[i].image) +
          '" alt="" loading="lazy"><span><small>0' +
          (index + 1) +
          '</small><b>' +
          esc(films[i].title) +
          '</b></span></button>',
      )
      .join('') +
    '</div><button class="hero-motion" data-motion-toggle onclick="toggleSceneMotion()">Ⅱ Pause motion</button></div>';
  function mount(movie) {
    if (version !== spotlightVersion || !hero.isConnected) return;
    forgetScene(heroScene);
    const images = filmSceneImages(movie, f),
      saved = state.sceneFrames?.[f.tmdb];
    heroScene = new MovingBackdrop(hero.querySelector('#heroBackdrop'), images, {
      index: Math.max(
        0,
        images.findIndex((image) => image.path === saved),
      ),
      motion: sceneMotionEnabled(),
      onChange: (index) => {
        const label = hero.querySelector('#heroFrameCount');
        if (label) label.textContent = 'SCENE ' + String(index + 1).padStart(2, '0');
      },
    });
    activeScenes.add(heroScene);
    syncSceneMotion();
  }
  mount({ backdrop_path: f.backdrop });
  try {
    const movie = await movieDetails(f.tmdb);
    if (version !== spotlightVersion || !hero.isConnected) return;
    f.backdrop = movie.backdrop_path || f.backdrop;
    mount(movie);
    const runtime = hero.querySelector('#spotlightRuntime');
    if (runtime && movie.runtime) runtime.textContent = movie.runtime + ' min';
  } catch {}
}
function enhanceRails() {
  if (page() !== 'discover' || document.querySelector('#search').value.trim()) return;
  main.querySelectorAll(':scope > .grid,#discoveryShelves .grid').forEach((grid) => {
    if (grid.dataset.cinemaRail || !grid.querySelector('.card')) return;
    grid.dataset.cinemaRail = 'true';
    grid.classList.remove('grid');
    grid.classList.add('cinema-rail');
    const shell = document.createElement('div');
    shell.className = 'rail-shell';
    grid.before(shell);
    shell.append(grid);
    const label =
      grid.closest('.discovery-row')?.querySelector('h2')?.textContent || 'Curated films';
    grid.setAttribute('role', 'region');
    grid.setAttribute('aria-label', label);
    grid.tabIndex = 0;
    const behavior = () =>
      matchMedia('(prefers-reduced-motion: reduce)').matches || !sceneMotionEnabled()
        ? 'instant'
        : 'smooth';
    ['previous', 'next'].forEach((direction, i) => {
      const button = document.createElement('button');
      button.className = 'rail-arrow ' + direction;
      button.textContent = i ? '›' : '‹';
      button.setAttribute('aria-label', (i ? 'Next' : 'Previous') + ' films in ' + label);
      button.onclick = () =>
        grid.scrollBy({ left: (i ? 1 : -1) * grid.clientWidth * 0.8, behavior: behavior() });
      shell.append(button);
    });
    grid.addEventListener('keydown', (event) => {
      if (event.target !== grid || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      grid.scrollBy({ left: event.key === 'ArrowRight' ? 300 : -300, behavior: behavior() });
    });
  });
}
const cinemaPreviousRender = render;
let railObserver = null;
render = function () {
  railObserver?.disconnect();
  forgetScene(heroScene);
  heroScene = null;
  spotlightVersion++;
  cinemaPreviousRender();
  cinemaNavigation();
  const home = page() === 'discover' && !document.querySelector('#search').value.trim();
  document.body.classList.toggle('cinema-home', home);
  if (home) {
    const hero = main.querySelector('.hero');
    if (hero) paintSpotlight(hero);
    const host = main.querySelector('#discoveryShelves');
    if (host) {
      railObserver = new MutationObserver(enhanceRails);
      railObserver.observe(host, { childList: true, subtree: true });
    }
    enhanceRails();
  }
  syncSceneMotion();
};
document.addEventListener('click', (event) => {
  const menu = document.querySelector('.universe-menu');
  if (menu?.open && (!menu.contains(event.target) || event.target.closest('a'))) menu.open = false;
});
document.querySelector('#search').addEventListener('input', (event) => {
  if (event.target.value.trim()) {
    forgetScene(heroScene);
    heroScene = null;
    spotlightVersion++;
    railObserver?.disconnect();
    document.body.classList.remove('cinema-home');
  }
});
window.addEventListener('hashchange', () => window.scrollTo({ top: 0, behavior: 'instant' }));
render();
