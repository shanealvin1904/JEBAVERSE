/* Account-owned media and review editions. Film artwork, review artwork and profile art have separate scopes. */
const profileAccents = {
  mint: '#94fbe1',
  gold: '#e5c76d',
  violet: '#b9a0f5',
  rose: '#f0a5bd',
  ice: '#91cde7',
  ember: '#eeb28a',
};
const profileCharacters = [
  'batman',
  'spider-man',
  'darth-vader',
  'iron-man',
  'harry-potter',
  'joker',
];
let studioContext = null,
  reviewPageVersion = 0,
  reviewPageScene = null,
  currentReviewId = null,
  profileViewVersion = 0,
  profileDraft = null,
  profileDraftOwner = null,
  profileSearchToken = 0,
  profileSearchTimer,
  cropEditor = null;
function appearanceOf(profile) {
  let a = profile?.author_appearance ?? profile?.appearance ?? {};
  if (typeof a === 'string')
    try {
      a = JSON.parse(a);
    } catch {
      a = {};
    }
  return {
    tagline: '',
    accent: 'mint',
    layout: 'editorial',
    coverStyle: 'aurora',
    avatarType: 'character',
    avatarSource: 'movie',
    avatarTmdbId: null,
    avatarPath: null,
    avatarCharacter: 'follow',
    backdropType: 'gradient',
    backdropMovieId: null,
    backdropPath: null,
    favorites: [],
    ...a,
  };
}
function profileAvatarURL(profile) {
  const a = appearanceOf(profile);
  if (a.avatarType === 'tmdb' && artImage(a.avatarPath, 'w185'))
    return artImage(a.avatarPath, 'w185');
  if (a.avatarType === 'upload' && /^[a-f0-9-]{36}$/.test(profile?.avatar_media_id || ''))
    return '/api/profile-media/' + profile.avatar_media_id;
  const character = profileCharacters.includes(a.avatarCharacter)
    ? a.avatarCharacter
    : profileCharacters.includes(profile?.character)
      ? profile.character
      : 'batman';
  return '/cinema/avatars/' + character + '.svg';
}
window.profileAvatarURL = profileAvatarURL;
function profileImageFallback(image) {
  if (!(image instanceof HTMLImageElement)) return;
  const cover = image.matches('.personal-profile-cover>img'),
    fallback = image.dataset.avatarFallback;
  if (!cover && !fallback) return;
  const character =
      /^(?:\/cinema\/)?avatars\/(batman|spider-man|darth-vader|iron-man|harry-potter|joker)\.svg$/.exec(
        fallback || '',
      ),
    canonical = character ? '/cinema/avatars/' + character[1] + '.svg' : '';
  if (cover) image.hidden = true;
  else if (canonical && image.getAttribute('src') !== canonical) image.src = canonical;
  else image.hidden = true;
  const issue =
    image.closest('#profileLivePreview') && document.querySelector('#profileMediaIssue');
  if (issue) {
    issue.hidden = false;
    issue.textContent = 'A saved image could not load. Choose another image or upload a photo.';
  }
}
document.addEventListener('error', (event) => profileImageFallback(event.target), true);

function profileCoverURL(profile) {
  const a = appearanceOf(profile);
  if (a.backdropType === 'upload' && /^[a-f0-9-]{36}$/.test(profile?.backdrop_media_id || ''))
    return '/api/profile-media/' + profile.backdrop_media_id;
  if (a.backdropType === 'film') return artImage(a.backdropPath, 'w1280');
  return '';
}
function disposeCropEditor() {
  if (cropEditor?.url) URL.revokeObjectURL(cropEditor.url);
  cropEditor = null;
}
const customizationShow = show;
show = function (html) {
  disposeCropEditor();
  studioContext = null;
  dialog.classList.remove('poster-studio', 'profile-customizer', 'photo-crop-dialog');
  customizationShow(html);
};
dialog.addEventListener('close', () => {
  disposeCropEditor();
  studioContext = null;
  profileSearchToken++;
});

