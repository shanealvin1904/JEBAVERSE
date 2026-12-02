function restoreFilmPoster(image) {
  image.onerror = null;
  const fallback = JebaCollection.safeFilmImage(image.dataset.fallbackPoster);
  if (fallback && image.src !== fallback) image.src = fallback;
  else image.hidden = true;
}
/* Reviews, film pages and earned artwork. All writes use authenticated server routes. */
let socialRenderVersion = 0,
  filmPageVersion = 0,
  filmPageScene = null,
  reviewRequest = 0,
  memberRequest = 0,
  artworkRequest = 0;
let savedReviewCount = null;
let socialScope = 'all',
  socialSort = 'recent',
  filmReviewSort = 'recent',
  socialPage = 0,
  socialHasMore = false;
const reviewStore = new Map(),
  myArtwork = new Map();
let artworkAccount = null,
  artworkLoading = null;
const jsValue = (value) => esc(JSON.stringify(String(value)));
const reviewDate = (value) => {
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? value + 'T12:00:00' : value);
  return Number.isNaN(d.getTime())
    ? ''
    : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
};
const localReviewDay = () => {
  const d = new Date();
  return (
    d.getFullYear() +
    '-' +
    String(d.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(d.getDate()).padStart(2, '0')
  );
};
const stars = (value) =>
  '<span class="rating-stars" aria-label="' +
  Number(value) / 2 +
  ' out of 5 stars">' +
  Array.from(
    { length: 5 },
    (_, i) =>
      '<span class="' +
      (Number(value) >= i * 2 + 2 ? 'full' : Number(value) === i * 2 + 1 ? 'half' : 'off') +
      '">★</span>',
  ).join('') +
  '</span>';
function artImage(path, size = 'w500') {
  return sceneImageURL(path, size);
}
function applyPersonalArtwork(f) {
  if (!f) return f;
  if (f._originalImage === undefined) f._originalImage = f.image;
  if (f._originalBackdrop === undefined) f._originalBackdrop = f.backdrop;
  const pref = myArtwork.get(Number(f.tmdb));
  f.image = artImage(pref?.poster_path) || f._originalImage;
  f.backdrop = pref?.backdrop_path || f._originalBackdrop;
  return f;
}
const socialAddMovie = addMovie;
addMovie = function (m) {
  return applyPersonalArtwork(socialAddMovie(m));
};
async function ensureMyArtwork() {
  if (!accountReady || !account) return;
  if (artworkAccount === account.id) return artworkLoading;
  const uid = account.id;
  artworkAccount = uid;
  artworkLoading = api('my-artwork')
    .then((data) => {
      if (account?.id !== uid) return;
      myArtwork.clear();
      data.artwork.forEach((a) => myArtwork.set(Number(a.movie_id), a));
      films.forEach(applyPersonalArtwork);
      document.querySelectorAll('[data-movie]').forEach((node) => {
        const f = films[Number(node.dataset.movie)],
          img = node.querySelector('.poster img');
        if (img && f?.image) img.src = f.image;
      });
      document.querySelectorAll('[data-art-movie]').forEach((img) => {
        const pref = myArtwork.get(Number(img.dataset.artMovie));
        if (artImage(pref?.poster_path)) img.src = artImage(pref.poster_path);
      });
    })
    .catch((error) => {
      artworkAccount = null;
      toast('Your artwork choices could not load. ' + error.message);
    });
  return artworkLoading;
}
function socialNav() {
  cinemaNavigation();
  const home = document.querySelector('#nav a[href="#discover"]'),
    reviews = document.querySelector('#nav a[href="#community"]');
  if (home) home.textContent = 'Home';
  if (reviews) reviews.textContent = 'Reviews';
  updateJourneyHUD();
}
function socialMotionButton() {
  return '<button class="editorial-motion" data-motion-toggle onclick="toggleSceneMotion()">Ⅱ Pause motion</button>';
}
function mobileStoryCue(p) {
  if (!p?.development) return '';
  return `<a class="mobile-story-cue" href="#journey"><img src="/cinema/avatars/${p.character.id}.svg" alt=""><span><small>${esc(p.character.name.toUpperCase())} · RANK ${p.development.rank}</small><strong>${esc(companionTask(p).label)}</strong><i><b style="width:${p.development.percent}%"></b></i></span><em>↗</em></a>`;
}
function homeSocial() {
  document.querySelector('.home-story-prompt')?.remove();
  forgetScene(heroScene);
  heroScene = null;
  spotlightVersion++;
  main.querySelector('.hero')?.remove();
  const section = document.createElement('section');
  section.className = 'social-home';
  section.innerHTML = `<div class="editorial-intro"><div class="intro-topline"><span class="eyebrow"><i class="signal-dot"></i> A place for film people</span><span class="edition-label">EST. 2026 / VOL. 01</span></div><h1>GOOD FILMS.<br><span>GREAT</span> CONVERSATIONS<span class="type-stop">.</span></h1><div class="intro-bottomline"><p>Keep the films. Share the feeling.<br>Find the people who see what you see.</p><button class="primary" onclick="compose()">Write a review ↗</button>${socialMotionButton()}</div><div class="type-ribbon" aria-hidden="true"><div>WATCH. FEEL. WRITE. REPEAT. <i>✳</i> WATCH. FEEL. WRITE. REPEAT. <i>✳</i> WATCH. FEEL. WRITE. REPEAT. <i>✳</i></div></div></div><div id="homeStoryCue">${mobileStoryCue(journeyProgress)}</div><p class="home-review-welcome">${account?.name ? `Good to see you, <a href="#account">${esc(account.name)}</a>.` : 'What have you been watching?'}<span>Here’s what people have been watching.</span></p><div class="social-columns"><div class="social-main"><div class="social-feed-heading"><div><span class="eyebrow">01 / THE CONVERSATION</span><h2>Latest <em>reviews.</em></h2></div><a class="text-action" href="#community">All reviews <span aria-hidden="true">↗</span></a></div>${reviewToolbar()}<div id="socialFeed" class="home-poster-feed" aria-live="polite"><p class="loading">Loading reviews…</p></div><button class="load-reviews" id="loadReviews" hidden onclick="loadSocialFeed(true,this)">More reviews ↓</button></div><aside class="social-sidebar"><div class="section-rule"><span>Your character</span><span>↗</span></div><div id="homeCompanion">${companionCard(journeyProgress, true)}</div><div class="social-note"><span>MAKE IT YOURS.</span><h3>Good taste.<br>Your own artwork.</h3><p>Develop your character to unlock alternate posters and moving backdrops. Every choice, saved to your account.</p><button onclick="explainArtwork('poster')">Explore your unlocks ↗</button></div></aside></div><div class="section-rule discovery-divider"><span>02 / YOUR NEXT OBSESSION</span><span>Based on what you watch</span></div></section>`;
  main.prepend(section);
  socialPage = 0;
  loadSocialFeed();
  syncSceneMotion();
}
function reviewToolbar() {
  return `<div class="review-toolbar"><div class="review-tabs" role="group" aria-label="Review feed"><button data-scope="all" aria-pressed="${socialScope === 'all'}" onclick="setReviewScope('all')">Everyone</button><button data-scope="following" aria-pressed="${socialScope === 'following'}" onclick="setReviewScope('following')">Following</button><button data-scope="mine" aria-pressed="${socialScope === 'mine'}" onclick="setReviewScope('mine')">My reviews</button><button data-scope="saved" aria-pressed="${socialScope === 'saved'}" onclick="setReviewScope('saved')">Saved</button></div><label class="review-sort"><span class="sr-only">Sort reviews</span><select aria-label="Sort reviews" onchange="setReviewSort(this.value)"><option value="recent" ${socialSort === 'recent' ? 'selected' : ''}>Newest first</option><option value="popular" ${socialSort === 'popular' ? 'selected' : ''}>Most liked</option></select></label></div>`;
}
renderCommunity = function () {
  main.innerHTML = `<section class="reviews-page"><div class="section-rule"><span>Community</span>${socialMotionButton()}</div><div class="reviews-page-heading"><h1 aria-label="Film reviews."><span class="reviews-title-kicker">Film</span><span class="reviews-title-word">REVIEWS<span class="type-stop">.</span></span></h1><div><p>A few lines or a full essay. Read what other people thought, and add your own.</p><button class="primary" onclick="compose()">Write a review ↗</button></div></div>${reviewToolbar()}<div id="socialFeed" aria-live="polite"><p class="loading">Loading reviews…</p></div><button class="load-reviews" id="loadReviews" hidden onclick="loadSocialFeed(true,this)">More reviews ↓</button></section>`;
  socialPage = 0;
  loadSocialFeed();
  syncSceneMotion();
};
function setReviewScope(scope) {
  if (!['all', 'following', 'mine', 'saved'].includes(scope)) return;
  socialScope = scope;
  document
    .querySelectorAll('[data-scope]')
    .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.scope === scope)));
  loadSocialFeed();
  if (typeof updateReviewScopeHeading === 'function') updateReviewScopeHeading();
}
function setReviewSort(sort) {
  socialSort = sort;
  loadSocialFeed();
}
async function loadSocialFeed(more = false, button) {
  const host = document.querySelector('#socialFeed');
  if (!host || !accountReady) return;
  const token = ++reviewRequest,
    version = socialRenderVersion,
    next = more ? socialPage + 1 : 0,
    isHome = page() === 'discover';
  const busy = (on) => {
    host.classList?.toggle('feed-is-loading', on);
    host.setAttribute?.('aria-busy', String(on));
    if (on) host.setAttribute?.('inert', '');
    else host.removeAttribute?.('inert');
  };
  if (button) button.disabled = true;
  if (
    !more &&
    !host.querySelector?.('.home-film-review:not(.is-skeleton),.social-review,.review-empty')
  )
    host.innerHTML = isHome
      ? '<span class="sr-only">Loading reviews…</span>' +
        Array.from(
          { length: 6 },
          () =>
            '<article class="home-film-review is-skeleton" aria-hidden="true"><div class="activity-skeleton-poster"></div><div class="activity-skeleton-caption"><div class="activity-skeleton-line"></div><div class="activity-skeleton-line short"></div><div class="activity-skeleton-line"></div></div></article>',
        ).join('')
      : '<p class="loading">Loading reviews…</p>';
  busy(true);
  try {
    const data = await api(
      'reviews?' +
        new URLSearchParams({ scope: socialScope, sort: socialSort, page: String(next) }),
    );
    if (token !== reviewRequest || version !== socialRenderVersion || !host.isConnected) return;
    data.posts.forEach((p) => reviewStore.set(p.id, p));
    socialPage = next;
    socialHasMore = data.hasMore;
    if (typeof updateSavedReviewCount === 'function') updateSavedReviewCount(data.savedCount);
    const visiblePosts = isHome ? data.posts.slice(0, 6) : data.posts;
    const html = visiblePosts.map((p) => socialReviewCard(p, { home: isHome })).join('');
    if (more) host.insertAdjacentHTML('beforeend', html);
    else host.innerHTML = html || emptyReviews();
    const load = document.querySelector('#loadReviews');
    if (load) load.hidden = isHome || !data.hasMore;
    if (isHome && (data.posts.length > 6 || data.hasMore))
      host.insertAdjacentHTML(
        'beforeend',
        '<a class="home-more-reviews" href="#community">See all reviews ↗</a>',
      );
  } catch (error) {
    if (token === reviewRequest && version === socialRenderVersion && host.isConnected) {
      if (!more)
        host.innerHTML = `<div class="empty"><p>${esc(error.message)}</p><button onclick="loadSocialFeed()">Try again ↗</button></div>`;
      else toast(error.message);
    }
  } finally {
    if (token === reviewRequest) {
      busy(false);
      if (button?.isConnected) button.disabled = false;
    }
  }
}
function emptyReviews() {
  if (socialScope === 'saved')
    return '<div class="review-empty"><span class="empty-mark">▱</span><h3>A good take is worth keeping.</h3><p>Save reviews to build your own reading shelf. Only you can see your saved list.</p><button onclick="setReviewScope(\'all\')">Find a review ↗</button></div>';
  return `<div class="review-empty"><span class="empty-mark">“</span><h3>${socialScope === 'following' ? 'Find your film people.' : socialScope === 'mine' ? 'Your first take starts here.' : 'Every conversation starts with one take.'}</h3><p>${socialScope === 'following' ? 'Follow a reviewer from Everyone to bring their next reviews here.' : socialScope === 'mine' ? 'Your public reviews will live here. Your diary stays personal.' : 'Share a film that stayed with you. Your community’s reviews will appear here.'}</p><button onclick="${socialScope === 'following' ? "setReviewScope('all')" : 'compose()'}">${socialScope === 'following' ? 'Explore reviewers ↗' : 'Write a review ↗'}</button><div class="empty-film-picks">${films
    .slice(0, 4)
    .map(
      (f) =>
        `<button onclick="compose(${f.tmdb})" aria-label="Review ${esc(f.title)}"><img data-art-movie="${f.tmdb}" src="${esc(f.image)}" alt="${esc(f.title)} poster" loading="lazy"></button>`,
    )
    .join('')}</div></div>`;
}
function homePosterReviewCard(p) {
  const id = encodeURIComponent(p.id),
    mid = Number(p.movie_id),
    name = String(p.name || 'Film explorer'),
    title = String(p.film || 'Untitled film'),
    poster = artImage(p.review_poster_path || p.poster_path, 'w500');
  const character = [
      'batman',
      'spider-man',
      'darth-vader',
      'iron-man',
      'harry-potter',
      'joker',
    ].includes(p.character)
      ? p.character
      : 'batman',
    avatar = window.profileAvatarURL?.(p) || '/cinema/avatars/' + character + '.svg';
  return `<article class="home-film-review" data-review="${esc(p.id)}"><div class="home-review-visual"><a class="home-review-poster" href="#review/${id}" aria-label="Read ${esc(name)}’s review of ${esc(title)}"><span class="home-review-fallback" aria-hidden="true">${esc(title)}</span>${poster ? `<img src="${poster}" alt="${esc(title)} review poster" loading="lazy" onerror="this.hidden=true">` : ''}<span class="home-review-overlay"><span>READ THE REVIEW</span><i aria-hidden="true">＋</i></span></a><a class="home-review-avatar" href="#member/${encodeURIComponent(p.user_id)}" aria-label="${esc(name)}’s profile"><img src="${avatar}" data-avatar-fallback="/cinema/avatars/${character}.svg" alt="" loading="lazy"></a></div><div class="home-review-caption"><a class="home-review-name" href="#member/${encodeURIComponent(p.user_id)}" title="${esc(name)}">${esc(name)}</a><div class="home-review-rating">${stars(p.rating)}<button data-review-like="${esc(p.id)}" aria-label="${p.liked ? 'Unlike' : 'Like'} review by ${esc(name)}" aria-pressed="${!!p.liked}" onclick="likeReview(${jsValue(p.id)},${!p.liked},this)">${p.liked ? '♥' : '♡'} <span>${p.likes || 0}</span></button></div><h3 class="home-review-film-name">${mid ? `<a href="#film/${mid}">${esc(title)}</a>` : esc(title)}<small>${esc(p.film_year || '')}</small></h3><p class="home-review-excerpt ${p.spoiler ? 'is-spoiler' : ''}">${p.spoiler ? 'Contains spoilers. Open the review to read.' : esc(p.body || '')}</p><div class="home-review-bottom"><a class="home-review-read" href="#review/${id}">Read review</a><button data-review-comments="${esc(p.id)}" onclick="commentsFor(${jsValue(p.id)})" aria-label="Comments on ${esc(name)}’s review">◌ <span>${p.comments || 0}</span></button></div></div></article>`;
}
function socialReviewCard(p, { film = false, home = false } = {}) {
  if (home) return homePosterReviewCard(p);
  const own = account?.id === p.user_id,
    mid = Number(p.movie_id),
    poster = artImage(p.review_poster_path || p.poster_path, 'w185'),
    name = String(p.name || 'Film explorer'),
    character = [
      'batman',
      'spider-man',
      'darth-vader',
      'iron-man',
      'harry-potter',
      'joker',
    ].includes(p.character)
      ? p.character
      : 'batman';
  return `<article class="social-review ${film ? 'on-film' : ''}" data-review="${esc(p.id)}">${!film && mid && poster ? `<button class="social-review-poster" onclick="openSocialFilm(${mid})" aria-label="Open ${esc(p.film)}"><img src="${poster}" alt="${esc(p.film)} review poster" loading="lazy"></button>` : home ? '<div class="home-review-missing-poster" aria-hidden="true">J</div>' : ''}<div class="social-review-copy"><div class="social-review-byline"><a href="#member/${encodeURIComponent(p.user_id)}" class="review-author"><img data-avatar-fallback="/cinema/avatars/${character}.svg" src="${window.profileAvatarURL?.(p) || '/cinema/avatars/' + character + '.svg'}" alt=""><span>${esc(name)}</span></a><span>${reviewDate(p.created)}${p.edited ? ' · edited' : ''}</span>${own ? '' : `<button class="follow-small" data-follow="${esc(p.user_id)}" aria-pressed="${!!p.following}" onclick="followReviewer(${jsValue(p.user_id)},${!p.following},this)">${p.following ? 'Following' : '＋ Follow'}</button>`}</div>${film ? '' : `<h3>${mid ? `<a href="#film/${mid}">${esc(p.film)}</a>` : esc(p.film)} <small>${esc(p.film_year || '')}</small></h3>`}<div class="social-review-rating">${stars(p.rating)}${p.watched ? `<span>Watched ${reviewDate(p.watched)}</span>` : ''}</div>${p.spoiler ? `<details class="spoiler-review"><summary>Contains spoilers · reveal review</summary><p class="review-prose">${esc(p.body)}</p></details>` : `<p class="review-prose">${esc(p.body)}</p>`}<div class="review-reactions"><a class="read-review-link" href="#review/${encodeURIComponent(p.id)}">Read review ↗</a><button data-review-like="${esc(p.id)}" aria-label="${p.liked ? 'Unlike' : 'Like'} review by ${esc(name)}" aria-pressed="${!!p.liked}" onclick="likeReview(${jsValue(p.id)},${!p.liked},this)">${p.liked ? '♥' : '♡'} <span>${p.likes || 0}</span></button><button data-review-comments="${esc(p.id)}" onclick="commentsFor(${jsValue(p.id)})">◌ <span>${p.comments || 0}</span> comments</button><button class="review-save" data-review-save="${esc(p.id)}" aria-label="${p.saved ? 'Unsave' : 'Save'} review by ${esc(name)}" aria-pressed="${!!p.saved}" onclick="saveReviewForLater(${jsValue(p.id)},${!p.saved},this)">${p.saved ? '▰ Saved' : '▱ Save'}</button>${own ? `${mid ? `<button onclick="compose(${mid})">Edit review</button>` : ''}<button class="review-delete" onclick="deletePost(${jsValue(p.id)})">Delete</button>` : ''}</div></div></article>`;
}
async function likeReview(id, liked, button) {
  if (!account) return signIn();
  button.disabled = true;
  window.JebaInteractions?.pending(button, true);
  try {
    await api('like', { id, liked });
    const p = reviewStore.get(id);
    if (p) {
      p.likes = Math.max(
        0,
        Number(p.likes || 0) + (liked && !p.liked ? 1 : !liked && p.liked ? -1 : 0),
      );
      p.liked = liked;
    }
    document.querySelectorAll('[data-review-like]').forEach((b) => {
      if (b.dataset.reviewLike !== id) return;
      b.setAttribute('aria-pressed', String(liked));
      b.setAttribute(
        'aria-label',
        (liked ? 'Unlike' : 'Like') + ' review' + (p?.name ? ' by ' + p.name : ''),
      );
      b.innerHTML = (liked ? '♥' : '♡') + ' <span>' + (p?.likes ?? 0) + '</span>';
      b.onclick = () => likeReview(id, !liked, b);
    });
    window.JebaInteractions?.complete(button);
  } catch (e) {
    report(e);
  } finally {
    window.JebaInteractions?.pending(button, false);
    if (button.isConnected) button.disabled = false;
  }
}
async function followReviewer(uid, following, button) {
  button.disabled = true;
  window.JebaInteractions?.pending(button, true);
  try {
    await api('follow', { userId: uid, following });
    for (const p of reviewStore.values()) if (p.user_id === uid) p.following = following;
    document.querySelectorAll('[data-follow]').forEach((b) => {
      if (b.dataset.follow !== uid) return;
      b.textContent = following ? 'Following' : '＋ Follow';
      b.setAttribute('aria-pressed', String(following));
      b.onclick = () => followReviewer(uid, !following, b);
    });
    const count = document.querySelector('[data-follower-count]');
    if (count) count.textContent = Math.max(0, Number(count.textContent) + (following ? 1 : -1));
    if (socialScope === 'following' && document.querySelector('#socialFeed')) loadSocialFeed();
    window.JebaInteractions?.complete(button);
    toast(following ? 'Added to your Following feed' : 'Unfollowed reviewer');
  } catch (e) {
    report(e);
  } finally {
    window.JebaInteractions?.pending(button, false);
    if (button.isConnected) button.disabled = false;
  }
}
deletePost = async function (id) {
  show(
    '<div class="eyebrow">YOUR REVIEW</div><h2>Delete this review?</h2><p>Its comments and likes will also be removed.</p><button id="confirmReviewDelete">Delete review</button><button onclick="dialog.close()">Keep it</button><p id="reviewDeleteError" role="alert"></p>',
  );
  document.querySelector('#confirmReviewDelete').onclick = async (e) => {
    e.target.disabled = true;
    try {
      await api('delete-post', { id });
      reviewStore.delete(id);
      dialog.close();
      render();
      toast('Review deleted');
    } catch (error) {
      if (document.querySelector('#reviewDeleteError'))
        document.querySelector('#reviewDeleteError').textContent = error.message;
      if (e.target.isConnected) e.target.disabled = false;
    }
  };
};
let composerVersion = 0,
  composerSearchVersion = 0,
  composerSearchTimer,
  composerMovie = null,
  reviewComposer = null;
