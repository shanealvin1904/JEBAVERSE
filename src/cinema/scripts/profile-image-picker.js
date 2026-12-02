/* Only catalogue-verified TMDB paths are saved. Device images use the existing crop/upload flow. */
let profileImagePicker = null,
  profileImageGeneration = 0;
const imagePickerPreviousShow = show;
show = function (html) {
  profileImageGeneration++;
  if (profileImagePicker) clearTimeout(profileImagePicker.timer);
  profileImagePicker = null;
  dialog.classList.remove('profile-tmdb-picker');
  imagePickerPreviousShow(html);
};
dialog.addEventListener('close', () => {
  if (!dialog.open) {
    profileImageGeneration++;
    if (profileImagePicker) clearTimeout(profileImagePicker.timer);
    profileImagePicker = null;
  }
});
function currentProfileImagePicker(c) {
  return (
    !!c &&
    profileImagePicker === c &&
    c.generation === profileImageGeneration &&
    dialog.open &&
    c.host.isConnected &&
    account?.id === c.owner
  );
}
function catalogueImagePath(value) {
  if (typeof value !== 'string') return '';
  if (/^\/[\w-]+\.(jpg|png|webp)$/.test(value)) return value;
  return (
    value.match(/^https:\/\/image\.tmdb\.org\/t\/p\/\w+(\/[\w-]+\.(?:jpg|png|webp))$/)?.[1] || ''
  );
}
function openProfileTMDB(kind) {
  if (!account || !['avatar', 'backdrop'].includes(kind)) return;
  readProfileDraft();
  if (!profileDraft || profileDraftOwner !== account.id) return;
  const avatar = kind === 'avatar';
  show(
    `<section class="profile-tmdb-shell"><button type="button" class="tmdb-back" onclick="openProfileCustomizer(true)">← Back to profile</button><div class="eyebrow">IMAGES FROM TMDB</div><h2>${avatar ? 'Choose a profile picture.' : 'Choose a backdrop.'}</h2><p>${avatar ? 'Search movie artwork or a person’s portraits.' : 'Search a movie, then choose a backdrop.'}</p><div id="profileTmdbSearchArea"><label class="sr-only" for="profileTmdbSearch">${avatar ? 'Search movies or people' : 'Search movies'}</label><input id="profileTmdbSearch" type="search" maxlength="80" autocomplete="off" placeholder="${avatar ? 'Movie title or person’s name…' : 'Movie title…'}"></div><div id="profileTmdbBody" aria-live="polite"></div><p id="profileTmdbError" role="alert"></p><div class="profile-tmdb-footer"><span>Images via TMDB · © respective rights holders</span><button type="button" class="primary" id="saveTmdbProfileImage" hidden onclick="saveProfileTMDBImage()">Use this image ↗</button></div></section>`,
  );
  dialog.classList.add('profile-tmdb-picker');
  const c = {
    kind,
    owner: account.id,
    generation: profileImageGeneration,
    host: dialog.querySelector('#profileTmdbBody'),
    request: 0,
    timer: null,
    query: '',
    results: [],
    item: null,
    images: [],
    selected: null,
    loadedPaths: new Set(),
    failedPaths: new Set(),
    limit: avatar ? 12 : 6,
    saving: false,
  };
  profileImagePicker = c;
  c.results = films
    .filter((f) => f.tmdb)
    .slice(0, 12)
    .map((f) => ({
      id: Number(f.tmdb),
      source: 'movie',
      title: f.title,
      year: f.year,
      path: catalogueImagePath(
        kind === 'backdrop'
          ? f._originalBackdrop || f.backdrop || f._originalImage || f.image
          : f._originalImage || f.image,
      ),
    }))
    .filter((row) => row.path);
  drawProfileTMDBResults(c);
  const field = dialog.querySelector('#profileTmdbSearch');
  field.oninput = () => {
    if (!currentProfileImagePicker(c) || c.saving) return;
    clearTimeout(c.timer);
    const query = field.value.trim(),
      request = ++c.request;
    c.query = query;
    c.item = null;
    c.selected = null;
    dialog.querySelector('#saveTmdbProfileImage').hidden = true;
    dialog.querySelector('#profileTmdbError').textContent = '';
    if (query.length < 2) {
      c.host.innerHTML =
        '<p class="tmdb-search-note">Type at least two characters to search TMDB.</p>';
      return;
    }
    c.host.innerHTML = '<p class="loading">Searching TMDB…</p>';
    c.timer = setTimeout(async () => {
      try {
        const d = await api(
          'profile-image-search?' + new URLSearchParams({ kind: c.kind, q: query }),
        );
        if (!currentProfileImagePicker(c) || request !== c.request) return;
        c.results = d.results || [];
        drawProfileTMDBResults(c);
      } catch (error) {
        if (currentProfileImagePicker(c) && request === c.request)
          c.host.innerHTML = '<p class="tmdb-search-note">' + esc(error.message) + '</p>';
      }
    }, 280);
  };
  field.focus();
}
function drawProfileTMDBResults(c) {
  if (!currentProfileImagePicker(c)) return;
  dialog.querySelector('#profileTmdbSearchArea').hidden = false;
  dialog.querySelector('#saveTmdbProfileImage').hidden = true;
  c.host.innerHTML =
    '<div class="profile-tmdb-results" data-image-kind="' +
    c.kind +
    '">' +
    c.results
      .map(
        (row, i) =>
          `<button type="button" class="profile-tmdb-result" onclick="chooseProfileTMDBResult(${i})">${artImage(row.path, 'w300') ? `<img src="${artImage(row.path, 'w300')}" alt="" loading="lazy">` : '<span class="tmdb-image-empty"></span>'}<strong>${esc(row.title)}</strong><small>${row.source === 'person' ? 'Portrait' : c.kind === 'avatar' ? 'Movie artwork' : 'Movie backdrop'}${row.year ? ' · ' + esc(row.year) : ''}</small></button>`,
      )
      .join('') +
    '</div>' +
    (!c.results.length
      ? '<p class="tmdb-search-note">No images found. Try another movie or person.</p>'
      : '');
}
async function chooseProfileTMDBResult(index) {
  const c = profileImagePicker,
    row = c?.results[index];
  if (!currentProfileImagePicker(c) || c.saving || !row) return;
  clearTimeout(c.timer);
  const request = ++c.request;
  c.item = row;
  c.images = [];
  c.selected = null;
  c.loadedPaths = new Set();
  c.failedPaths = new Set();
  dialog.querySelector('#profileTmdbSearchArea').hidden = true;
  dialog.querySelector('#saveTmdbProfileImage').hidden = true;
  dialog.querySelector('#profileTmdbError').textContent = '';
  c.host.innerHTML = '<p class="loading">Opening image choices…</p>';
  try {
    const d = await api(
      'profile-image-options?' +
        new URLSearchParams({ kind: c.kind, source: row.source, id: String(row.id) }),
    );
    if (!currentProfileImagePicker(c) || request !== c.request) return;
    c.images = d.images || [];
    const a = profileDraft.appearance,
      current =
        c.kind === 'avatar' &&
        a.avatarType === 'tmdb' &&
        a.avatarSource === row.source &&
        a.avatarTmdbId === row.id
          ? a.avatarPath
          : c.kind === 'backdrop' && a.backdropType === 'film' && a.backdropMovieId === row.id
            ? a.backdropPath
            : null;
    c.selected = c.images.some((i) => i.path === current) ? current : c.images[0]?.path || null;
    if (current && c.images.some((image) => image.path === current))
      c.images = [
        c.images.find((image) => image.path === current),
        ...c.images.filter((image) => image.path !== current),
      ];
    c.limit = c.kind === 'avatar' ? 12 : 6;
    drawProfileTMDBImages(c);
  } catch (error) {
    if (currentProfileImagePicker(c) && request === c.request) {
      c.host.innerHTML =
        '<button type="button" class="tmdb-back" onclick="backToProfileTMDBResults()">← Back to results</button><p class="tmdb-search-note">' +
        esc(error.message) +
        '</p>';
    }
  }
}
function backToProfileTMDBResults() {
  const c = profileImagePicker;
  if (!currentProfileImagePicker(c) || c.saving) return;
  c.request++;
  c.item = null;
  c.images = [];
  c.selected = null;
  dialog.querySelector('#profileTmdbError').textContent = '';
  drawProfileTMDBResults(c);
}
function profileTMDBImageTile(c, image, index) {
  return `<button type="button" class="profile-tmdb-option" aria-label="Choose image ${index + 1}" aria-pressed="${c.selected === image.path}" data-profile-tmdb-path="${esc(image.path)}" onclick="selectProfileTMDBImage(${index})"><span><img src="${artImage(image.path, c.kind === 'avatar' ? 'w185' : 'w300')}" alt="${esc(c.item.title)} image ${index + 1}" loading="lazy" onload="profileTMDBImageLoaded(this)" onerror="profileTMDBImageFailed(this)"><i aria-hidden="true">✓</i><b class="tmdb-unavailable-label">Unavailable</b></span><small>${String(index + 1).padStart(2, '0')}</small></button>`;
}
function updateProfileTMDBSaveState(c) {
  if (!currentProfileImagePicker(c)) return;
  const button = dialog.querySelector('#saveTmdbProfileImage'),
    ready = !!c.selected && c.loadedPaths.has(c.selected) && !c.failedPaths.has(c.selected);
  button.disabled = c.saving || !ready;
  button.textContent = c.saving
    ? 'Saving…'
    : c.selected && !ready
      ? 'Loading image…'
      : 'Use this image ↗';
}
function profileTMDBImageLoaded(image) {
  const c = profileImagePicker,
    button = image.closest('[data-profile-tmdb-path]');
  if (!currentProfileImagePicker(c) || !button || !c.host.contains(button)) return;
  c.loadedPaths.add(button.dataset.profileTmdbPath);
  updateProfileTMDBSaveState(c);
}
function profileTMDBImageFailed(image) {
  const c = profileImagePicker,
    button = image.closest('[data-profile-tmdb-path]');
  if (!currentProfileImagePicker(c) || !button || !c.host.contains(button)) return;
  const path = button.dataset.profileTmdbPath;
  c.failedPaths.add(path);
  button.disabled = true;
  button.classList.add('is-unavailable');
  image.hidden = true;
  if (c.selected === path) {
    c.selected = null;
    button.setAttribute('aria-pressed', 'false');
    dialog.querySelector('#profileTmdbError').textContent =
      'That image could not load. Choose another image.';
  }
  updateProfileTMDBSaveState(c);
}
function drawProfileTMDBImages(c) {
  if (!currentProfileImagePicker(c)) return;
  c.host.innerHTML = `<div class="tmdb-image-collection-heading"><button type="button" class="tmdb-back" onclick="backToProfileTMDBResults()">← Results</button><span>${esc(c.item.title)}</span></div><div class="profile-tmdb-options" data-image-kind="${c.kind}" role="group" aria-label="${c.kind === 'avatar' ? 'Profile picture' : 'Backdrop'} image choices">${c.images
    .slice(0, c.limit)
    .map((image, i) => profileTMDBImageTile(c, image, i))
    .join(
      '',
    )}</div>${!c.images.length ? '<p class="tmdb-search-note">TMDB has no images for this selection. Try another result.</p>' : ''}${c.images.length > c.limit ? '<button type="button" class="tmdb-more" onclick="moreProfileTMDBImages()">More images ↓</button>' : ''}`;
  dialog.querySelector('#saveTmdbProfileImage').hidden = !c.images.length;
  c.host.scrollTop = 0;
  dialog.scrollTop = 0;
  updateProfileTMDBSaveState(c);
}
function selectProfileTMDBImage(index) {
  const c = profileImagePicker;
  if (
    !currentProfileImagePicker(c) ||
    c.saving ||
    !c.images[index] ||
    c.failedPaths.has(c.images[index].path)
  )
    return;
  c.selected = c.images[index].path;
  dialog.querySelector('#profileTmdbError').textContent = '';
  for (const b of c.host.querySelectorAll('[data-profile-tmdb-path]'))
    b.setAttribute('aria-pressed', String(b.dataset.profileTmdbPath === c.selected));
  updateProfileTMDBSaveState(c);
}
function moreProfileTMDBImages() {
  const c = profileImagePicker;
  if (!currentProfileImagePicker(c) || c.saving) return;
  const before = c.limit;
  c.limit += c.kind === 'avatar' ? 12 : 6;
  c.host.querySelector('.profile-tmdb-options').insertAdjacentHTML(
    'beforeend',
    c.images
      .slice(before, c.limit)
      .map((image, i) => profileTMDBImageTile(c, image, before + i))
      .join(''),
  );
  const more = c.host.querySelector('.tmdb-more');
  if (more) more.hidden = c.images.length <= c.limit;
}
async function saveProfileTMDBImage() {
  const c = profileImagePicker;
  if (
    !currentProfileImagePicker(c) ||
    c.saving ||
    !c.selected ||
    !c.item ||
    !c.loadedPaths.has(c.selected) ||
    c.failedPaths.has(c.selected)
  )
    return;
  const controls = [...dialog.querySelectorAll('button,input')].map((el) => ({
    el,
    disabled: el.disabled,
  }));
  c.saving = true;
  controls.forEach(({ el }) => (el.disabled = true));
  dialog.querySelector('#saveTmdbProfileImage').textContent = 'Saving…';
  c.host.setAttribute('aria-busy', 'true');
  try {
    await api(
      'profile-tmdb-image',
      { kind: c.kind, source: c.item.source, id: c.item.id, path: c.selected },
      c.owner,
    );
    if (account?.id !== c.owner) return;
    await refreshOwnProfile(c.owner);
    if (currentProfileImagePicker(c) && profileDraft && profileDraftOwner === c.owner) {
      const saved = appearanceOf(account),
        keys =
          c.kind === 'avatar'
            ? ['avatarType', 'avatarSource', 'avatarTmdbId', 'avatarPath']
            : ['backdropType', 'backdropMovieId', 'backdropPath'];
      for (const key of keys) profileDraft.appearance[key] = saved[key];
    }
    if (currentProfileImagePicker(c)) {
      openProfileCustomizer(true);
      render();
      toast(c.kind === 'avatar' ? 'Profile picture saved' : 'Backdrop saved');
    }
  } catch (error) {
    if (currentProfileImagePicker(c)) {
      dialog.querySelector('#profileTmdbError').textContent = error.message;
      c.saving = false;
      c.host.removeAttribute('aria-busy');
      dialog.querySelector('#saveTmdbProfileImage').textContent = 'Use this image ↗';
      controls.forEach(({ el, disabled }) => (el.disabled = disabled));
      updateProfileTMDBSaveState(c);
    }
  }
}