openFilmArtwork = function (mid, kind) {
  openArtworkStudio({ scope: 'film', mid, kind });
};
function openReviewArtwork(id, kind) {
  const p = reviewStore.get(id);
  if (p?.movie_id) return openArtworkStudio({ scope: 'review', mid: Number(p.movie_id), id, kind });
  api('review/' + encodeURIComponent(id))
    .then((d) => {
      reviewStore.set(d.review.id, d.review);
      if (d.review.movie_id)
        openArtworkStudio({ scope: 'review', mid: Number(d.review.movie_id), id, kind });
    })
    .catch(report);
}
async function openArtworkStudio(context) {
  show('<p class="loading">Opening the artwork studio…</p>');
  const version = dossierSequence;
  try {
    const tasks = [api('artwork-options/' + context.mid)];
    if (context.scope === 'review') tasks.push(api('review/' + encodeURIComponent(context.id)));
    const [d, review] = await Promise.all(tasks);
    if (!dialog.open || version !== dossierSequence) return;
    const kind = context.kind,
      rows = kind === 'poster' ? d.posters : d.backdrops,
      unlock = context.scope === 'profile' ? { unlocked: true } : d.unlocks[kind];
    if (review && !review.canCustomize) throw Error('Only the author can customize this review.');
    const current =
      context.scope === 'review'
        ? review.review['review_' + kind + '_path']
        : context.scope === 'profile'
          ? appearanceOf(account).backdropMovieId === context.mid
            ? appearanceOf(account).backdropPath
            : null
          : d.current[kind + '_path'];
    const scopeLabel =
      context.scope === 'review'
        ? 'THIS REVIEW ONLY'
        : context.scope === 'profile'
          ? 'YOUR PROFILE COVER'
          : 'YOUR PERSONAL FILM ARTWORK';
    show(
      `<section class="poster-studio-shell"><header class="poster-studio-header"><div class="eyebrow">${scopeLabel}</div><h2>${kind === 'poster' ? 'Choose your poster.' : 'Set your scene.'}</h2><p>${esc(d.title)} · ${unlock.unlocked ? 'Choose an image, then save it to this ' + (context.scope === 'review' ? 'review' : context.scope === 'profile' ? 'profile' : 'account') + '.' : `Reach character rank ${unlock.rank} to save a different ${kind}.`}</p></header><div class="poster-studio-toolbar"><label for="studioLanguage">Image language<select id="studioLanguage" onchange="filterStudioImages(this.value)"><option value="all">All languages</option>${[
        ...new Set(rows.map((i) => i.language || 'unspecified')),
      ]
        .sort()
        .map(
          (lang) =>
            `<option value="${esc(lang)}">${lang === 'unspecified' ? 'Unspecified' : esc(lang.toUpperCase())}</option>`,
        )
        .join(
          '',
        )}</select></label><span id="studioImageCount">${rows.length} images</span></div>${unlock.unlocked ? '' : `<div class="studio-lock"><span>◇ RANK ${unlock.rank} · ${unlock.xp} XP + ${unlock.chapters} ${unlock.chapters === 1 ? 'chapter' : 'chapters'}</span><button onclick="dialog.close();location.hash='journey'">Develop your character ↗</button></div>`}<div class="poster-studio-grid ${kind}" role="group" aria-label="Available ${kind} images">${rows.map((image, i) => `<button type="button" class="poster-studio-option" data-language="${esc(image.language || 'unspecified')}" data-path="${esc(image.path)}" aria-pressed="${current ? current === image.path : i === 0}" aria-label="Select ${kind} ${i + 1}${image.original ? ', original artwork' : ''}" onclick="selectStudioImage(this)"><span class="poster-studio-picture"><img src="${artImage(image.path, kind === 'poster' ? 'w185' : 'w300')}" alt="${esc(d.title)} ${kind} ${i + 1}" loading="lazy"><i aria-hidden="true">✓</i></span><span class="poster-studio-caption"><b>${image.original ? 'Original' : 'Option ' + String(i + 1).padStart(2, '0')}</b><small>${esc(image.language?.toUpperCase() || '—')}</small></span></button>`).join('') || '<p class="empty">No artwork has been supplied for this film.</p>'}</div><p id="studioError" role="alert"></p><footer class="poster-studio-footer"><span>Film artwork via TMDB · © respective rights holders</span><div><button ${!current ? 'disabled' : ''} onclick="restoreStudioArtwork(this)">Restore original</button><button class="primary" id="saveStudioImage" ${!unlock.unlocked || !rows.length ? 'disabled' : ''} onclick="saveStudioArtwork(this)">Save ${kind} ↗</button></div></footer></section>`,
    );
    dialog.classList.add('poster-studio');
    studioContext = {
      ...context,
      rows,
      unlocked: unlock.unlocked,
      current,
      selected: current || rows[0]?.path,
      version: dossierSequence,
    };
  } catch (error) {
    if (dialog.open && version === dossierSequence)
      show(
        '<h2>Artwork is taking a moment.</h2><p>' +
          esc(error.message) +
          '</p><button id="retryStudio">Try again ↗</button>',
      );
    const retry = document.querySelector('#retryStudio');
    if (retry) retry.onclick = () => openArtworkStudio(context);
  }
}
function filterStudioImages(language) {
  const options = [...dialog.querySelectorAll('.poster-studio-option')];
  options.forEach((b) => (b.hidden = language !== 'all' && b.dataset.language !== language));
  document.querySelector('#studioImageCount').textContent =
    options.filter((b) => !b.hidden).length + ' images';
}
function selectStudioImage(button) {
  if (!studioContext) return;
  studioContext.selected = button.dataset.path;
  dialog
    .querySelectorAll('.poster-studio-option')
    .forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
}
function restoreStudioArtwork(button) {
  if (studioContext) saveStudioArtwork(button, true);
}
async function saveStudioArtwork(button, restore = false) {
  const c = studioContext;
  if (!c || (!c.unlocked && !restore)) return;
  const path = restore ? null : c.selected;
  button.disabled = true;
  dialog.querySelectorAll('.poster-studio-footer button').forEach((b) => (b.disabled = true));
  try {
    let d;
    if (c.scope === 'review') {
      d = await api('review-artwork', { id: c.id, kind: c.kind, path });
      reviewStore.set(c.id, d.review);
    } else if (c.scope === 'profile') {
      if (path === null) {
        const body = profileBodyFromAccount();
        body.appearance.backdropType = 'gradient';
        d = await api('profile-appearance', body);
      } else d = await api('profile-backdrop', { movieId: c.mid, path });
      await refreshOwnProfile();
      if (profileDraft) {
        profileDraft.appearance = {
          ...profileDraft.appearance,
          backdropType: appearanceOf(account).backdropType,
          backdropMovieId: appearanceOf(account).backdropMovieId,
          backdropPath: appearanceOf(account).backdropPath,
        };
      }
    } else {
      d = await api('artwork', { movieId: c.mid, kind: c.kind, path });
      myArtwork.set(c.mid, d.current);
      films.filter((f) => f.tmdb === c.mid).forEach(applyPersonalArtwork);
    }
    if (dialog.open && dossierSequence === c.version) {
      dialog.close();
      if (c.scope === 'profile') openProfileCustomizer(true);
    }
    render();
    toast(
      (restore ? 'Original restored' : 'Saved your ' + c.kind) +
        (c.scope === 'review' ? ' for this review' : ''),
    );
  } catch (error) {
    if (dialog.open && dossierSequence === c.version) {
      document.querySelector('#studioError').textContent = error.message;
      dialog.querySelectorAll('.poster-studio-footer button').forEach((b) => (b.disabled = false));
    }
  }
}

