[
  335984, 693134, 157336, 545611, 414906, 569094, 129, 496243, 120467, 244786, 329865, 76341,
].forEach((id, i) => (films[i].tmdb = id));
let dossierSequence = 0,
  currentDossier = null,
  movieScene = null;
const movieDetailCache = new Map(),
  activeScenes = new Set();
async function movieDetails(tmdb) {
  const cached = movieDetailCache.get(tmdb);
  if (cached && Date.now() - cached.time < 600000) return cached.promise;
  const promise = api('movie/' + tmdb).catch((error) => {
    movieDetailCache.delete(tmdb);
    throw error;
  });
  movieDetailCache.set(tmdb, { time: Date.now(), promise });
  if (movieDetailCache.size > 30) movieDetailCache.delete(movieDetailCache.keys().next().value);
  return promise;
}
function sceneMotionEnabled() {
  return state.sceneMotion !== false;
}
function syncSceneMotion() {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  activeScenes.forEach((scene) => scene.setMotion(sceneMotionEnabled()));
  document.body.classList.toggle('motion-off', !sceneMotionEnabled());
  document.querySelectorAll('[data-motion-toggle]').forEach((button) => {
    button.textContent = reduced
      ? 'Motion reduced'
      : sceneMotionEnabled()
        ? 'Ⅱ Pause motion'
        : '↗ Resume motion';
    button.disabled = reduced;
    button.setAttribute('aria-pressed', String(sceneMotionEnabled() && !reduced));
  });
}
function toggleSceneMotion() {
  state.sceneMotion = !sceneMotionEnabled();
  save();
  syncSceneMotion();
}
function forgetScene(scene) {
  if (scene) {
    scene.destroy();
    activeScenes.delete(scene);
  }
}
const galleryPreviousShow = show;
show = function (html) {
  dossierSequence++;
  forgetScene(movieScene);
  movieScene = null;
  currentDossier = null;
  dialog.classList.remove('dossier');
  galleryPreviousShow(html);
  dialog.scrollTop = 0;
};
dialog.addEventListener('close', () => {
  dossierSequence++;
  forgetScene(movieScene);
  movieScene = null;
  currentDossier = null;
});
detail = async function (id) {
  const f = films[id];
  if (!f) return;
  show('<div class="loading"><span class="loading-orbit"></span>Entering another world…</div>');
  const version = dossierSequence;
  let movie,
    failed = false;
  try {
    movie = await movieDetails(f.tmdb);
  } catch {
    failed = true;
    movie = {
      overview: f.synopsis,
      runtime: f.minutes,
      genres: [{ name: f.genre }],
      images: { backdrops: [] },
      credits: { cast: [], crew: [] },
    };
  }
  if (version !== dossierSequence || !dialog.open) return;
  f.minutes = movie.runtime || f.minutes;
  f.director = movie.credits?.crew?.find((person) => person.job === 'Director')?.name || f.director;
  f.synopsis = movie.overview || f.synopsis;
  f.genre = movie.genres?.[0]?.name || f.genre;
  f.backdrop = movie.backdrop_path || f.backdrop;
  f.loaded = true;
  const images = filmSceneImages(movie, f),
    saved = state.sceneFrames?.[f.tmdb],
    chosen = Math.max(
      0,
      images.findIndex((image) => image.path === saved),
    );
  const genres = (movie.genres || []).map((genre) => genre.name).join(' / ') || f.genre || 'Cinema',
    rating = movie.vote_average ? Number(movie.vote_average).toFixed(1) : '—';
  const poster =
    sceneImageURL(movie.poster_path, 'w500') ||
    (/^https:\/\/image\.tmdb\.org\//.test(f.image || '') ? f.image : '');
  show(
    '<section class="film-scene"><div id="filmBackdrop" class="scene-media" aria-hidden="true"></div><div class="scene-scrim"></div><div class="film-scene-top"><span class="eyebrow"><i class="signal-dot"></i> THE WORLD OF THE FILM</span><span class="scene-count" id="filmFrameCount">01 / ' +
      String(images.length).padStart(2, '0') +
      '</span></div><div class="film-scene-layout"><div class="film-title-block"><span class="genre-chip">' +
      esc(f.genre || 'Cinema') +
      '</span><h2>' +
      esc(f.title) +
      '</h2><p class="film-tagline">' +
      esc(movie.tagline || 'A world worth getting lost in.') +
      '</p><div class="film-meta"><span>' +
      esc(f.year) +
      '</span><span>' +
      esc(f.minutes ? f.minutes + ' min' : 'Runtime unavailable') +
      '</span><span>' +
      esc(movie.original_language?.toUpperCase() || 'CINEMA') +
      '</span></div></div>' +
      (poster
        ? '<div class="film-poster-card"><img src="' +
          esc(poster) +
          '" alt="' +
          esc(f.title) +
          ' poster"><span>TMDB RATING <b>★ ' +
          rating +
          '</b></span></div>'
        : '') +
      '</div><div class="scene-bottom-line"><span>Every frame, a different feeling.</span><button data-motion-toggle onclick="toggleSceneMotion()">Ⅱ Pause motion</button></div></section><div class="dossier-content"><section class="frame-studio"><div><span class="eyebrow">MAKE IT YOUR SCENE</span><h3>Choose your backdrop.</h3><p>Film imagery from TMDB. Pick a frame to make it yours.</p></div><div class="frame-picker" role="group" aria-label="Choose a movie backdrop">' +
      images
        .map(
          (image, i) =>
            '<button class="frame-thumb" onclick="chooseFilmFrame(' +
            i +
            ')" aria-label="Use backdrop ' +
            (i + 1) +
            ' for ' +
            esc(f.title) +
            '" aria-pressed="' +
            (i === chosen) +
            '"><img src="' +
            esc(image.thumbnail) +
            '" alt="" loading="lazy"><span>' +
            String(i + 1).padStart(2, '0') +
            '</span></button>',
        )
        .join('') +
      '</div></section><section class="film-story glass-panel"><div class="film-story-copy"><span class="eyebrow">THE STORY</span><h3>Beyond the frame.</h3><p>' +
      esc(f.synopsis || 'A synopsis is not available yet.') +
      '</p>' +
      (failed
        ? '<p class="inline-note">Live details could not refresh. <button onclick="detail(' +
          id +
          ')">Try again</button></p>'
        : '') +
      '</div><div class="film-facts"><div><span>DIRECTED BY</span><strong>' +
      esc(f.director || 'Not listed') +
      '</strong></div><div><span>GENRES</span><strong>' +
      esc(genres) +
      '</strong></div><div><span>YOUR NEXT CHAPTER</span><div class="actions"><button class="primary" onclick="openLog(' +
      id +
      ')">＋ Log film</button><button id="filmWatchToggle" onclick="toggleFilmWatch(' +
      id +
      ')">' +
      (state.watch.includes(id) ? '✓ In watchlist' : '＋ Watchlist') +
      '</button><button onclick="doubleFeature(' +
      id +
      ')">Double feature ↗</button></div></div></div></section></div>',
  );
  dialog.classList.add('dossier');
  delete dialog.dataset.film;
  currentDossier = { film: f, movie, images };
  movieScene = new MovingBackdrop(document.querySelector('#filmBackdrop'), images, {
    index: chosen,
    motion: sceneMotionEnabled(),
    onChange: (index, manual) => {
      if (currentDossier?.film.id !== id) return;
      document.querySelector('#filmFrameCount').textContent =
        String(index + 1).padStart(2, '0') + ' / ' + String(images.length).padStart(2, '0');
      document
        .querySelectorAll('.frame-thumb')
        .forEach((button, i) => button.setAttribute('aria-pressed', String(index === i)));
      if (manual && images[index].path) {
        state.sceneFrames = { ...(state.sceneFrames || {}), [f.tmdb]: images[index].path };
        save();
      }
    },
  });
  activeScenes.add(movieScene);
  syncSceneMotion();
};
function chooseFilmFrame(index) {
  movieScene?.select(index, true);
}
function toggleFilmWatch(id) {
  watch(id);
  const button = document.querySelector('#filmWatchToggle');
  if (button) button.textContent = state.watch.includes(id) ? '✓ In watchlist' : '＋ Watchlist';
}
function doubleFeature(id = 0) {
  show(
    '<div class="eyebrow">A NIGHT AT THE MOVIES</div><h2>Build a double feature</h2><label for="firstFilm">Opening film</label><select id="firstFilm">' +
      films
        .map(
          (f) =>
            '<option value="' +
            f.id +
            '" ' +
            (f.id === id ? 'selected' : '') +
            '>' +
            esc(f.title) +
            '</option>',
        )
        .join('') +
      '</select><label for="secondFilm">Second feature</label><select id="secondFilm">' +
      films
        .map(
          (f) =>
            '<option value="' +
            f.id +
            '" ' +
            (f.id === (id + 1) % films.length ? 'selected' : '') +
            '>' +
            esc(f.title) +
            '</option>',
        )
        .join('') +
      '</select><p id="billRuntime"></p><button class="primary" id="saveBill">Save as a collection</button>',
  );
  function update() {
    const a = films[Number(document.querySelector('#firstFilm').value)],
      b = films[Number(document.querySelector('#secondFilm').value)];
    document.querySelector('#billRuntime').textContent =
      a.minutes && b.minutes
        ? a.minutes + b.minutes + ' minutes + your intermission'
        : 'Open both film pages to load their runtimes.';
  }
  document.querySelector('#firstFilm').onchange = update;
  document.querySelector('#secondFilm').onchange = update;
  update();
  document.querySelector('#saveBill').onclick = () => {
    const a = Number(document.querySelector('#firstFilm').value),
      b = Number(document.querySelector('#secondFilm').value);
    if (a === b) return toast('Choose two different films.');
    state.lists.push({
      id: crypto.randomUUID(),
      name: films[a].title + ' × ' + films[b].title,
      films: [a, b],
    });
    save();
    dialog.close();
    location.hash = 'lists';
    render();
    toast('Double feature added. Saving to your account…');
  };
}
const galleryPreviousHashChange = window.onhashchange;
window.onhashchange = (event) => {
  if (dialog.open) dialog.close();
  galleryPreviousHashChange?.(event);
};