function currentReviewComposer(c) {
  return (
    !!c &&
    reviewComposer === c &&
    c.version === composerVersion &&
    c.form.isConnected &&
    dialog.open &&
    account?.id === c.owner
  );
}
compose = async function (mid = 0, preset = 0) {
  if (!account) return signIn();
  const version = ++composerVersion,
    owner = account.id;
  clearTimeout(composerSearchTimer);
  composerSearchVersion++;
  composerMovie = null;
  reviewComposer = null;
  let own = null,
    movie = null;
  if (mid) {
    show('<p class="loading">Opening your review…</p>');
    const dialogVersion = dossierSequence;
    try {
      const [m, s] = await Promise.all([
        movieDetails(Number(mid)),
        api('film-social/' + Number(mid)),
      ]);
      if (
        version !== composerVersion ||
        !dialog.open ||
        dialogVersion !== dossierSequence ||
        account?.id !== owner
      )
        return;
      if (Number(m.id) !== Number(mid))
        throw Error('This film could not be loaded. Please choose it again.');
      movie = m;
      own = s.ownReview;
      composerMovie = Number(mid);
      addMovie(m);
    } catch (error) {
      if (version === composerVersion && dialog.open && dialogVersion === dossierSequence)
        show('<h2>Review unavailable</h2><p>' + esc(error.message) + '</p>');
      return;
    }
  }
  const title = movie?.title || '',
    body = own?.body || '',
    rating = own?.rating || preset || 8;
  show(
    `<div class="review-composer-heading"><span class="eyebrow">Your review</span><h2>${own ? 'Edit your review.' : 'Write a review.'}</h2></div><form id="socialReviewForm"><label for="reviewFilmSearch">Film</label><div class="review-film-input"><input id="reviewFilmSearch" type="search" maxlength="120" autocomplete="off" placeholder="Find a film…" value="${esc(title)}"><span id="selectedReviewFilm">${movie ? '✓ ' + esc((movie.release_date || '').slice(0, 4)) : ''}</span></div><div id="reviewFilmResults" aria-live="polite"></div><div id="reviewExistingNote">${own ? '<p>You’re editing your review. Likes and comments stay with it.</p>' : ''}</div><label for="reviewText">Your review</label><textarea id="reviewText" maxlength="3000" required placeholder="What did you think of the film?">${esc(body)}</textarea><div class="review-writing-note"><span id="reviewCharCount">${body.length} / 3000</span><span>80+ characters can earn story XP.</span></div><fieldset class="review-rating-field"><legend>Your rating</legend><div class="rating-buttons" role="group" aria-label="Rating in half-star steps">${Array.from({ length: 10 }, (_, i) => `<button type="button" data-rating="${i + 1}" aria-label="${(i + 1) / 2} out of 5 stars" aria-pressed="${rating === i + 1}" onclick="selectReviewRating(${i + 1})">${(i + 1) / 2}<span>★</span></button>`).join('')}</div><input id="reviewRating" type="hidden" value="${rating}"></fieldset><section class="review-compose-art" id="reviewArtPanel" ${movie ? '' : 'hidden'} aria-label="Review poster and cover"><div class="review-art-heading"><div><h3>Make it yours</h3><p>Poster and cover for this review.</p></div><span>OPTIONAL</span></div><div class="review-art-preview"><img id="reviewCoverPreview" alt="Review cover preview" hidden><div class="review-art-preview-shade"></div><div class="review-art-poster-frame"><img id="reviewPosterPreview" alt="Review poster preview" hidden></div><span id="reviewArtFilmTitle"></span></div><div class="review-art-controls"><button type="button" id="reviewPosterChoice" aria-expanded="false" aria-controls="reviewArtChoices" onclick="openComposerArtwork('poster')">Change poster</button><button type="button" id="reviewCoverChoice" aria-expanded="false" aria-controls="reviewArtChoices" onclick="openComposerArtwork('backdrop')">Change cover</button></div><div id="reviewArtStatus" aria-live="polite"></div><div id="reviewArtChoices" hidden></div></section><details class="review-compose-extras"><summary>Date watched <span class="optional">(optional)</span></summary><label class="sr-only" for="reviewWatched">Date watched</label><input id="reviewWatched" type="date" min="1870-01-01" max="${localReviewDay()}" value="${esc(own?.watched || '')}"></details><label class="review-spoiler-check"><input id="reviewSpoiler" type="checkbox" ${own?.spoiler ? 'checked' : ''}> Contains spoilers</label><div class="review-compose-footer"><p class="review-privacy-note">Published as ${esc(account.name)}. Visible to JEBAVERSE members.</p><p id="reviewFormError" role="alert"></p><button class="primary" type="submit">${own ? 'Save review' : 'Publish review'} ↗</button></div></form>`,
  );
  dialog.classList.add('review-composer-dialog');
  const form = document.querySelector('#socialReviewForm'),
    field = form.querySelector('#reviewFilmSearch');
  const c = {
    version,
    owner,
    form,
    selection: 0,
    artRequest: 0,
    movie: null,
    own: null,
    baseArt: { poster: null, backdrop: null },
    art: { poster: null, backdrop: null },
    options: null,
    pickerKind: null,
    limit: 12,
    contentTouched: false,
    loadingFilm: false,
    saving: false,
    defaultRating: preset || 8,
  };
  reviewComposer = c;
  if (movie) setReviewComposerFilm(c, movie, own);
  field.oninput = () => {
    if (!currentReviewComposer(c) || c.saving) return;
    composerMovie = null;
    c.selection++;
    c.movie = null;
    c.own = null;
    c.options = null;
    c.pickerKind = null;
    c.loadingFilm = false;
    c.artRequest++;
    form.querySelector('#reviewArtPanel').hidden = true;
    form.querySelector('#selectedReviewFilm').textContent = '';
    form.querySelector('#reviewExistingNote').innerHTML = '';
    clearTimeout(composerSearchTimer);
    const q = field.value.trim(),
      token = ++composerSearchVersion,
      host = form.querySelector('#reviewFilmResults');
    if (q.length < 2) {
      host.innerHTML = '';
      return;
    }
    host.innerHTML = '<p>Finding films…</p>';
    composerSearchTimer = setTimeout(async () => {
      try {
        const d = await api('search?q=' + encodeURIComponent(q));
        if (token !== composerSearchVersion || !currentReviewComposer(c)) return;
        const rows = (d.results || []).filter((m) => !m.adult).slice(0, 6);
        rows.forEach(addMovie);
        host.innerHTML =
          rows
            .map(
              (m) =>
                `<button type="button" class="review-film-result" onclick="chooseReviewMovie(${m.id})">${artImage(m.poster_path, 'w92') ? `<img src="${artImage(m.poster_path, 'w92')}" alt="">` : ''}<span>${esc(m.title)}<small>${esc((m.release_date || '').slice(0, 4))}</small></span><b>＋</b></button>`,
            )
            .join('') || '<p>No matching films. Try another title.</p>';
      } catch (error) {
        if (token === composerSearchVersion && currentReviewComposer(c))
          host.innerHTML = '<p>' + esc(error.message) + '</p>';
      }
    }, 300);
  };
  form.addEventListener('input', (e) => {
    if (e.target !== field) c.contentTouched = true;
  });
  form.querySelector('#reviewText').oninput = (e) =>
    (form.querySelector('#reviewCharCount').textContent = e.target.value.length + ' / 3000');
  form.querySelector('#reviewSpoiler').onchange = () => (c.contentTouched = true);
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (!currentReviewComposer(c) || c.saving) return;
    const error = form.querySelector('#reviewFormError');
    error.textContent = '';
    if (!composerMovie || c.loadingFilm || !c.movie) {
      error.textContent = c.loadingFilm
        ? 'Film details are still loading. Your text is safe here.'
        : 'Select a film from the search results first.';
      field.focus();
      return;
    }
    const payload = {
      movieId: composerMovie,
      rating: Number(form.querySelector('#reviewRating').value),
      watched: form.querySelector('#reviewWatched').value,
      body: form.querySelector('#reviewText').value,
      spoiler: form.querySelector('#reviewSpoiler').checked,
    };
    const artwork = reviewComposerArtwork(c);
    if (Object.keys(artwork).length) payload.artwork = artwork;
    const controls = [...form.querySelectorAll('input,textarea,select,button')].map((el) => ({
      el,
      disabled: el.disabled,
    }));
    c.saving = true;
    controls.forEach(({ el }) => (el.disabled = true));
    try {
      const published = await api('reviews', payload);
      if (!currentReviewComposer(c)) return;
      dialog.close();
      if (page() === 'journey' || page() === 'review/' + published.id) render();
      else location.hash = 'review/' + published.id;
      toast(published.updated ? 'Review updated' : 'Your review is live');
    } catch (failure) {
      if (currentReviewComposer(c)) {
        error.textContent = failure.message;
        c.saving = false;
        controls.forEach(({ el, disabled }) => (el.disabled = disabled));
      }
    }
  };
};
function reviewComposerArtwork(c) {
  const artwork = {};
  for (const kind of ['poster', 'backdrop'])
    if (c.art[kind] !== c.baseArt[kind]) artwork[kind] = c.art[kind];
  return artwork;
}
function selectReviewRating(value, fromLoad = false) {
  const form = document.querySelector('#socialReviewForm');
  if (!form) return;
  form.querySelector('#reviewRating').value = value;
  form
    .querySelectorAll('[data-rating]')
    .forEach((button) =>
      button.setAttribute('aria-pressed', String(Number(button.dataset.rating) === value)),
    );
  if (!fromLoad && currentReviewComposer(reviewComposer)) reviewComposer.contentTouched = true;
}
async function chooseReviewMovie(id) {
  const c = reviewComposer,
    f = films.find((f) => f?.tmdb === id);
  if (!f || !currentReviewComposer(c) || c.saving) return;
  const selection = ++c.selection;
  c.loadingFilm = true;
  c.artRequest++;
  c.options = null;
  c.pickerKind = null;
  composerMovie = id;
  composerSearchVersion++;
  clearTimeout(composerSearchTimer);
  const form = c.form;
  form.querySelector('#reviewFilmSearch').value = f.title;
  form.querySelector('#selectedReviewFilm').textContent = 'Loading…';
  form.querySelector('#reviewFilmResults').innerHTML = '';
  form.querySelector('#reviewArtPanel').hidden = true;
  form.querySelector('#reviewFormError').textContent = '';
  try {
    const [movie, data] = await Promise.all([movieDetails(id), api('film-social/' + id)]);
    if (!currentReviewComposer(c) || c.selection !== selection || composerMovie !== id) return;
    if (Number(movie.id) !== id)
      throw Error('This film could not be loaded. Please choose it again.');
    const own = data.ownReview;
    if (!c.contentTouched) {
      form.querySelector('#reviewText').value = own?.body || '';
      form.querySelector('#reviewCharCount').textContent = (own?.body.length || 0) + ' / 3000';
      selectReviewRating(own?.rating || c.defaultRating, true);
      form.querySelector('#reviewSpoiler').checked = !!own?.spoiler;
      form.querySelector('#reviewWatched').value = own?.watched || '';
    }
    form.querySelector('#reviewExistingNote').innerHTML = own
      ? '<p>You already reviewed this film. Publishing updates that review and keeps its likes and comments.</p>'
      : '';
    setReviewComposerFilm(c, movie, own);
  } catch (error) {
    if (currentReviewComposer(c) && c.selection === selection) {
      c.loadingFilm = false;
      composerMovie = null;
      form.querySelector('#selectedReviewFilm').textContent = '';
      form.querySelector('#reviewFormError').textContent = error.message;
    }
  }
}
function setReviewComposerFilm(c, movie, own) {
  c.movie = movie;
  c.own = own;
  c.loadingFilm = false;
  c.options = null;
  c.pickerKind = null;
  c.baseArt = {
    poster: own?.review_poster_path || null,
    backdrop: own?.review_backdrop_path || null,
  };
  c.art = { ...c.baseArt };
  composerMovie = Number(movie.id);
  c.form.querySelector('button[type="submit"]').textContent = own
    ? 'Save review ↗'
    : 'Publish review ↗';
  c.form.querySelector('#selectedReviewFilm').textContent =
    '✓ ' + (movie.release_date || '').slice(0, 4);
  c.form.querySelector('#reviewArtPanel').hidden = false;
  c.form.querySelector('#reviewArtChoices').hidden = true;
  updateComposerArtwork(c);
  loadComposerArtwork();
}
async function loadComposerArtwork() {
  const c = reviewComposer;
  if (!currentReviewComposer(c) || !c.movie) return;
  const request = ++c.artRequest,
    mid = c.movie.id,
    status = c.form.querySelector('#reviewArtStatus');
  status.textContent = 'Loading image choices…';
  for (const id of ['reviewPosterChoice', 'reviewCoverChoice'])
    c.form.querySelector('#' + id).disabled = true;
  try {
    const options = await api('artwork-options/' + mid);
    if (!currentReviewComposer(c) || request !== c.artRequest || c.movie?.id !== mid) return;
    c.options = options;
    status.textContent = 'Image choices are saved with your review.';
    for (const id of ['reviewPosterChoice', 'reviewCoverChoice'])
      c.form.querySelector('#' + id).disabled = c.saving;
    if (c.pickerKind) drawComposerArtwork(c);
  } catch (error) {
    if (currentReviewComposer(c) && request === c.artRequest) {
      status.innerHTML =
        '<span>Image choices could not load. You can still publish your text.</span> <button type="button" onclick="loadComposerArtwork()">Retry images ↗</button>';
      for (const id of ['reviewPosterChoice', 'reviewCoverChoice'])
        c.form.querySelector('#' + id).disabled = true;
    }
  }
}
function composerImageRows(c, kind) {
  const rows = c.options?.[kind === 'poster' ? 'posters' : 'backdrops'] || [];
  return rows.some((row) => row.original) ? rows : [{ path: null, original: true }, ...rows];
}
function openComposerArtwork(kind) {
  const c = reviewComposer;
  if (!currentReviewComposer(c) || c.saving || !c.options || !['poster', 'backdrop'].includes(kind))
    return;
  c.pickerKind = c.pickerKind === kind ? null : kind;
  c.limit = kind === 'poster' ? 12 : 6;
  drawComposerArtwork(c);
}
function drawComposerArtwork(c) {
  if (!currentReviewComposer(c)) return;
  const kind = c.pickerKind,
    host = c.form.querySelector('#reviewArtChoices');
  host.hidden = !kind;
  for (const [id, k] of [
    ['reviewPosterChoice', 'poster'],
    ['reviewCoverChoice', 'backdrop'],
  ])
    c.form.querySelector('#' + id).setAttribute('aria-expanded', String(kind === k));
  if (!kind) {
    host.innerHTML = '';
    return;
  }
  const rows = composerImageRows(c, kind),
    unlock = c.options.unlocks[kind],
    label = kind === 'poster' ? 'poster' : 'cover';
  host.innerHTML = `<div class="review-art-picker-heading"><span>Choose your ${label}</span><button type="button" onclick="closeComposerArtwork()">Done ✓</button></div>${!unlock.unlocked ? `<p class="review-art-locked">${friendlyRankLabel(unlock.rank)} unlocks alternate ${label} images. You can always restore the original.</p>` : ''}<div class="review-art-image-grid ${kind}" role="group" aria-label="Review ${label} images">${rows
    .slice(0, c.limit)
    .map(
      (row, i) =>
        `<button type="button" class="review-art-option" data-art-index="${i}" aria-pressed="${c.art[kind] === (row.original ? null : row.path) || (row.original && c.art[kind] === row.path)}" aria-label="${row.original ? 'Original ' + label : label + ' ' + (i + 1)}" ${!unlock.unlocked && !row.original ? 'disabled' : ''} onclick="chooseComposerArtwork('${kind}',${i})">${row.path ? `<img src="${artImage(row.path, kind === 'poster' ? 'w185' : 'w300')}" alt="" loading="lazy">` : '<span class="review-art-none">Original</span>'}<span>${row.original ? 'Original' : String(i + 1).padStart(2, '0')}</span><i aria-hidden="true">✓</i></button>`,
    )
    .join(
      '',
    )}</div>${rows.length > c.limit ? '<button type="button" class="review-art-more" onclick="moreComposerArtwork()">More images ↓</button>' : ''}`;
}
function friendlyRankLabel(rank) {
  return 'Character rank ' + rank;
}
function moreComposerArtwork() {
  const c = reviewComposer;
  if (!currentReviewComposer(c) || c.saving) return;
  c.limit += c.pickerKind === 'poster' ? 12 : 6;
  drawComposerArtwork(c);
}
function closeComposerArtwork() {
  const c = reviewComposer;
  if (!currentReviewComposer(c)) return;
  const kind = c.pickerKind;
  c.pickerKind = null;
  drawComposerArtwork(c);
  c.form.querySelector(kind === 'poster' ? '#reviewPosterChoice' : '#reviewCoverChoice').focus();
}
function chooseComposerArtwork(kind, index) {
  const c = reviewComposer;
  if (!currentReviewComposer(c) || c.saving || c.pickerKind !== kind) return;
  const row = composerImageRows(c, kind)[index];
  if (!row || (!row.original && !c.options.unlocks[kind].unlocked)) return;
  c.art[kind] = row.original ? null : row.path;
  updateComposerArtwork(c);
  for (const b of c.form.querySelectorAll('[data-art-index]')) {
    const r = composerImageRows(c, kind)[Number(b.dataset.artIndex)];
    b.setAttribute(
      'aria-pressed',
      String(
        c.art[kind] === (r.original ? null : r.path) || (r.original && c.art[kind] === r.path),
      ),
    );
  }
}
function updateComposerArtwork(c) {
  const paths = {
    poster: c.art.poster || c.movie.poster_path,
    backdrop: c.art.backdrop || c.movie.backdrop_path,
  };
  for (const [kind, id] of [
    ['poster', 'reviewPosterPreview'],
    ['backdrop', 'reviewCoverPreview'],
  ]) {
    const image = c.form.querySelector('#' + id),
      url = artImage(paths[kind], kind === 'poster' ? 'w185' : 'w780');
    image.hidden = !url;
    if (url && image.getAttribute('src') !== url) image.src = url;
  }
  c.form.querySelector('#reviewArtFilmTitle').textContent = c.movie.title;
}
dialog.addEventListener('close', () => {
  if (!dialog.open) {
    clearTimeout(composerSearchTimer);
    composerSearchVersion++;
    reviewComposer = null;
  }
});
function rememberSocialFilm(f) {
  if (!f?.tmdb || lastSelected?.tmdb === f.tmdb) return;
  lastSelected = { id: f.id, tmdb: f.tmdb };
  state.recentSelections = [
    f.tmdb,
    ...(state.recentSelections || []).filter((i) => i !== f.tmdb),
  ].slice(0, 20);
  save();
}
function openSocialFilm(tmdb) {
  document.querySelector('#search').value = '';
  dialog.close();
  const hash = 'film/' + Number(tmdb);
  if (page() === hash) render();
  else location.hash = hash;
}
detail = function (id) {
  const f = films[id];
  if (!f?.tmdb) return;
  rememberSocialFilm(f);
  openSocialFilm(f.tmdb);
};
async function renderFilmPage(mid) {
  const version = ++filmPageVersion,
    root = document.createElement('section');
  root.className = 'movie-page';
  root.innerHTML = '<p class="loading"><span class="loading-orbit"></span>Opening the film…</p>';
  main.replaceChildren(root);
  if (!accountReady) return;
  try {
    await ensureMyArtwork();
    const movie = await movieDetails(mid);
    if (version !== filmPageVersion || !root.isConnected) return;
    if (Number(movie.id) !== mid) throw Error('This film could not be found.');
    const f = addMovie(movie);
    f.title = movie.title || f.title;
    f.minutes = movie.runtime || f.minutes;
    f.director = movie.credits?.crew?.find((p) => p.job === 'Director')?.name || f.director;
    f.synopsis = movie.overview || f.synopsis;
    f.genre = movie.genres?.[0]?.name || f.genre;
    f._originalImage = artImage(movie.poster_path) || f._originalImage;
    f._originalBackdrop = movie.backdrop_path || f._originalBackdrop;
    f.loaded = true;
    applyPersonalArtwork(f);
    rememberSocialFilm(f);
    const cast = (movie.credits?.cast || []).filter((p) => Number.isInteger(p.id));
    currentDossier = { film: f, movie, images: filmSceneImages(movie, f) };
    root.innerHTML = `<div class="movie-backdrop"><div id="reviewMovieBackdrop" class="scene-media" aria-hidden="true"></div><div class="movie-backdrop-shade"></div><div class="movie-backdrop-label"><a href="#discover">← Back to your universe</a>${socialMotionButton()}</div></div><div class="movie-editorial-layout"><aside class="movie-poster-column"><div class="movie-page-poster">${f.image ? `<img src="${esc(f.image)}" alt="${esc(f.title)} poster" data-fallback-poster="${esc(JebaCollection.safeFilmImage(f._originalImage))}" onerror="restoreFilmPoster(this)">` : `<span>${esc(f.title)}</span>`}</div><button class="artwork-link" onclick="openFilmArtwork(${mid},'poster')">${journeyProgress?.development?.rank >= 2 ? '✳' : '◇'} Change poster <span>↗</span></button><button class="artwork-link" onclick="openFilmArtwork(${mid},'backdrop')">${journeyProgress?.development?.rank >= 3 ? '✳' : '◇'} Change backdrop <span>↗</span></button><div class="movie-member-actions"><button class="primary" onclick="compose(${mid})">Write a review ↗</button><button onclick="openLog(${f.id})">＋ Log to your diary</button><button id="movieWatchButton" onclick="toggleMoviePageWatch(${f.id},this)">${state.watch.includes(f.id) ? '✓ In watchlist' : '＋ Add to watchlist'}</button></div><div class="movie-your-rating"><span class="eyebrow">YOUR RATING</span><div id="movieOwnRating"><button onclick="compose(${mid})">☆ ☆ ☆ ☆ ☆</button></div><small>Your public review rating</small></div><section id="movieRatings" class="movie-ratings"><p>Opening member ratings…</p></section><button class="artwork-link" onclick="doubleFeature(${f.id})">Plan a double feature ↗</button></aside><div class="movie-editorial-content"><header class="movie-title-heading"><span class="eyebrow">${esc(String(f.year))} / DIRECTED BY ${esc(f.director || 'DIRECTOR NOT LISTED')}</span><h1>${esc(f.title)}<span class="type-stop">.</span></h1><div class="movie-type-meta"><span>${esc(f.minutes ? f.minutes + ' MIN' : 'RUNTIME UNAVAILABLE')}</span><span>${esc((movie.genres || []).map((g) => g.name).join(' / ') || 'FILM')}</span><span>${esc(movie.original_language?.toUpperCase() || '')}</span></div></header>${movie.tagline ? `<p class="movie-tagline">${esc(movie.tagline)}</p>` : ''}<p class="movie-overview">${esc(f.synopsis || 'A synopsis is not available yet.')}</p><div class="movie-section-nav"><a href="#film/${mid}" onclick="scrollFilmSection(event,'filmCommunity')">Reviews ↓</a><a href="#film/${mid}" onclick="scrollFilmSection(event,'movieCast')">Cast ↓</a><a href="#film/${mid}" onclick="scrollFilmSection(event,'movieStreaming')">Where to watch ↓</a></div><section class="film-community" id="filmCommunity"><div class="section-rule"><span>THE FILM / THROUGH YOUR EYES</span><span id="filmReviewCount">MEMBER REVIEWS</span></div><div class="film-review-heading"><h2>What stayed<br><em>with you?</em></h2><button onclick="compose(${mid})">＋ Your review</button></div><div class="film-review-sort"><label for="filmReviewSort">Community reviews</label><select id="filmReviewSort" onchange="filmReviewSort=this.value;loadFilmReviews(${mid})"><option value="recent" ${filmReviewSort === 'recent' ? 'selected' : ''}>Newest first</option><option value="popular" ${filmReviewSort === 'popular' ? 'selected' : ''}>Most liked</option></select></div><div id="filmReviewFeed" aria-live="polite"><p class="loading">Opening reviews…</p></div><button id="moreFilmReviews" hidden onclick="loadFilmReviews(${mid},true,this)">More reviews ↓</button></section><section class="movie-cast-section" id="movieCast"><div class="section-rule"><span>THE PEOPLE / BEHIND THE FRAME</span><span>${cast.length} CAST MEMBERS</span></div><h2>The faces<br><em>of the story.</em></h2><div class="cast-grid">${
      cast
        .slice(0, 12)
        .map(
          (p) =>
            `<button class="cast-card" onclick="openPerson(${p.id},${f.id})">${tmdbImage(p.profile_path) ? `<img src="${tmdbImage(p.profile_path)}" alt="${esc(p.name)}" loading="lazy">` : '<span class="portrait-empty">◉</span>'}<strong>${esc(p.name)}</strong><small>${esc(p.character || 'Cast member')}</small></button>`,
        )
        .join('') || '<p>Cast information is not available yet.</p>'
    }</div>${cast.length > 12 ? `<button onclick="openFilmCast(${mid})">Explore all ${cast.length} cast members ↗</button>` : ''}</section><section class="movie-streaming-section" id="movieStreaming"><div class="section-rule"><span>YOUR NEXT WATCH</span><span>POWERED BY JUSTWATCH</span></div><h2>Find your<br><em>next screening.</em></h2><div id="movieProviderContent"><p>Checking availability…</p></div></section></div></div>`;
    const pref = myArtwork.get(mid),
      images = pref?.backdrop_path
        ? [
            {
              path: pref.backdrop_path,
              url: artImage(pref.backdrop_path, 'w1280'),
              thumbnail: artImage(pref.backdrop_path, 'w300'),
            },
            ...filmSceneImages(movie, f).filter((i) => i.path !== pref.backdrop_path),
          ]
        : filmSceneImages(movie, f);
    forgetScene(filmPageScene);
    filmPageScene = new MovingBackdrop(root.querySelector('#reviewMovieBackdrop'), images, {
      motion: sceneMotionEnabled(),
      cycle: !pref?.backdrop_path,
    });
    activeScenes.add(filmPageScene);
    syncSceneMotion();
    loadFilmReviews(mid);
    loadProviders(
      f.id,
      mid,
      root.querySelector('#movieProviderContent'),
      castPageVersion,
      () => version === filmPageVersion && root.isConnected,
    );
  } catch (error) {
    if (version === filmPageVersion && root.isConnected)
      root.innerHTML = `<div class="empty"><h1>This film is taking a moment.</h1><p>${esc(error.message)}</p><button onclick="render()">Try again ↗</button><a href="#discover">Back home</a></div>`;
  }
}
function scrollFilmSection(event, id) {
  event.preventDefault();
  document.querySelector('#' + id)?.scrollIntoView({
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    block: 'start',
  });
}
function toggleMoviePageWatch(id, button) {
  if (state.watch.includes(id)) state.watch = state.watch.filter((i) => i !== id);
  else state.watch.push(id);
  save();
  button.textContent = state.watch.includes(id) ? '✓ In watchlist' : '＋ Add to watchlist';
  toast(state.watch.includes(id) ? 'Added to your watchlist' : 'Removed from your watchlist');
}
let filmFeedRequest = 0,
  filmFeedPage = 0;