async function renderUserReview(id) {
  const version = ++reviewPageVersion,
    root = document.createElement('article');
  root.className = 'user-review-page';
  root.innerHTML = '<p class="loading"><span class="loading-orbit"></span>Opening this review…</p>';
  main.replaceChildren(root);
  if (!accountReady) return;
  try {
    const d = await api('review/' + encodeURIComponent(id));
    if (version !== reviewPageVersion || !root.isConnected) return;
    const p = d.review;
    reviewStore.set(p.id, p);
    currentReviewId = id;
    let movie = null;
    if (p.movie_id)
      try {
        movie = await movieDetails(Number(p.movie_id));
      } catch {}
    if (version !== reviewPageVersion || !root.isConnected) return;
    const poster = artImage(p.review_poster_path || p.poster_path || movie?.poster_path),
      backdrop = p.review_backdrop_path || movie?.backdrop_path,
      own = p.user_id === account.id;
    const a = appearanceOf({ appearance: p.author_appearance });
    root.style.setProperty('--profile-accent', profileAccents[a.accent] || profileAccents.mint);
    root.innerHTML = `<div class="review-edition-cover"><div class="scene-media" id="reviewEditionBackdrop" aria-hidden="true"></div><div class="review-edition-shade"></div><div class="review-edition-top"><a href="${p.movie_id ? '#film/' + p.movie_id : '#community'}">← ${p.movie_id ? 'Back to film' : 'Back to reviews'}</a>${socialMotionButton()}</div></div><div class="review-edition-layout"><aside class="review-edition-poster"><div class="review-edition-poster-image">${poster ? `<img src="${poster}" alt="${esc(p.film)} · ${esc(p.name)}’s review poster">` : `<span>${esc(p.film)}</span>`}</div>${own && p.movie_id ? `<button class="artwork-link" onclick="openReviewArtwork(${jsValue(id)},'poster')">✳ Change review poster ↗</button><button class="artwork-link" onclick="openReviewArtwork(${jsValue(id)},'backdrop')">✳ Change review backdrop ↗</button><button class="primary" onclick="compose(${p.movie_id})">Edit your review ↗</button>` : p.movie_id ? `<button class="primary" onclick="compose(${p.movie_id})">Write your own review ↗</button>` : ''}<p class="review-edition-note">${own ? 'Your artwork choices are saved to this review.' : 'An individual review by ' + esc(p.name) + '.'}</p><button class="artwork-link" onclick="copyReviewLink(${jsValue(id)},this)">Copy review link ↗</button>${p.movie_id ? `<a class="artwork-link" href="#film/${p.movie_id}">Explore the film ↗</a>` : ''}</aside><div class="review-edition-reading"><span class="eyebrow">A REVIEW BY <a href="#member/${encodeURIComponent(p.user_id)}">${esc(p.name.toUpperCase())}</a> / ${esc(p.film_year || '')}</span><h1>${esc(p.film)}<span class="type-stop">.</span></h1><div class="review-edition-body">${socialReviewCard(p, { film: true })}</div><section class="review-discussion" id="reviewDiscussion"><div class="section-rule"><span>THE CONVERSATION</span><span id="editionCommentCount">${p.comments} COMMENTS</span></div><div id="editionComments"><p>Opening comments…</p></div><form id="editionCommentForm"><label for="editionCommentText">Add to the conversation</label><textarea id="editionCommentText" maxlength="1000" required placeholder="What did this film make you feel?"></textarea><p id="editionCommentError" role="alert"></p><button class="primary">Post comment ↗</button></form></section>${p.movie_id ? `<section class="review-edition-watch"><div class="section-rule"><span>WHERE TO WATCH</span><a href="#film/${p.movie_id}">All film details ↗</a></div><h2>Make it your<br><em>next watch.</em></h2><div id="editionProviders"><p>Checking streaming availability…</p></div></section>` : ''}</div></div>`;
    if (backdrop) {
      const frames = [{ path: backdrop, url: artImage(backdrop, 'w1280') }];
      if (movie?.backdrop_path && movie.backdrop_path !== backdrop)
        frames.push({ path: movie.backdrop_path, url: artImage(movie.backdrop_path, 'w1280') });
      reviewPageScene = new MovingBackdrop(root.querySelector('#reviewEditionBackdrop'), frames, {
        motion: sceneMotionEnabled(),
        cycle: false,
      });
      activeScenes.add(reviewPageScene);
    }
    syncSceneMotion();
    renderReviewDiscussion(id, root, version);
    root.querySelector('#editionCommentForm').onsubmit = async (e) => {
      e.preventDefault();
      const field = root.querySelector('#editionCommentText'),
        button = e.submitter;
      button.disabled = true;
      try {
        await api('comment', { id, body: field.value });
        if (!root.isConnected || version !== reviewPageVersion) return;
        field.value = '';
        p.comments = Number(p.comments || 0) + 1;
        root.querySelector('#editionCommentCount').textContent = p.comments + ' COMMENTS';
        root
          .querySelectorAll('[data-review-comments] span')
          .forEach((s) => (s.textContent = p.comments));
        await renderReviewDiscussion(id, root, version);
      } catch (error) {
        if (root.isConnected)
          root.querySelector('#editionCommentError').textContent = error.message;
      } finally {
        if (button.isConnected) button.disabled = false;
      }
    };
    if (p.movie_id) {
      const f = addMovie(
        movie || {
          id: Number(p.movie_id),
          title: p.film,
          release_date: (p.film_year || '') + '-01-01',
          poster_path: p.poster_path,
        },
      );
      loadProviders(
        f.id,
        Number(p.movie_id),
        root.querySelector('#editionProviders'),
        castPageVersion,
        () => version === reviewPageVersion && root.isConnected,
      );
    }
  } catch (error) {
    if (version === reviewPageVersion && root.isConnected)
      root.innerHTML = `<div class="empty"><h1>This review is unavailable.</h1><p>${esc(error.message)}</p><a href="#community">Back to reviews ↗</a></div>`;
  }
}
async function renderReviewDiscussion(id, root, version) {
  try {
    const d = await api('comments/' + encodeURIComponent(id));
    if (version !== reviewPageVersion || !root.isConnected) return;
    root.querySelector('#editionComments').innerHTML =
      d.comments
        .map(
          (c) =>
            `<article class="comment"><a href="#member/${encodeURIComponent(c.user_id)}">${esc(c.name)}</a><p>${esc(c.body)}</p><small>${reviewDate(c.created)}</small></article>`,
        )
        .join('') ||
      '<p class="discussion-empty">Start the conversation. Your thoughts belong here.</p>';
  } catch (error) {
    if (root.isConnected && version === reviewPageVersion)
      root.querySelector('#editionComments').innerHTML = '<p>' + esc(error.message) + '</p>';
  }
}
async function copyReviewLink(id, button) {
  const url = new URL(location.pathname + '#review/' + encodeURIComponent(id), location.origin)
    .href;
  try {
    await navigator.clipboard.writeText(url);
    button.textContent = '✓ Review link copied';
  } catch {
    show(
      '<h2>Your review link.</h2><label for="reviewShareLink">Copy this link</label><input id="reviewShareLink" readonly value="' +
        esc(url) +
        '">',
    );
    document.querySelector('#reviewShareLink').select();
  }
}
const editionComments = commentsFor;
commentsFor = function (id) {
  if (currentReviewId === id && page() === 'review/' + id) {
    document
      .querySelector('#reviewDiscussion')
      ?.scrollIntoView({ behavior: sceneMotionEnabled() ? 'smooth' : 'instant' });
    document.querySelector('#editionCommentText')?.focus();
    return;
  }
  return editionComments(id);
};

