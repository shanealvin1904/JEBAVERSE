/* A new view layer over the existing authenticated cinema service. */
function referenceTitleLines(value) {
  const words = String(value).trim().split(/\s+/);
  if (words.length < 2 || String(value).length <= 19) return [words.join(' ')];
  const count = String(value).length > 49 ? 3 : 2,
    lines = [];
  let rest = [...words];
  for (let i = 0; i < count - 1 && rest.length > 1; i++) {
    const target = rest.join(' ').length / (count - i);
    let best = 1,
      distance = Infinity;
    for (let j = 1; j <= rest.length - (count - i - 1); j++) {
      const diff = Math.abs(rest.slice(0, j).join(' ').length - target);
      if (diff < distance) {
        best = j;
        distance = diff;
      }
    }
    lines.push(rest.splice(0, best).join(' '));
  }
  if (rest.length) lines.push(rest.join(' '));
  return lines;
}
class ReferenceFilmSelection {
  constructor(films, fetchMovie, paint, current) {
    this.films = films;
    this.fetchMovie = fetchMovie;
    this.paint = paint;
    this.current = current;
    this.index = 0;
    this.sequence = 0;
  }
  select(index, animate = true) {
    if (!this.films.length) return;
    this.index = (index + this.films.length) % this.films.length;
    const film = this.films[this.index],
      sequence = ++this.sequence;
    this.paint(film, null, animate);
    return this.fetchMovie(Number(film.tmdb))
      .then((movie) => {
        if (sequence === this.sequence && this.current()) this.paint(film, movie, false);
      })
      .catch(() => {
        if (sequence === this.sequence && this.current())
          this.paint(
            film,
            {
              openingArtwork: {
                id: Number(film.tmdb),
                title: film.title,
                backdrop: '',
                focus: '',
                error: true,
              },
            },
            false,
          );
      });
  }
  step(direction) {
    return this.select(this.index + direction);
  }
  dispose() {
    this.sequence++;
  }
}
let referenceArtwork = new Map(),
  referenceArtworkOwner = null,
  referenceSelection = null;