async function loadFilmReviews(mid, more = false, button) {
  const host = document.querySelector('#filmReviewFeed');
  if (!host) return;
  const token = ++filmFeedRequest,
    version = filmPageVersion,
    pageNumber = more ? filmFeedPage + 1 : 0;
  if (button) button.disabled = true;
  if (!more) host.innerHTML = '<p class="loading">Opening reviews…</p>';
  try {
    const d = await api(
      'film-social/' +
        mid +
        '?' +
        new URLSearchParams({ sort: filmReviewSort, page: String(pageNumber) }),
    );
    if (token !== filmFeedRequest || version !== filmPageVersion || !host.isConnected) return;
    filmFeedPage = pageNumber;
    d.posts.forEach((p) => reviewStore.set(p.id, p));
    const html = d.posts.map((p) => socialReviewCard(p, { film: true })).join('');
    if (more) host.insertAdjacentHTML('beforeend', html);
    else
      host.innerHTML =
        html ||
        `<div class="review-empty film-review-empty"><span class="empty-mark">“</span><h3>Your take could be the first.</h3><p>Share what this film made you feel.</p><button onclick="compose(${mid})">Write a review ↗</button></div>`;
    document.querySelector('#moreFilmReviews').hidden = !d.hasMore;
    document.querySelector('#filmReviewCount').textContent =
      d.count + ' ' + (d.count === 1 ? 'MEMBER REVIEW' : 'MEMBER REVIEWS');
    const max = Math.max(1, ...d.histogram.map((r) => Number(r.n)));
    document.querySelector('#movieRatings').innerHTML =
      `<span class="eyebrow">JEBAVERSE RATINGS</span><div class="movie-rating-number">${d.average === null ? '—' : d.average.toFixed(1)}<small> / 5</small></div><div class="rating-histogram" role="img" aria-label="${d.count} member ratings. ${d.histogram.map((r) => r.rating / 2 + ' stars: ' + r.n).join('; ')}">${Array.from(
        { length: 10 },
        (_, i) => {
          const n = Number(d.histogram.find((r) => Number(r.rating) === i + 1)?.n || 0);
          return `<div title="${(i + 1) / 2} stars · ${n} ${n === 1 ? 'review' : 'reviews'}"><i style="height:${n ? Math.max(5, (70 * n) / max) : 2}px"></i><small>${i === 0 ? '½' : i === 9 ? '5' : ''}</small></div>`;
        },
      ).join('')}</div><p>${d.count} ${d.count === 1 ? 'member review' : 'member reviews'}</p>`;
    document.querySelector('#movieOwnRating').innerHTML =
      `<button onclick="compose(${mid})" aria-label="${d.ownReview ? 'Edit' : 'Add'} your review">${d.ownReview ? stars(d.ownReview.rating) : '☆ ☆ ☆ ☆ ☆'}</button>`;
  } catch (error) {
    if (token === filmFeedRequest && version === filmPageVersion && host.isConnected)
      host.innerHTML = `<p>${esc(error.message)}</p><button onclick="loadFilmReviews(${mid})">Retry reviews</button>`;
  } finally {
    if (token === filmFeedRequest && button?.isConnected) button.disabled = false;
  }
}
async function openFilmCast(mid) {
  const token = ++artworkRequest;
  show('<p>Opening the cast…</p>');
  const version = dossierSequence;
  try {
    const movie = await movieDetails(mid);
    if (!dialog.open || version !== dossierSequence || token !== artworkRequest) return;
    const f = films.find((f) => f?.tmdb === mid);
    show(
      `<div class="eyebrow">THE PEOPLE BEHIND THE FILM</div><h2>${esc(movie.title)}</h2><div class="cast-grid">${(
        movie.credits?.cast || []
      )
        .filter((p) => Number.isInteger(p.id))
        .map(
          (p) =>
            `<button class="cast-card" onclick="openPerson(${p.id},${f.id})">${tmdbImage(p.profile_path) ? `<img src="${tmdbImage(p.profile_path)}" alt="${esc(p.name)}" loading="lazy">` : '<span class="portrait-empty">◉</span>'}<strong>${esc(p.name)}</strong><small>${esc(p.character || '')}</small></button>`,
        )
        .join('')}</div>`,
    );
  } catch (error) {
    if (dialog.open && version === dossierSequence)
      show('<h2>Cast unavailable</h2><p>' + esc(error.message) + '</p>');
  }
}
async function openFilmArtwork(mid, kind) {
  const token = ++artworkRequest;
  show('<p class="loading">Opening the artwork studio…</p>');
  const version = dossierSequence;
  try {
    const d = await api('artwork-options/' + mid);
    if (token !== artworkRequest || !dialog.open || version !== dossierSequence) return;
    const unlock = d.unlocks[kind],
      rows = kind === 'poster' ? d.posters : d.backdrops,
      current = d.current[kind + '_path'];
    show(
      `<div class="eyebrow">${esc(d.title)} / YOUR ART DIRECTION</div><h2>${kind === 'poster' ? 'A different poster.' : 'Set the scene.'}</h2><p>${unlock.unlocked ? 'Choose the artwork that feels like your version of the film. Saved to your account, across devices.' : `Develop ${esc(journeyProgress?.character.name || 'your character')} to rank ${unlock.rank}: ${unlock.xp} character XP and ${unlock.chapters} finished ${unlock.chapters === 1 ? 'chapter' : 'chapters'}. Browse now; your studio opens when you get there.`}</p>${unlock.unlocked ? '' : `<div class="artwork-locked-note"><span>◇ RANK ${unlock.rank} UNLOCK</span><button onclick="dialog.close();location.hash='journey'">Continue your story ↗</button></div>`}<label class="artwork-language">Image language <select onchange="filterArtworkLanguage(this.value)"><option value="all">All languages</option>${[
        ...new Set(rows.map((i) => i.language || 'unspecified')),
      ]
        .sort()
        .map(
          (lang) =>
            `<option value="${esc(lang)}">${lang === 'unspecified' ? 'Unspecified' : lang.toUpperCase()}</option>`,
        )
        .join(
          '',
        )}</select></label><div class="artwork-options ${kind}" role="group" aria-label="Choose a ${kind}">${rows.map((image, i) => `<button data-image-language="${esc(image.language || 'unspecified')}" ${!unlock.unlocked ? 'disabled' : ''} aria-pressed="${current ? current === image.path : i === 0}" aria-label="Use ${kind} ${i + 1}${image.original ? ', original artwork' : ''}" onclick="saveFilmArtwork(${mid},'${kind}',${jsValue(image.path)},this)"><img src="${artImage(image.path, kind === 'poster' ? 'w185' : 'w300')}" alt="${esc(d.title)} ${kind} option ${i + 1}" loading="lazy"><span>${image.original ? 'Original' : image.language?.toUpperCase() || 'Image ' + String(i + 1).padStart(2, '0')}</span>${current === image.path ? '<b>✓ YOURS</b>' : ''}</button>`).join('') || '<p>No alternate artwork has been supplied for this film.</p>'}</div><div class="artwork-studio-footer"><p>Film images via TMDB · © respective rights holders</p><button ${!current ? 'disabled' : ''} onclick="saveFilmArtwork(${mid},'${kind}',null,this)">Restore original ${kind}</button></div><p id="artworkError" role="alert"></p>`,
    );
    dialog.classList.add('artwork-dialog');
  } catch (error) {
    if (token === artworkRequest && dialog.open && version === dossierSequence)
      show(
        '<h2>Artwork is taking a moment.</h2><p>' +
          esc(error.message) +
          '</p><button onclick="openFilmArtwork(' +
          mid +
          ",'" +
          kind +
          '\')">Try again ↗</button>',
      );
  }
}
function filterArtworkLanguage(value) {
  document
    .querySelectorAll('.artwork-options [data-image-language]')
    .forEach(
      (button) => (button.hidden = value !== 'all' && button.dataset.imageLanguage !== value),
    );
}
async function saveFilmArtwork(mid, kind, path, button) {
  button.disabled = true;
  const studio = dialog.querySelector('.artwork-options');
  studio?.querySelectorAll('button').forEach((b) => (b.disabled = true));
  try {
    const d = await api('artwork', { movieId: mid, kind, path });
    myArtwork.set(mid, d.current);
    films.filter((f) => f.tmdb === mid).forEach(applyPersonalArtwork);
    dialog.close();
    render();
    toast(path ? 'Your ' + kind + ' is saved' : 'Original ' + kind + ' restored');
  } catch (error) {
    if (document.querySelector('#artworkError'))
      document.querySelector('#artworkError').textContent = error.message;
    studio?.querySelectorAll('button').forEach((b) => (b.disabled = false));
    if (button.isConnected) button.disabled = false;
  }
}
async function renderMemberPage(uid) {
  const request = ++memberRequest,
    root = document.createElement('section');
  root.className = 'member-page';
  root.innerHTML = '<p class="loading">Loading profile…</p>';
  main.replaceChildren(root);
  if (!accountReady) return;
  try {
    const data = await api('members/' + encodeURIComponent(uid));
    if (request !== memberRequest || !root.isConnected) return;
    const m = data.member,
      c = data.counts;
    data.posts.forEach((p) => reviewStore.set(p.id, p));
    root.innerHTML = `<a href="#community" class="text-action">← Back to reviews</a><header class="member-heading"><img src="/cinema/avatars/${['batman', 'spider-man', 'darth-vader', 'iron-man', 'harry-potter', 'joker'].includes(m.character) ? m.character : 'batman'}.svg" alt=""><div><span class="eyebrow">Member profile</span><h1>${esc(m.name)}</h1><p>${esc(m.bio || 'No bio yet.')}</p><div class="member-stats"><span><b>${c.reviews}</b> reviews</span><span><b data-follower-count>${c.followers}</b> followers</span><span><b>${c.following}</b> following</span></div></div>${account.id !== uid ? `<button class="primary" data-follow="${esc(uid)}" aria-pressed="${!!c.isFollowing}" onclick="followReviewer(${jsValue(uid)},${!c.isFollowing},this)">${c.isFollowing ? 'Following' : '＋ Follow'}</button>` : '<a href="#account">Edit your profile ↗</a>'}</header><div class="section-rule"><span>THEIR PUBLIC REVIEWS</span><span>PERSONAL DIARIES STAY PRIVATE</span></div><div id="memberReviews">${data.posts.map(socialReviewCard).join('') || '<div class="empty">No public reviews yet.</div>'}</div>${data.hasMore ? '<button id="memberMore">More reviews ↓</button>' : ''}`;
    let currentPage = 0;
    const more = root.querySelector('#memberMore');
    if (more)
      more.onclick = async () => {
        more.disabled = true;
        try {
          const d = await api('members/' + encodeURIComponent(uid) + '?page=' + (currentPage + 1));
          if (request !== memberRequest || !root.isConnected) return;
          currentPage++;
          d.posts.forEach((p) => reviewStore.set(p.id, p));
          root
            .querySelector('#memberReviews')
            .insertAdjacentHTML('beforeend', d.posts.map(socialReviewCard).join(''));
          more.hidden = !d.hasMore;
        } catch (error) {
          if (root.isConnected) toast(error.message);
        } finally {
          if (more.isConnected) more.disabled = false;
        }
      };
  } catch (error) {
    if (request === memberRequest && root.isConnected)
      root.innerHTML =
        '<div class="empty"><p>' +
        esc(error.message) +
        '</p><a href="#community">Back to reviews ↗</a></div>';
  }
}
journeyBanner = function () {
  document.querySelector('.home-story-prompt')?.remove();
  document.querySelector('.journey-signal')?.remove();
  const cue = document.querySelector('#homeStoryCue');
  if (cue && journeyProgress) cue.innerHTML = mobileStoryCue(journeyProgress);
  const host = document.querySelector('#homeCompanion');
  if (host && journeyProgress) {
    host.innerHTML = companionCard(journeyProgress, true);
    syncSceneMotion();
  }
};
const socialPreviousShow = show;
show = function (html) {
  dialog.classList.remove('artwork-dialog');
  socialPreviousShow(html);
};
const socialPreviousRender = render;
render = function () {
  socialRenderVersion++;
  filmPageVersion++;
  reviewRequest++;
  memberRequest++;
  forgetScene(filmPageScene);
  filmPageScene = null;
  const q = document.querySelector('#search').value.trim(),
    route = page(),
    film = route.match(/^film\/([1-9]\d{0,8})$/),
    member = route.match(/^member\/([\w-]{1,100})$/);
  document.body.classList.toggle('is-film', !!film && !q);
  document.body.classList.toggle(
    'is-editorial',
    (route === 'discover' || route === 'community') && !q,
  );
  if (!q && (film || member || route === 'community')) {
    railObserver?.disconnect();
    forgetScene(heroScene);
    heroScene = null;
    spotlightVersion++;
    document.body.classList.remove('cinema-home');
    socialNav();
    applyRewardTheme();
    if (film) renderFilmPage(Number(film[1]));
    else if (member) renderMemberPage(member[1]);
    else renderCommunity();
    syncSceneMotion();
    ensureMyArtwork();
    return;
  }
  socialPreviousRender();
  socialNav();
  if (route === 'discover' && !q) homeSocial();
  ensureMyArtwork();
};
document.querySelector('#search').addEventListener('input', () => {
  filmPageVersion++;
  socialRenderVersion++;
  reviewRequest++;
  memberRequest++;
  forgetScene(filmPageScene);
  filmPageScene = null;
  document.body.classList.remove('is-film', 'is-editorial');
});
document.addEventListener('visibilitychange', () =>
  document.body.classList.toggle('page-asleep', document.hidden),
);
render();