function profileHero(profile, counts = {}, own = false) {
  const a = appearanceOf(profile),
    cover = profileCoverURL(profile),
    accent = profileAccents[a.accent] || profileAccents.mint;
  return `<section class="personal-profile cover-${['aurora', 'grid', 'noir'].includes(a.coverStyle) ? a.coverStyle : 'aurora'}" style="--profile-accent:${accent}"><div class="personal-profile-cover">${cover ? `<img src="${cover}" alt="${esc(profile.name)}’s profile cover">` : ''}<div></div><span class="eyebrow">JEBAVERSE / A UNIVERSE OF YOUR OWN</span>${own ? '<button onclick="openProfileCustomizer()">✳ Customize your profile</button>' : ''}</div><div class="personal-profile-info"><img class="personal-profile-avatar" data-avatar-fallback="/cinema/avatars/${profileCharacters.includes(profile.character) ? profile.character : 'batman'}.svg" src="${profileAvatarURL(profile)}" alt="${esc(profile.name)}’s profile picture"><div class="personal-profile-title"><span class="eyebrow">${esc(profile.character.replaceAll('-', ' ').toUpperCase())} / FILM PERSON</span><h1>${esc(profile.name)}</h1>${a.tagline ? `<p class="profile-tagline">${esc(a.tagline)}</p>` : ''}${profile.bio ? `<p class="profile-public-bio">${esc(profile.bio)}</p>` : ''}<div class="member-stats"><span><b>${counts.reviews ?? '—'}</b> ${counts.reviews === 1 ? 'review' : 'reviews'}</span><span><b data-follower-count>${counts.followers ?? '—'}</b> followers</span><span><b>${counts.following ?? '—'}</b> following</span></div></div>${own ? `<div class="personal-profile-actions"><button onclick="openProfileCustomizer()">Edit profile ↗</button><a href="#member/${encodeURIComponent(profile.id)}">View your public profile ↗</a></div>` : `<button class="primary" data-follow="${esc(profile.id)}" aria-pressed="${!!counts.isFollowing}" onclick="followReviewer(${jsValue(profile.id)},${!counts.isFollowing},this)">${counts.isFollowing ? 'Following' : '＋ Follow'}</button>`}</div></section>`;
}
function favoriteShelf() {
  return '<section class="profile-favorites"><div class="section-rule"><span>Favorite films</span></div><div class="profile-favorite-films"></div></section>';
}
async function fillProfileFavorites(host, profile, version) {
  const favorites = appearanceOf(profile).favorites;
  if (!favorites?.length) {
    host.innerHTML =
      '<p class="profile-favorites-empty">' +
      (profile.id === account?.id
        ? 'Add up to four favorite films in Edit profile.'
        : 'Their next favorites are still being discovered.') +
      '</p>';
    return;
  }
  host.innerHTML = '<p>Opening favorite films…</p>';
  const movies = await Promise.allSettled(favorites.map((id) => movieDetails(Number(id))));
  if (!host.isConnected || version !== profileViewVersion) return;
  host.innerHTML = movies
    .map((r, i) =>
      r.status === 'fulfilled'
        ? `<a href="#film/${Number(r.value.id)}" class="profile-favorite-card">${artImage(r.value.poster_path) ? `<img src="${artImage(r.value.poster_path)}" alt="${esc(r.value.title)} poster" loading="lazy">` : ''}<span><strong>${esc(r.value.title)}</strong></span></a>`
        : `<a class="profile-favorite-card unavailable" href="#film/${Number(favorites[i])}">Open favorite ${i + 1} ↗</a>`,
    )
    .join('');
}
const appearanceAccountRender = renderAccount;
renderAccount = function () {
  appearanceAccountRender();
  if (!account) return;
  const old = main.querySelector('.feature'),
    version = ++profileViewVersion,
    wrap = document.createElement('div');
  wrap.className = 'own-profile-presentation';
  wrap.innerHTML = profileHero(account, {}, true) + favoriteShelf();
  if (old) old.replaceWith(wrap);
  else main.prepend(wrap);
  const tools = document.createElement('div');
  tools.className = 'profile-account-actions';
  tools.innerHTML =
    '<a href="login.html?step=character">Change story character ↗</a><button onclick="importLocal()">Import browser collection</button>' +
    (account.isOwner ? '<a href="owner.html">Member control room ↗</a>' : '') +
    '<button onclick="signOutAccount()">Sign out ↗</button>';
  wrap.after(tools);
  fillProfileFavorites(wrap.querySelector('.profile-favorite-films'), account, version);
  api('members/' + encodeURIComponent(account.id))
    .then((d) => {
      if (!wrap.isConnected || version !== profileViewVersion) return;
      const oldHero = wrap.querySelector('.personal-profile');
      oldHero.outerHTML = profileHero(account, d.counts, true);
    })
    .catch(() => {});
};
renderMemberPage = async function (uid) {
  const version = ++profileViewVersion,
    root = document.createElement('section');
  root.className = 'custom-member-page';
  root.innerHTML = '<p class="loading">Opening this film person’s universe…</p>';
  main.replaceChildren(root);
  if (!accountReady) return;
  try {
    const data = await api('members/' + encodeURIComponent(uid));
    if (version !== profileViewVersion || !root.isConnected) return;
    data.posts.forEach((p) => reviewStore.set(p.id, p));
    const a = appearanceOf(data.member);
    root.dataset.favoriteLayout = a.favoriteLayout;
    root.dataset.reviewDensity = a.reviewDensity;
    root.innerHTML = `<a class="text-action" href="#community">← Back to reviews</a>${profileHero(data.member, data.counts, uid === account.id)}${favoriteShelf()}<div class="section-rule"><span>THEIR REVIEWS / THEIR EDITIONS</span><span>${data.counts.reviews} REVIEWS</span></div><div class="profile-review-list ${a.layout === 'gallery' ? 'gallery' : ''}" id="customMemberReviews">${memberReviewMarkup(data.posts, a.layout) || '<div class="empty">Their first review starts with the next film.</div>'}</div>${data.hasMore ? '<button id="customMemberMore">More reviews ↓</button>' : ''}`;
    fillProfileFavorites(root.querySelector('.profile-favorite-films'), data.member, version);
    let memberPage = 0;
    const more = root.querySelector('#customMemberMore');
    if (more)
      more.onclick = async () => {
        more.disabled = true;
        try {
          const d = await api('members/' + encodeURIComponent(uid) + '?page=' + (memberPage + 1));
          if (version !== profileViewVersion || !root.isConnected) return;
          memberPage++;
          d.posts.forEach((p) => reviewStore.set(p.id, p));
          root
            .querySelector('#customMemberReviews')
            .insertAdjacentHTML('beforeend', memberReviewMarkup(d.posts, a.layout));
          more.hidden = !d.hasMore;
        } catch (error) {
          report(error);
        } finally {
          if (more.isConnected) more.disabled = false;
        }
      };
  } catch (error) {
    if (root.isConnected && version === profileViewVersion)
      root.innerHTML =
        '<div class="empty">' +
        esc(error.message) +
        '<br><a href="#community">Back to reviews ↗</a></div>';
  }
};
function memberReviewMarkup(posts, layout) {
  return layout === 'gallery'
    ? posts
        .map(
          (p) =>
            `<a class="review-gallery-card" href="#review/${encodeURIComponent(p.id)}"><div>${artImage(p.review_poster_path || p.poster_path) ? `<img src="${artImage(p.review_poster_path || p.poster_path)}" alt="${esc(p.film)} review poster" loading="lazy">` : ''}<span>READ REVIEW ↗</span></div><h3>${esc(p.film)}</h3>${stars(p.rating)}<small>${reviewDate(p.created)}</small></a>`,
        )
        .join('')
    : posts.map(socialReviewCard).join('');
}
function profileBodyFromAccount() {
  return { name: account.name, bio: account.bio || '', appearance: appearanceOf(account) };
}
async function refreshOwnProfile(owner = account?.id) {
  if (!owner || account?.id !== owner) throw Error('Your account changed. Reload before saving.');
  const d = await api('me', undefined, owner);
  if (d.user?.id !== owner || account?.id !== owner)
    throw Error('Your account changed. Reload before saving.');
  account = { ...d.user, isOwner: d.isOwner };
  return account;
}
function readProfileDraft() {
  const form = document.querySelector('#profileStudioForm');
  if (!form) return profileDraft;
  const value = (id) => form.querySelector('#' + id)?.value;
  profileDraft = {
    name: value('profileDisplayName'),
    bio: value('profileBio'),
    appearance: {
      ...profileDraft.appearance,
      tagline: value('profileTagline'),
      accent: value('profileAccent'),
      layout: value('profileLayout'),
      coverStyle: value('profileCoverStyle'),
      avatarType: value('profileAvatarType'),
      avatarCharacter: value('profileAvatarCharacter'),
      backdropType: value('profileBackdropType'),
    },
  };
  return profileDraft;
}
editProfile = function () {
  openProfileCustomizer();
};
function openProfileCustomizer(keepDraft = false) {
  if (!account) return;
  if (!keepDraft || !profileDraft || profileDraftOwner !== account.id) {
    profileDraft = profileBodyFromAccount();
    profileDraft.appearance = {
      ...profileDraft.appearance,
      favorites: [...(profileDraft.appearance.favorites || [])],
    };
    profileDraftOwner = account.id;
  }
  const a = profileDraft.appearance;
  show(
    `<div class="profile-studio-heading"><div class="eyebrow">YOUR PROFILE / YOUR ART DIRECTION</div><h2>Make it feel like you.</h2><p>Photo, cover, colors and your four essential films.</p></div><form id="profileStudioForm"><div class="profile-editor-media"><img src="${profileAvatarURL({ ...account, appearance: a })}" alt="Your current profile picture"><div><button type="button" onclick="pickProfileImage('avatar')">Upload profile picture ↗</button><button type="button" onclick="pickProfileImage('backdrop')">Upload profile cover ↗</button><button type="button" onclick="openProfileFilmSearch('cover')">Choose a film backdrop ↗</button></div></div><div class="profile-editor-fields"><label>Screen name<input id="profileDisplayName" maxlength="40" required value="${esc(profileDraft.name)}"></label><label>Profile tagline<input id="profileTagline" maxlength="80" value="${esc(a.tagline || '')}" placeholder="Your life in a line of cinema."></label><label class="wide-field">Bio<textarea id="profileBio" maxlength="240">${esc(profileDraft.bio || '')}</textarea></label><label>Accent color<select id="profileAccent">${Object.keys(
      profileAccents,
    )
      .map(
        (color) =>
          `<option value="${color}" ${a.accent === color ? 'selected' : ''}>${color[0].toUpperCase() + color.slice(1)}</option>`,
      )
      .join(
        '',
      )}</select></label><label>Review layout<select id="profileLayout"><option value="editorial" ${a.layout === 'editorial' ? 'selected' : ''}>Editorial · full reviews</option><option value="gallery" ${a.layout === 'gallery' ? 'selected' : ''}>Gallery · poster editions</option></select></label><label>Profile picture<select id="profileAvatarType"><option value="character" ${a.avatarType === 'character' ? 'selected' : ''}>Character icon</option>${a.avatarPath ? `<option value="tmdb" ${a.avatarType === 'tmdb' ? 'selected' : ''}>Your TMDB image</option>` : ''}${account.avatar_media_id ? `<option value="upload" ${a.avatarType === 'upload' ? 'selected' : ''}>Your uploaded photo</option>` : ''}</select></label><label>Character icon<select id="profileAvatarCharacter"><option value="follow" ${a.avatarCharacter === 'follow' ? 'selected' : ''}>Your story character</option>${profileCharacters.map((c) => `<option value="${c}" ${a.avatarCharacter === c ? 'selected' : ''}>${esc(c.replaceAll('-', ' '))}</option>`).join('')}</select></label><label>Profile cover<select id="profileBackdropType"><option value="gradient" ${a.backdropType === 'gradient' ? 'selected' : ''}>Ambient artwork</option>${a.backdropPath ? `<option value="film" ${a.backdropType === 'film' ? 'selected' : ''}>Your film backdrop</option>` : ''}${account.backdrop_media_id ? `<option value="upload" ${a.backdropType === 'upload' ? 'selected' : ''}>Your uploaded cover</option>` : ''}</select></label><label>Ambient cover style<select id="profileCoverStyle">${['aurora', 'grid', 'noir'].map((c) => `<option value="${c}" ${a.coverStyle === c ? 'selected' : ''}>${c[0].toUpperCase() + c.slice(1)}</option>`).join('')}</select></label></div><div class="profile-favorites-editor"><div><span class="eyebrow">YOUR FOUR ESSENTIAL FILMS</span><button type="button" ${a.favorites.length >= 4 ? 'disabled' : ''} onclick="openProfileFilmSearch('favorite')">＋ Add a favorite</button></div><div id="profileDraftFavorites">${a.favorites.length ? '<p>Opening favorites…</p>' : '<p>Choose up to four films that feel like you.</p>'}</div></div><p class="profile-sharing-note">Your profile images, screen name, bio and favorites are visible to JEBAVERSE members.</p><p id="profileStudioError" role="alert"></p><button class="primary" type="submit">Save your profile ↗</button></form>`,
  );
  dialog.classList.add('profile-customizer');
  const form = document.querySelector('#profileStudioForm');
  form.oninput = () => readProfileDraft();
  form.onchange = () => readProfileDraft();
  const owner = account.id,
    version = dossierSequence;
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (form.dataset.saving === 'true' || !profileFlowCurrent(owner, version, form)) return;
    const body = readProfileDraft(),
      controls = [...form.querySelectorAll('input,select,textarea,button')].map((el) => ({
        el,
        disabled: el.disabled,
      }));
    form.dataset.saving = 'true';
    controls.forEach(({ el }) => (el.disabled = true));
    try {
      await api('profile-appearance', body, owner);
      await refreshOwnProfile(owner);
      if (profileFlowCurrent(owner, version, form)) {
        if (profileDraftOwner === owner) profileDraft = null;
        dialog.close();
        render();
        toast('Your profile is saved');
      }
    } catch (error) {
      if (profileFlowCurrent(owner, version, form)) {
        form.querySelector('#profileStudioError').textContent = error.message;
        controls.forEach(({ el, disabled }) => (el.disabled = disabled));
        delete form.dataset.saving;
      }
    }
  };
  fillDraftFavorites();
}
async function fillDraftFavorites() {
  const host = document.querySelector('#profileDraftFavorites'),
    ids = [...(profileDraft?.appearance.favorites || [])];
  if (!host) return;
  const results = await Promise.allSettled(ids.map((id) => movieDetails(id)));
  if (
    !host.isConnected ||
    JSON.stringify(ids) !== JSON.stringify(profileDraft?.appearance.favorites)
  )
    return;
  host.innerHTML =
    results
      .map(
        (r, i) =>
          `<div class="draft-favorite">${r.status === 'fulfilled' && artImage(r.value.poster_path) ? `<img src="${artImage(r.value.poster_path, 'w92')}" alt="">` : ''}<span>${esc(r.status === 'fulfilled' ? r.value.title : 'Film ' + ids[i])}</span><button type="button" onclick="removeDraftFavorite(${ids[i]})" aria-label="Remove favorite ${i + 1}">×</button></div>`,
      )
      .join('') || '<p>Choose up to four films that feel like you.</p>';
}
function removeDraftFavorite(id) {
  readProfileDraft();
  profileDraft.appearance.favorites = profileDraft.appearance.favorites.filter((i) => i !== id);
  openProfileCustomizer(true);
}
function openProfileFilmSearch(mode) {
  readProfileDraft();
  show(
    `<button onclick="openProfileCustomizer(true)">← Back to profile</button><div class="eyebrow">${mode === 'cover' ? 'YOUR PROFILE COVER' : 'YOUR FAVORITE FILMS'}</div><h2>${mode === 'cover' ? 'Find your scene.' : 'Your essential cinema.'}</h2><label for="profileFilmSearch">Search for a film</label><input id="profileFilmSearch" type="search" autocomplete="off" maxlength="120" placeholder="Film title…"><div id="profileFilmSearchResults" class="profile-film-results"></div>`,
  );
  const token = ++profileSearchToken,
    host = document.querySelector('#profileFilmSearchResults'),
    field = document.querySelector('#profileFilmSearch');
  const draw = (movies) => {
    if (token !== profileSearchToken || !host.isConnected) return;
    host.innerHTML =
      movies
        .map(
          (m) =>
            `<button class="profile-film-result" onclick="chooseProfileFilm(${m.id},'${mode}')">${artImage(m.poster_path, 'w92') ? `<img src="${artImage(m.poster_path, 'w92')}" alt="">` : ''}<span><strong>${esc(m.title)}</strong><small>${esc((m.release_date || '').slice(0, 4))}</small></span><b>↗</b></button>`,
        )
        .join('') || '<p>No matching films. Try another title.</p>';
  };
  draw(
    films.slice(0, 12).map((f) => ({
      id: f.tmdb,
      title: f.title,
      release_date: String(f.year),
      poster_path: f.image?.split('/').at(-1) ? '/' + f.image.split('/').at(-1) : null,
    })),
  );
  let request = 0;
  field.oninput = () => {
    clearTimeout(profileSearchTimer);
    const q = field.value.trim(),
      r = ++request;
    if (q.length < 2) return;
    host.innerHTML = '<p>Finding films…</p>';
    profileSearchTimer = setTimeout(async () => {
      try {
        const d = await api('search?q=' + encodeURIComponent(q));
        if (r === request) draw((d.results || []).filter((m) => !m.adult).slice(0, 10));
      } catch (error) {
        if (token === profileSearchToken && r === request && host.isConnected)
          host.innerHTML = '<p>' + esc(error.message) + '</p>';
      }
    }, 300);
  };
  field.focus();
}
function chooseProfileFilm(id, mode) {
  if (mode === 'cover') {
    openArtworkStudio({ scope: 'profile', mid: id, kind: 'backdrop' });
    return;
  }
  if (profileDraft.appearance.favorites.length >= 4) return toast('Choose up to four favorites.');
  if (!profileDraft.appearance.favorites.includes(id)) profileDraft.appearance.favorites.push(id);
  openProfileCustomizer(true);
}
function profileFlowCurrent(owner, version, node) {
  return (
    account?.id === owner &&
    dialog.open &&
    dossierSequence === version &&
    (!node || node.isConnected)
  );
}
function pickProfileImage(kind) {
  if (!account || !['avatar', 'backdrop'].includes(kind)) return;
  readProfileDraft();
  const context = { owner: account.id, version: dossierSequence },
    input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif,.heic,.heif';
  input.hidden = true;
  document.body.append(input);
  input.onchange = () => {
    const file = input.files?.[0];
    input.remove();
    if (file && profileFlowCurrent(context.owner, context.version))
      openProfileImageEditor(file, kind, context);
  };
  input.oncancel = () => input.remove();
  input.click();
}
async function openProfileImageEditor(
  file,
  kind,
  context = { owner: account?.id, version: dossierSequence },
) {
  if (!profileFlowCurrent(context.owner, context.version)) return;
  if (file.size > 20000000) return toast('Choose a photo under 20 MB.');
  const type = String(file.type || '').toLowerCase(),
    extension = String(file.name || '')
      .split('.')
      .at(-1)
      ?.toLowerCase();
  if (
    (type &&
      ![
        'image/jpeg',
        'image/jpg',
        'image/png',
        'image/webp',
        'image/avif',
        'image/heic',
        'image/heif',
      ].includes(type)) ||
    (!type && !['jpg', 'jpeg', 'png', 'webp', 'avif', 'heic', 'heif'].includes(extension))
  )
    return toast('Use a JPG, PNG, WebP, AVIF or supported HEIC photo.');
  const url = URL.createObjectURL(file),
    image = new Image();
  image.src = url;
  try {
    await image.decode();
  } catch {
    URL.revokeObjectURL(url);
    return toast('This browser could not read that photo. Export it as JPG or PNG and try again.');
  }
  if (!profileFlowCurrent(context.owner, context.version)) {
    URL.revokeObjectURL(url);
    return;
  }
  if (image.naturalWidth * image.naturalHeight > 50000000) {
    URL.revokeObjectURL(url);
    return toast('Choose a photo below 50 megapixels.');
  }
  if (!image.naturalWidth || !image.naturalHeight) {
    URL.revokeObjectURL(url);
    return toast('This photo has no readable image data.');
  }
  show(
    `<button onclick="openProfileCustomizer(true)">← Back to profile</button><div class="eyebrow">YOUR ${kind === 'avatar' ? 'PROFILE PICTURE' : 'BACKDROP'}</div><h2>Find your frame.</h2><canvas id="profileCropCanvas" width="${kind === 'avatar' ? 512 : 1600}" height="${kind === 'avatar' ? 512 : 600}" aria-label="Cropped profile image preview"></canvas><div class="crop-controls"><label>Zoom<input id="cropZoom" type="range" min="1" max="3" step="0.01" value="1"></label><label>Horizontal focus<input id="cropX" type="range" min="0" max="100" value="50"></label><label>Vertical focus<input id="cropY" type="range" min="0" max="100" value="50"></label></div><p class="profile-sharing-note">Choose the frame, then save. Your photo is resized and its original metadata removed.</p><p id="profileCropError" role="alert"></p><button class="primary" id="saveCroppedProfileImage">Save ${kind === 'avatar' ? 'profile picture' : 'backdrop'} ↗</button>`,
  );
  dialog.classList.add('photo-crop-dialog');
  const c = { image, url, kind, owner: context.owner, version: dossierSequence, busy: false };
  cropEditor = c;
  const draw = () => {
    if (cropEditor !== c) return;
    const canvas = dialog.querySelector('#profileCropCanvas'),
      ctx = canvas.getContext('2d'),
      scale =
        Math.max(canvas.width / image.naturalWidth, canvas.height / image.naturalHeight) *
        Number(dialog.querySelector('#cropZoom').value),
      w = canvas.width / scale,
      h = canvas.height / scale,
      x = ((image.naturalWidth - w) * Number(dialog.querySelector('#cropX').value)) / 100,
      y = ((image.naturalHeight - h) * Number(dialog.querySelector('#cropY').value)) / 100;
    ctx.fillStyle = '#0b1420';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, x, y, w, h, 0, 0, canvas.width, canvas.height);
  };
  ['cropZoom', 'cropX', 'cropY'].forEach((id) => (dialog.querySelector('#' + id).oninput = draw));
  draw();
  dialog.querySelector('#saveCroppedProfileImage').onclick = async (e) => {
    if (c.busy || cropEditor !== c || !profileFlowCurrent(c.owner, c.version)) return;
    c.busy = true;
    const button = e.currentTarget,
      label = button.textContent,
      cropInputs = [...dialog.querySelectorAll('.crop-controls input')];
    cropInputs.forEach((input) => (input.disabled = true));
    button.disabled = true;
    button.textContent = 'Saving photo…';
    const controller = new AbortController(),
      timer = setTimeout(() => controller.abort(), 45000);
    try {
      const canvas = dialog.querySelector('#profileCropCanvas');
      let blob;
      for (const quality of [0.88, 0.78, 0.66]) {
        blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
        if (blob && blob.size <= 1500000) break;
      }
      if (!blob || blob.size > 1500000)
        throw Error('This photo could not be prepared. Try a smaller image.');
      const r = await fetch('/api/profile-media?kind=' + kind, {
          method: 'POST',
          headers: { 'Content-Type': 'image/jpeg', 'X-Jebaverse-Account': c.owner },
          body: blob,
          signal: controller.signal,
        }),
        data = await r
          .json()
          .catch(() => ({ error: 'Photo storage is unavailable. Please try again.' }));
      if (!r.ok) throw Error(data.error || 'Could not save your photo.');
      await refreshOwnProfile(c.owner);
      if (
        cropEditor === c &&
        profileFlowCurrent(c.owner, c.version) &&
        profileDraft &&
        profileDraftOwner === c.owner
      )
        profileDraft.appearance[kind === 'avatar' ? 'avatarType' : 'backdropType'] =
          appearanceOf(account)[kind === 'avatar' ? 'avatarType' : 'backdropType'];
      if (cropEditor === c && profileFlowCurrent(c.owner, c.version)) {
        openProfileCustomizer(true);
        render();
        toast(kind === 'avatar' ? 'Profile picture saved' : 'Backdrop saved');
      }
    } catch (error) {
      if (cropEditor === c && profileFlowCurrent(c.owner, c.version)) {
        dialog.querySelector('#profileCropError').textContent =
          error.name === 'AbortError'
            ? 'The upload took too long. Your crop is still here; please retry.'
            : error.message;
        button.disabled = false;
        button.textContent = label;
        cropInputs.forEach((input) => (input.disabled = false));
        c.busy = false;
      }
    } finally {
      clearTimeout(timer);
    }
  };
}

const customizationRender = render;
render = function () {
  reviewPageVersion++;
  profileViewVersion++;
  forgetScene(reviewPageScene);
  reviewPageScene = null;
  currentReviewId = null;
  const route = page(),
    review = route.match(/^review\/([\w-]{1,100})$/),
    search = document.querySelector('#search').value.trim();
  document.body.classList.toggle('is-review', !!review && !search);
  if (review && !search) {
    socialRenderVersion++;
    filmPageVersion++;
    memberRequest++;
    railObserver?.disconnect();
    forgetScene(heroScene);
    heroScene = null;
    forgetScene(filmPageScene);
    filmPageScene = null;
    spotlightVersion++;
    document.body.classList.remove('cinema-home', 'is-film', 'is-editorial');
    socialNav();
    applyRewardTheme();
    renderUserReview(review[1]);
    syncSceneMotion();
    return;
  }
  customizationRender();
};
document.querySelector('#search').addEventListener('input', () => {
  reviewPageVersion++;
  profileViewVersion++;
  forgetScene(reviewPageScene);
  reviewPageScene = null;
  document.body.classList.remove('is-review');
});
render();