function referenceImage(value, size = 'w1280') {
  if (typeof value !== 'string') return '';
  const absolute = value.match(
    /^https:\/\/image\.tmdb\.org\/t\/p\/[a-z0-9]+(\/[\w.-]+\.(?:jpe?g|png|webp))$/i,
  );
  return sceneImageURL(absolute ? absolute[1] : value, size);
}
function referenceInitialFilm() {
  const preferred = {
    batman: 414906,
    'spider-man': 569094,
    'iron-man': 172,
    'harry-potter': 671,
    'darth-vader': 11,
    joker: 475557,
  };
  return (
    films.find((f) => f?.tmdb === preferred[account?.character]) ||
    discoverySeed()?.film ||
    films.find((f) => f?.tmdb)
  );
}
function referenceScenePaths(movie, preference = '') {
  const clean = (movie.images?.backdrops || []).filter(
    (frame) =>
      frame.iso_639_1 === null &&
      Number(frame.aspect_ratio || 1.78) >= 1.4 &&
      (!frame.width || frame.width >= 1000),
  );
  const preferred = clean.find((frame) => frame.file_path === preference),
    first = preferred || clean.find((frame) => frame.file_path === movie.backdrop_path) || clean[0];
  const backdrop = first?.file_path || movie.backdrop_path || movie.poster_path,
    focus = clean.find((frame) => frame.file_path !== backdrop)?.file_path || backdrop;
  return { backdrop, focus };
}
function referencePreloadImage(url) {
  if (!url) return Promise.resolve(false);
  return new Promise((resolve) => {
    const image = new Image();
    let done = false;
    const finish = (ready) => {
      if (done) return;
      done = true;
      clearTimeout(timeout);
      image.onload = null;
      image.onerror = null;
      resolve(ready);
    };
    const timeout = setTimeout(() => finish(false), 6000);
    image.decoding = 'async';
    image.onload = async () => {
      try {
        await image.decode?.();
      } catch {}
      finish(image.naturalWidth > 0);
    };
    image.onerror = () => finish(false);
    image.src = url;
  });
}
function referencePrepareArtwork(film, movie, owner = account?.id) {
  if (referenceArtworkOwner !== owner) {
    referenceArtwork.clear();
    referenceArtworkOwner = owner;
  }
  const pref = myArtwork.get(Number(film.tmdb))?.backdrop_path || '',
    paths = referenceScenePaths(movie, pref),
    backdrop = referenceImage(paths.backdrop || film.backdrop || film.image),
    focus = referenceImage(paths.focus || paths.backdrop || film.backdrop || film.image),
    key = [owner, film.tmdb, pref, backdrop, focus].join(':');
  if (referenceArtwork.has(key)) return referenceArtwork.get(key);
  const pending = Promise.all([
    referencePreloadImage(backdrop),
    focus === backdrop ? null : referencePreloadImage(focus),
  ]).then(([backgroundReady, stillReady]) => {
    if (focus === backdrop) stillReady = backgroundReady;
    const art = {
      id: Number(film.tmdb),
      title: film.title,
      backdrop: backgroundReady ? backdrop : stillReady ? focus : '',
      focus: stillReady ? focus : backgroundReady ? backdrop : '',
      error: !backgroundReady && !stillReady,
    };
    if (art.error && referenceArtwork.get(key) === pending) referenceArtwork.delete(key);
    return art;
  });
  referenceArtwork.set(key, pending);
  if (referenceArtwork.size > 12) referenceArtwork.delete(referenceArtwork.keys().next().value);
  return pending;
}
function referenceApplyArtwork(root, art) {
  const background = root.querySelector('.ref-surround'),
    image = root.querySelector('.ref-fixed-image'),
    message = root.querySelector('.opening-art-message'),
    opening = root.querySelector('.ref-opening');
  for (const [node, url] of [
    [background, art.backdrop],
    [image, art.focus],
  ]) {
    node.hidden = !url;
    if (url && node.getAttribute('src') !== url) {
      node.src = url;
      if (sceneMotionEnabled()) {
        node._openingFade?.cancel();
        node._openingFade = node.animate?.([{ opacity: 0.25 }, { opacity: 1 }], {
          duration: 480,
          easing: 'ease-out',
        });
      }
    } else if (!url) node.removeAttribute('src');
  }
  image.alt = 'Scene from ' + art.title;
  opening.dataset.movie = String(art.id);
  message.hidden = !art.error;
  message.textContent = art.error
    ? 'Artwork is unavailable for this film. You can still explore it.'
    : '';
}
function referenceFilmPool(first) {
  const pool = [first],
    seen = new Set([first.mood]);
  for (const f of films)
    if (pool.length < 5 && f.tmdb && !seen.has(f.mood)) {
      pool.push(f);
      seen.add(f.mood);
    }
  for (const f of films)
    if (pool.length < 5 && f.tmdb && !pool.some((p) => p.tmdb === f.tmdb)) pool.push(f);
  return pool;
}
function referenceReviewRow(p) {
  const id = encodeURIComponent(p.id),
    name = String(p.name || 'Film person'),
    title = String(p.film || 'Untitled film'),
    poster = artImage(p.review_poster_path || p.poster_path, 'w500'),
    avatar = profileAvatarURL(p);
  return `<article class="home-film-review ref-review" data-review="${esc(p.id)}"><a class="ref-review-image" href="#review/${id}" aria-label="Read ${esc(name)}’s review of ${esc(title)}">${poster ? `<img src="${poster}" alt="${esc(title)} review poster" loading="lazy">` : '<span>J</span>'}<span class="atlas-read-label" aria-hidden="true">Read the take</span></a><div class="ref-review-byline"><a href="#member/${encodeURIComponent(p.user_id)}">${avatar ? `<img src="${esc(avatar)}" alt="" loading="lazy">` : ''}<span>${esc(name)}</span></a>${stars(p.rating)}</div><div class="ref-review-take"><h3><a href="#review/${id}">${esc(title)}</a> <small>${esc(p.film_year || '')}</small></h3><p>${p.spoiler ? 'Contains spoilers. Open the review to read.' : esc(p.body || '')}</p></div><div class="ref-review-reactions"><button data-review-like="${esc(p.id)}" aria-label="${p.liked ? 'Unlike' : 'Like'} review by ${esc(name)}" aria-pressed="${!!p.liked}" onclick="likeReview(${jsValue(p.id)},${!p.liked},this)">${p.liked ? '♥' : '♡'} <span>${p.likes || 0}</span></button><button onclick="commentsFor(${jsValue(p.id)})" aria-label="Comments on ${esc(name)}’s review">Comments <span>${p.comments || 0}</span></button></div></article>`;
}
homePosterReviewCard = referenceReviewRow;
companionCard = function (p, compact = false) {
  if (!p?.development)
    return '<section class="companion-card ref-companion"><p>Your character is getting ready.</p><a href="#journey">Open your story</a></section>';
  const d = p.development,
    t = companionTask(p);
  return `<section class="companion-card ref-companion ${compact ? 'ref-companion-home' : ''}" style="--character-accent:${esc(p.character.color)}"><div class="ref-character-art"><button class="companion-touch" onclick="animateCompanion(this)" aria-label="Animate ${esc(p.character.name)}">${characterFigure(p.character.id, d.rank)}</button></div><div class="ref-character-copy"><span class="ref-kicker">${compact ? 'Your character' : 'Your character / Your story'}</span><h2>${esc(p.character.name)}</h2><p class="ref-rank">${esc(d.rankName)} · Rank ${d.rank} / 5</p><div class="ref-progress-numbers"><span><b>${p.characterXP}</b> XP</span><span><b>${p.closedChapters}</b> chapters</span></div><div class="companion-progress" role="progressbar" aria-label="Progress to your next character rank" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${d.percent}"><i style="width:${d.percent}%"></i></div><p class="ref-next-task">${esc(t.label)}</p><div class="ref-text-actions"><a href="#journey">Enter your story</a><button onclick="openStoryCollection()">Your unlocked artwork</button></div>${compact ? '' : `<p>${esc(t.hint)}</p><div class="ref-text-actions"><button onclick="explainArtwork('poster')">Poster studio</button><button onclick="explainArtwork('backdrop')">Backdrop studio</button></div>`}</div></section>`;
};
const referenceHomeSelections = new Map();
function homeShelfMarkup() {
  const saved = state.watch
    .map((id) => films[id])
    .filter(Boolean)
    .slice(-4)
    .reverse();
  return `<section class="home-card home-watchlist"><header><h2>Your watchlist</h2><a href="#watchlist" data-app-nav>View all <span>${state.watch.length}</span></a></header>${saved.length ? `<div class="home-watchlist-films">${saved.map((f) => `<button onclick="detail(${f.id})" aria-label="Explore ${esc(f.title)}"><img src="${esc(f.image)}" alt="" loading="lazy"><span>${esc(f.title)}<small>${esc(f.year)}</small></span></button>`).join('')}</div>` : '<p>Save films you want to come back to.</p><a class="quiet-link" href="#films" data-app-nav>Find a film</a>'}</section>`;
}
async function loadHomeSuggestions(host = document.querySelector('#homeSuggestions')) {
  if (!host || !accountReady) return;
  const owner = account.id,
    request = String((Number(host.dataset.request) || 0) + 1);
  host.dataset.request = request;
  host.setAttribute('aria-busy', 'true');
  const seed = discoverySeed(),
    genre = journeyProgress?.character?.preferredGenres?.[0],
    query = seed
      ? 'kind=similar&seed=' + seed.film.tmdb
      : genre
        ? 'kind=genre&genre=' + genre
        : 'kind=trending';
  const current = () =>
    host.isConnected && account?.id === owner && host.dataset.request === request;
  try {
    const data = await discoveryFetch(query);
    if (!current()) return;
    const excluded = new Set([
      ...state.watch.map((id) => films[id]?.tmdb),
      ...(state.hiddenRecommendations || []),
      ...(state.diary || []).map((entry) => films[entry.film]?.tmdb),
    ]);
    if (seed) excluded.add(seed.film.tmdb);
    const picks = data.results
      .filter((m) => m.poster_path && !m.adult && !excluded.has(m.id))
      .slice(0, 4)
      .map(addMovie);
    host.innerHTML = picks.length
      ? picks
          .map(
            (f) =>
              `<button class="home-suggestion" onclick="detail(${f.id})" aria-label="Explore ${esc(f.title)}"><img src="${esc(f.image)}" alt="${esc(f.title)} poster" loading="lazy"><strong>${esc(f.title)}</strong><span>${esc(f.year)}</span></button>`,
          )
          .join('')
      : '<p>Explore the film directory to find more ideas for your watchlist.</p>';
  } catch (error) {
    if (current())
      host.innerHTML =
        '<p>Recommendations could not load.</p><button onclick="loadHomeSuggestions()">Try again</button>';
  } finally {
    if (current()) host.removeAttribute('aria-busy');
  }
}
function renderReferenceHome() {
  referenceSelection?.dispose();
  railObserver?.disconnect();
  forgetScene(heroScene);
  heroScene = null;
  if (!accountReady || !account) {
    main.innerHTML = '<div class="empty" role="status">Opening your cinema…</div>';
    return;
  }
  const first = referenceInitialFilm();
  if (!first) {
    main.innerHTML =
      '<div class="empty">Your film collection is opening. <button onclick="render()">Try again</button></div>';
    return;
  }
  const owner = account.id,
    pool = referenceFilmPool(first),
    root = document.createElement('div');
  root.className = 'ref-home';
  root.innerHTML = `<div class="opening-scroll" data-atlas-scene><section class="ref-opening atlas-opening" aria-labelledby="referenceFilmTitle"><img class="ref-surround" alt=""><div class="ref-scene-shade"></div><a class="ref-image-window" data-ref-open aria-label="Explore the featured film"><img class="ref-fixed-image" alt="" onerror="this.hidden=true"><span class="opening-art-message" role="status" hidden></span></a><div class="ref-opening-copy"><h1 class="ref-film-title" id="referenceFilmTitle"><a></a></h1><div class="ref-film-meta"><span data-ref-director></span><span data-ref-year></span></div></div><button class="ref-step ref-step-prev" aria-label="Previous featured film" title="Previous film" disabled><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 3a9 9 0 0 0 0 18Z" fill="currentColor"/></svg></button><button class="ref-step ref-step-next" aria-label="Next featured film" title="Next film" disabled><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 3a9 9 0 0 1 0 18Z" fill="currentColor"/></svg></button><div class="home-feature-pager"><div class="ref-film-choices" role="group" aria-label="Featured films">${pool.map((f, i) => `<button type="button" data-ref-film="${i}" aria-label="Feature ${esc(f.title)}" aria-pressed="false" disabled title="${esc(f.title)}"><img src="${esc(f.image)}" alt=""><span></span></button>`).join('')}</div></div><span id="refSelectionStatus" class="sr-only" role="status" aria-live="polite"></span></section></div><div class="precise-home-content"><div class="precise-welcome"><p>Good to see you, <a href="#account" data-app-nav>${esc(account.name)}</a>.</p><button onclick="compose()">Write a review</button></div><section class="ref-community atlas-community atlas-reveal" id="homeConversation"><header><h2>THE CONVERSATION</h2><a href="#community" data-app-nav>All reviews</a></header>${reviewToolbar()}<div id="socialFeed" class="ref-review-index" aria-live="polite"></div><button id="loadReviews" hidden onclick="loadSocialFeed(true,this)">More reviews</button></section><section class="home-recommendations atlas-reveal"><header><h2>FOR YOUR NEXT NIGHT IN</h2><a href="#films" data-app-nav>Explore films</a></header><div id="homeSuggestions" role="region" aria-label="Film recommendations"><p role="status">Finding a few films for you…</p></div></section><section class="precise-character atlas-reveal" aria-label="Your character development"><div id="homeStoryCue">${mobileStoryCue(journeyProgress) || '<a href="#journey">Your next chapter is waiting.</a>'}</div><div id="homeCompanion">${companionCard(journeyProgress, true)}</div></section></div>`;

  main.replaceChildren(root);
  const opening = root.querySelector('.ref-opening'),
    title = root.querySelector('.ref-film-title'),
    link = title.querySelector('a'),
    director = root.querySelector('[data-ref-director]'),
    year = root.querySelector('[data-ref-year]'),
    status = root.querySelector('#refSelectionStatus');
  const current = () => root.isConnected && account?.id === owner;
  const paint = (film, movie, animate) => {
    if (!current()) return;
    opening.classList.toggle('is-art-loading', !movie);
    opening.setAttribute('aria-busy', String(!movie));
    if (movie?.openingArtwork) referenceApplyArtwork(root, movie.openingArtwork);
    referenceHomeSelections.set(owner, Number(film.tmdb));
    title.dataset.lines = String(referenceTitleLines(film.title).length);
    title.setAttribute('aria-label', film.title);
    if (link.dataset.movie !== String(film.tmdb)) {
      link.dataset.movie = String(film.tmdb);
      link.href = '#film/' + film.tmdb;
      link.setAttribute('aria-label', 'Explore ' + film.title);
      link.innerHTML = referenceTitleLines(film.title)
        .map((line) => '<span>' + esc(line) + '</span>')
        .join('');
      if (animate && sceneMotionEnabled()) {
        title.classList.remove('ref-title-change');
        void title.offsetWidth;
        title.classList.add('ref-title-change');
      }
    }
    director.textContent =
      movie?.credits?.crew?.find((p) => p.job === 'Director')?.name ||
      film.director ||
      'Explore the film';
    year.textContent = [
      (movie?.release_date || '').slice(0, 4) || film.year,
      movie?.runtime ? movie.runtime + ' min' : film.minutes ? film.minutes + ' min' : null,
    ]
      .filter(Boolean)
      .join(' · ');
    root.querySelector('[data-ref-open]').href = '#film/' + film.tmdb;
    root
      .querySelectorAll('[data-ref-film]')
      .forEach((b) =>
        b.setAttribute(
          'aria-pressed',
          String(Number(b.dataset.refFilm) === referenceSelection.index),
        ),
      );
    status.textContent = (movie ? 'Featured film: ' : 'Loading artwork for ') + film.title;
    referenceSchedule(true);
  };
  const prepareSelectedMovie = async (id) => {
    await ensureMyArtwork();
    if (!current()) throw Error('The view has changed');
    const film = pool.find((item) => Number(item.tmdb) === id);
    let movie;
    try {
      movie = await movieDetails(id);
    } catch {
      movie = { id, title: film.title, backdrop_path: film.backdrop || film.image };
    }
    if (!current()) throw Error('The view has changed');
    const openingArtwork = await referencePrepareArtwork(film, movie, owner);
    return { ...movie, openingArtwork };
  };
  referenceSelection = new ReferenceFilmSelection(pool, prepareSelectedMovie, paint, current);
  const previous = pool.findIndex((f) => Number(f.tmdb) === referenceHomeSelections.get(owner));
  referenceSelection.select(Math.max(0, previous), false);
  root.querySelector('.ref-step-prev').onclick = () => referenceSelection.step(-1);
  root.querySelector('.ref-step-next').onclick = () => referenceSelection.step(1);
  root
    .querySelectorAll('[data-ref-film]')
    .forEach((b) => (b.onclick = () => referenceSelection.select(Number(b.dataset.refFilm))));
  root.querySelector('.ref-film-choices').onkeydown = (e) => {
    if (!['ArrowRight', 'ArrowLeft'].includes(e.key)) return;
    e.preventDefault();
    const buttons = [...root.querySelectorAll('[data-ref-film]')],
      index = buttons.indexOf(e.target),
      next = (index + (e.key === 'ArrowRight' ? 1 : buttons.length - 1)) % buttons.length;
    buttons[next]?.focus();
    buttons[next]?.click();
  };
  root.querySelectorAll('[data-ref-film],.ref-step').forEach((button) => (button.disabled = false));
  socialPage = 0;
  loadSocialFeed();
  loadHomeSuggestions();
  syncSceneMotion();
}

card = function (f) {
  return `<article class="ref-film-entry" data-movie="${f.id}"><button class="poster ref-film-open" onclick="detail(${f.id})" aria-label="Explore ${esc(f.title)}"><img src="${esc(f.image)}" alt="${esc(f.title)} poster" loading="lazy"><span class="ref-index-title">${esc(f.title)}</span><span class="ref-index-meta">${esc(f.year || '')} / ${esc(f.genre || 'Cinema')}</span><span class="ref-index-cta">Explore</span></button></article>`;
};
function renderReferenceFilms() {
  const token = ++discoveryGeneration;
  main.innerHTML = `<section class="ref-film-directory"><header class="ref-page-intro"><span class="ref-kicker">A collection that follows your taste</span><h1>FIND YOUR<br>NEXT FILM</h1><p>Pick a mood. Follow a familiar feeling, or try something different.</p></header><div class="moods">${['All films', 'Mind-bending', 'After dark', 'Comfort zone', 'Epic worlds', 'Adrenaline'].map((m) => `<button aria-pressed="${mood === m}" onclick="setMood('${m}')">${m}</button>`).join('')}</div><div id="discoveryShelves"></div><section class="ref-curated"><h2>THE COLLECTION</h2>${grid(films.filter((f) => f.tmdb).slice(0, 12))}</section></section>`;
  populateDiscovery(main.querySelector('#discoveryShelves'), token, { limit: 4 });
  discoveryLastRender = Date.now();
}
function referenceResetViews() {
  socialRenderVersion++;
  filmPageVersion++;
  reviewRequest++;
  memberRequest++;
  reviewPageVersion++;
  profileViewVersion++;
  currentReviewId = null;
  forgetScene(filmPageScene);
  filmPageScene = null;
  forgetScene(reviewPageScene);
  reviewPageScene = null;
  forgetScene(heroScene);
  heroScene = null;
  railObserver?.disconnect();
  spotlightVersion++;
}
let referenceAccountDeviceRequest = 0;
async function refreshAccountDevice() {
  const root = main.querySelector('.account-page');
  if (!root || !account?.username) return;
  const owner = account.id,
    request = ++referenceAccountDeviceRequest,
    status = root.querySelector('#deviceStatus'),
    lock = root.querySelector('#pinLockButton');
  status.textContent = 'Checking this browser…';
  status.setAttribute('aria-busy', 'true');
  try {
    const data = await api('auth/device');
    if (!root.isConnected || account?.id !== owner || request !== referenceAccountDeviceRequest)
      return;
    lock.hidden = !data.available;
    status.textContent = data.available
      ? 'A device PIN is active on this browser.'
      : data.locked
        ? 'PIN access is locked. Use your password to set it up again.'
        : 'No device PIN is set up on this browser.';
  } catch (error) {
    if (root.isConnected && account?.id === owner && request === referenceAccountDeviceRequest) {
      status.textContent = 'Device status could not load. You can still use your password.';
      root.querySelector('[data-device-retry]').hidden = false;
    }
  } finally {
    if (root.isConnected && request === referenceAccountDeviceRequest)
      status.removeAttribute('aria-busy');
  }
}
renderAccount = function () {
  if (!accountReady || !account) {
    main.innerHTML = '<div class="empty" role="status">Opening your account…</div>';
    return;
  }
  const owner = account.id,
    version = ++profileViewVersion,
    root = document.createElement('section');
  root.className = 'account-page';
  root.innerHTML = `<header class="account-page-heading"><div><span class="ref-kicker">Your space in JEBAVERSE</span><h1>YOUR SPACE<span>.</span></h1></div><a href="#member/${encodeURIComponent(owner)}">View public profile</a></header><nav class="account-section-links" aria-label="Account sections"><a href="#account" data-account-section="accountProfile">Profile</a><a href="#account" data-account-section="accountSecurity">Security</a><a href="#account" data-account-section="accountCharacter">Character</a></nav><div class="account-layout"><div class="account-main"><section id="accountProfile" class="account-profile-card" aria-label="Your profile"><div class="own-profile-presentation" data-favorite-layout="${esc(appearanceOf(account).favoriteLayout)}">${profileHero(account, {}, true)}${favoriteShelf()}</div><div class="account-profile-note"><p>Your photo, cover, name and favorites appear on your public profile.</p></div></section><section class="account-panel account-data"><h2>Your film collection</h2><div class="account-collection-links"><a href="#watchlist" data-app-nav><b>${state.watch.length}</b><span>Watchlist</span></a><a href="#diary" data-app-nav><b>${state.diary.length}</b><span>Diary entries</span></a><a href="#lists" data-app-nav><b>${state.lists.length}</b><span>Collections</span></a></div><details><summary>Collection tools</summary><p>Export your collection to keep a copy. Importing replaces the collection on this account.</p><div class="account-tool-actions"><button onclick="document.querySelector('#export').click()">Export collection</button><button onclick="importLocal()">Import browser collection</button></div></details></section></div><aside class="account-side"><section id="accountSecurity" class="account-panel"><span class="ref-kicker">Only visible to you</span><h2>Sign-in & security</h2><dl class="account-identity"><div><dt>Username</dt><dd>${account.username ? '@' + esc(account.username) : 'Connected ChatGPT account'}</dd></div>${account.email ? `<div><dt>Email</dt><dd>${esc(account.email)}</dd></div>` : ''}</dl><button onclick="configurePassword()">${account.username ? 'Change password' : 'Add username & password'}</button>${account.username ? '<details><summary>Device PIN</summary><p>A PIN works only on the browser where you set it up. Other devices need your password.</p><p id="deviceStatus" role="status">Checking this browser…</p><div class="account-tool-actions"><button onclick="configurePin()">Set or reset PIN</button><button id="pinLockButton" hidden onclick="lockAccount()">Lock this browser</button><button data-device-retry hidden onclick="this.hidden=true;refreshAccountDevice()">Retry device check</button></div></details>' : ''}<details><summary>Sessions & sign-out</summary><p>Your diary, reviews and character progress stay saved when you sign out.</p><div class="account-tool-actions"><button onclick="signOutAccount()">Sign out this device</button>${account.username ? '<button onclick="signOutEverywhere()">Sign out all devices</button>' : ''}</div></details>${account.isOwner ? '<a class="quiet-link" href="owner.html">Member control room</a>' : ''}</section><section id="accountCharacter" class="account-panel account-character" aria-label="Your character and rewards"><header><h2>Your character</h2><a href="login.html?step=character">Change</a></header></section></aside></div>`;
  main.replaceChildren(root);
  installAccountEmail(root, owner);
  root.querySelectorAll('[data-account-section]').forEach(
    (link) =>
      (link.onclick = (event) => {
        event.preventDefault();
        root.querySelector('#' + link.dataset.accountSection).scrollIntoView({
          behavior: sceneMotionEnabled() ? 'smooth' : 'instant',
          block: 'start',
        });
      }),
  );
  fillProfileFavorites(root.querySelector('.profile-favorite-films'), account, version);
  window.installDevelopmentAccount?.(root, journeyProgress);
  if (!journeyProgress?.development)
    root
      .querySelector('#accountCharacter')
      .insertAdjacentHTML(
        'beforeend',
        '<div data-account-development><p>Your progress is loading. <a href="#journey">Open your story</a></p></div>',
      );
  api('members/' + encodeURIComponent(owner))
    .then((data) => {
      if (root.isConnected && account?.id === owner && version === profileViewVersion)
        root.querySelector('.personal-profile').outerHTML = profileHero(account, data.counts, true);
    })
    .catch(() => {
      if (root.isConnected && account?.id === owner && version === profileViewVersion) {
        const note = document.createElement('p');
        note.className = 'account-count-note';
        note.textContent =
          'Profile counts are unavailable right now. Your account and collection are still here.';
        root.querySelector('.account-profile-note').prepend(note);
      }
    });
  refreshAccountDevice();
  referenceSchedule(true);
};

const referencePreviousRender = render;
render = function () {
  const route = page(),
    query = document.querySelector('#search').value.trim();
  document.body.dataset.referenceView = query ? 'search' : route.split('/')[0];
  if (!query && ['discover', 'films'].includes(route)) {
    referenceResetViews();
    document.body.classList.remove('is-film', 'is-review', 'is-editorial', 'cinema-home');
    socialNav();
    applyRewardTheme();
    if (route === 'discover') renderReferenceHome();
    else renderReferenceFilms();
    ensureMyArtwork();
    referenceSchedule(true);
    return;
  }
  referenceSelection?.dispose();
  referencePreviousRender();
  referenceSchedule(true);
};
function referenceRelayout() {
  const film = main.querySelector('.movie-page');
  if (film && !film.querySelector('.ref-detail-cover')) {
    const backdrop = film.querySelector('.movie-backdrop'),
      title = film.querySelector('.movie-title-heading');
    if (backdrop && title) {
      const cover = document.createElement('header');
      cover.className = 'ref-detail-cover';
      film.prepend(cover);
      cover.append(backdrop, title);
      const poster = film.querySelector('.movie-page-poster'),
        posterColumn = film.querySelector('.movie-poster-column');
      if (poster && posterColumn) {
        const art = document.createElement('details');
        art.className = 'ref-detail-art';
        art.innerHTML = '<summary>Film artwork</summary>';
        poster.before(art);
        art.append(poster);
        posterColumn.querySelectorAll('.artwork-link').forEach((b) => art.append(b));
      }
    }
  }
  const review = main.querySelector('.user-review-page');
  if (review && !review.querySelector('.ref-review-cover-title')) {
    const cover = review.querySelector('.review-edition-cover'),
      reading = review.querySelector('.review-edition-reading'),
      title = reading?.querySelector('h1'),
      aside = review.querySelector('.review-edition-poster');
    if (cover && title) {
      const heading = document.createElement('div');
      heading.className = 'ref-review-cover-title';
      cover.append(heading);
      const byline = reading.querySelector(':scope>.eyebrow');
      if (byline) heading.append(byline);
      heading.append(title);
      if (aside) {
        const art = document.createElement('details');
        art.className = 'ref-review-artwork';
        art.innerHTML = '<summary>Review artwork</summary>';
        aside.prepend(art);
        aside
          .querySelectorAll('.review-edition-poster-image,button[onclick^="openReviewArtwork"]')
          .forEach((node) => art.append(node));
      }
    }
  }
}
let referenceFrame = null,
  referenceNeedsFit = false;
const referenceReveal =
  typeof IntersectionObserver === 'undefined'
    ? null
    : new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            entry.target.classList.toggle('ref-out-of-view', !entry.isIntersecting);
            if (entry.isIntersecting && !entry.target.classList.contains('ref-has-entered'))
              entry.target.classList.add('ref-has-entered');
          }
        },
        { threshold: 0.12 },
      );
function referenceSchedule(fit = false) {
  referenceNeedsFit = referenceNeedsFit || fit;
  if (referenceFrame !== null || document.hidden) return;
  referenceFrame = requestAnimationFrame(() => {
    referenceFrame = null;
    referenceRelayout();
    if (referenceNeedsFit) {
      referenceNeedsFit = false;
      for (const h of main.querySelectorAll('.ref-film-title')) {
        h.style.removeProperty('--ref-fitted-size');
        const base = parseFloat(getComputedStyle(h).fontSize),
          available = h.clientWidth - 6,
          width = Math.max(
            ...[...h.querySelectorAll('span')].map((n) => {
              const range = document.createRange();
              range.selectNodeContents(n);
              return range.getBoundingClientRect().width;
            }),
          );
        if (width > available && available > 0)
          h.style.setProperty('--ref-fitted-size', Math.max(24, (base * available) / width) + 'px');
      }
    }
  });
}
function referenceObserve() {
  referenceReveal?.disconnect();
  for (const node of main.querySelectorAll(
    '.ref-opening,.ref-community>header,.ref-companion,.ref-explore-end,.ref-page-intro',
  ))
    referenceReveal?.observe(node);
  referenceSchedule(true);
}
const referenceContent = new MutationObserver(referenceObserve);
referenceContent.observe(main, { childList: true, subtree: true });
document.querySelector('#search').addEventListener('input', (e) => {
  document.body.dataset.referenceView = e.target.value.trim() ? 'search' : page().split('/')[0];
  referenceSelection?.dispose();
});
document.addEventListener('visibilitychange', () => {
  document.body.classList.toggle('page-asleep', document.hidden);
  if (!document.hidden) referenceSchedule(true);
});
addEventListener('resize', () => referenceSchedule(true), { passive: true });
document.fonts?.ready.then(() => referenceSchedule(true));
addEventListener('pagehide', () => {
  referenceSelection?.dispose();
  referenceContent.disconnect();
  referenceReveal?.disconnect();
  if (referenceFrame !== null) cancelAnimationFrame(referenceFrame);
  referenceFrame = null;
});
addEventListener('pageshow', (e) => {
  if (e.persisted) {
    referenceContent.observe(main, { childList: true, subtree: true });
    referenceObserve();
  }
});
render();
referenceObserve();
