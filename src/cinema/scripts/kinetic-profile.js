/* Profile art direction remains account-owned; this editor previews the same settings rendered publicly. */
const lookDefinition = window.JebaProfileLook;
const baseAppearance = appearanceOf;
appearanceOf = function (profile) {
  const a = baseAppearance(profile);
  return { ...lookDefinition.defaults, ...a, ...normalizedLook(a) };
};
function normalizedLook(a) {
  const out = { ...lookDefinition.defaults };
  for (const [key, values] of Object.entries(lookDefinition.enums))
    if (values.includes(a?.[key])) out[key] = a[key];
  for (const [key, [min, max]] of Object.entries(lookDefinition.ranges))
    if (Number.isInteger(a?.[key]) && a[key] >= min && a[key] <= max) out[key] = a[key];
  return out;
}
function applyProfileLook(root, a) {
  const look = normalizedLook(a);
  for (const [key, value] of Object.entries(look)) {
    if (key === 'coverFocusX' || key === 'coverFocusY')
      root.style.setProperty(key === 'coverFocusX' ? '--cover-x' : '--cover-y', value + '%');
    else if (key === 'coverDim') root.style.setProperty('--cover-dim', value / 100);
    else root.dataset[key] = value;
  }
  root.style.setProperty('--profile-accent', profileAccents[a.accent] || profileAccents.mint);
}
const originalProfileHero = profileHero;
profileHero = function (profile, counts = {}, own = false) {
  const template = document.createElement('template');
  template.innerHTML = originalProfileHero(profile, counts, own);
  const root = template.content.firstElementChild;
  applyProfileLook(root, appearanceOf(profile));
  const avatar = root.querySelector('.personal-profile-avatar'),
    frame = document.createElement('span');
  frame.className = 'profile-avatar-frame';
  avatar.replaceWith(frame);
  frame.append(avatar);
  return root.outerHTML;
};
const lookPresets = {
  editorial: {
    label: 'Editorial',
    note: 'Quiet type. Clean lines.',
    accent: 'mint',
    coverStyle: 'aurora',
    typography: 'grotesk',
    nameStyle: 'solid',
    titleScale: 'classic',
    avatarShape: 'circle',
    avatarFrame: 'clean',
    coverTexture: 'none',
    coverMotion: 'drift',
  },
  noir: {
    label: 'Noir',
    note: 'Darkroom. Silver screen.',
    accent: 'ice',
    coverStyle: 'noir',
    typography: 'serif',
    nameStyle: 'solid',
    titleScale: 'display',
    avatarShape: 'soft-square',
    avatarFrame: 'clean',
    coverTexture: 'grain',
    coverMotion: 'breathe',
  },
  neon: {
    label: 'Neon',
    note: 'After hours. In orbit.',
    accent: 'violet',
    coverStyle: 'grid',
    typography: 'grotesk',
    nameStyle: 'outline',
    titleScale: 'display',
    avatarShape: 'squircle',
    avatarFrame: 'orbit',
    coverTexture: 'grid',
    coverMotion: 'drift',
  },
  archive: {
    label: 'Archive',
    note: 'A collector’s signature.',
    accent: 'gold',
    coverStyle: 'noir',
    typography: 'mono',
    nameStyle: 'split',
    titleScale: 'compact',
    avatarShape: 'soft-square',
    avatarFrame: 'halo',
    coverTexture: 'grain',
    coverMotion: 'still',
  },
};
let profileEditorTab = 'look',
  profilePreviewAnimation = null,
  profilePreviewGeneration = 0;
const lookLabels = {
  coverStyle: 'Cover treatment',
  typography: 'Typeface',
  nameStyle: 'Name treatment',
  titleScale: 'Name scale',
  avatarShape: 'Picture shape',
  avatarFrame: 'Picture frame',
  avatarSize: 'Picture size',
  coverHeight: 'Cover height',
  coverMotion: 'Cover movement',
  coverTexture: 'Cover texture',
  reviewDensity: 'Review spacing',
  favoriteLayout: 'Favorite film arrangement',
};
const friendlyLook = (value) => value.replaceAll('-', ' ').replace(/^./, (c) => c.toUpperCase());
const quickLookGroups = [
  {
    key: 'coverStyle',
    label: 'Cover treatment',
    note: 'Choose the surface behind your profile story.',
    values: ['aurora', 'grid', 'noir'],
  },
  {
    key: 'coverMotion',
    label: 'Cover movement',
    note: 'Set the pace of your profile cover.',
    values: ['still', 'drift', 'breathe'],
  },
  {
    key: 'avatarFrame',
    label: 'Avatar frame',
    note: 'Choose how your film identity is framed.',
    values: ['clean', 'halo', 'orbit'],
  },
  {
    key: 'reviewDensity',
    label: 'Review rhythm',
    note: 'Give your diary more air or more pace.',
    values: ['comfortable', 'compact'],
  },
  {
    key: 'favoriteLayout',
    label: 'Favorite shelf',
    note: 'Line up your essential films your way.',
    values: ['row', 'stack'],
  },
  {
    key: 'nameStyle',
    label: 'Name finish',
    note: 'Give your screen name a quieter or louder entrance.',
    values: ['solid', 'outline', 'split'],
  },
];
function quickLookGroup(group, a) {
  return `<section class="profile-quick-group"><div><b>${group.label}</b><small>${group.note}</small></div><div class="profile-quick-options" role="group" aria-label="${group.label}">${group.values.map((value) => `<button type="button" data-quick-look-key="${group.key}" data-quick-look-value="${value}" aria-pressed="${a[group.key] === value}" onclick="chooseQuickProfileLook('${group.key}','${value}')">${friendlyLook(value)}</button>`).join('')}</div></section>`;
}
function lookSelect(key, a) {
  return `<label>${lookLabels[key]}<select data-look-key="${key}">${lookDefinition.enums[key].map((v) => `<option value="${v}" ${a[key] === v ? 'selected' : ''}>${friendlyLook(v)}</option>`).join('')}</select></label>`;
}
function lookRange(key, label, a) {
  const [min, max] = lookDefinition.ranges[key];
  return `<label class="look-range" for="look-${key}">${label}<output for="look-${key}">${a[key]}%</output><input id="look-${key}" type="range" data-look-key="${key}" min="${min}" max="${max}" step="1" value="${a[key]}"></label>`;
}
const originalReadProfileDraft = readProfileDraft;
readProfileDraft = function () {
  const draft = originalReadProfileDraft(),
    form = document.querySelector('#profileStudioForm');
  if (draft && form)
    for (const field of form.querySelectorAll('[data-look-key]'))
      draft.appearance[field.dataset.lookKey] =
        field.type === 'range' ? Number(field.value) : field.value;
  return draft;
};
const previousProfileShow = show;
show = function (html) {
  profilePreviewGeneration++;
  profilePreviewAnimation?.cancel();
  dialog.classList.remove(
    'kinetic-profile-editor',
    'simple-profile-editor',
    'review-composer-dialog',
  );
  previousProfileShow(html);
};
dialog.addEventListener('close', () => {
  profilePreviewGeneration++;
  profilePreviewAnimation?.cancel();
});
const originalProfileCustomizer = openProfileCustomizer;
openProfileCustomizer = function (keepDraft = false) {
  if (!account) return;
  originalProfileCustomizer(keepDraft);
  const form = dialog.querySelector('#profileStudioForm');
  if (!form) return;
  profileDraft.appearance = { ...lookDefinition.defaults, ...profileDraft.appearance };
  const a = profileDraft.appearance;
  dialog.classList.add('kinetic-profile-editor', 'simple-profile-editor');
  const heading = dialog.querySelector('.profile-studio-heading');
  heading.innerHTML =
    '<h2>Edit your profile<span class="type-stop">.</span></h2><p>A photo, a look, a little about you.</p>';
  const oldFields = form.querySelector('.profile-editor-fields'),
    media = form.querySelector('.profile-editor-media'),
    favorites = form.querySelector('.profile-favorites-editor'),
    sharing = form.querySelector('.profile-sharing-note'),
    error = form.querySelector('#profileStudioError'),
    save = form.querySelector('button[type="submit"]');
  const preview = document.createElement('section');
  preview.className = 'profile-designer-preview profile-simple-preview';
  preview.innerHTML =
    '<div id="profileLivePreview" inert aria-hidden="true">' +
    profileHero({ ...account, ...profileDraft }, {}, true) +
    '<div id="profilePreviewFavorites" hidden></div></div><p id="profileMediaIssue" class="profile-media-issue" role="status" hidden></p><div class="profile-image-source-grid"><section><h3>Profile picture</h3><div role="group" aria-label="Profile picture source"><button type="button" aria-label="Profile picture from device" onclick="pickProfileImage(\'avatar\')">From device</button><button type="button" aria-label="Profile picture from TMDB" onclick="openProfileTMDB(\'avatar\')">From TMDB</button></div></section><section><h3>Backdrop</h3><div role="group" aria-label="Backdrop source"><button type="button" aria-label="Backdrop from device" onclick="pickProfileImage(\'backdrop\')">From device</button><button type="button" aria-label="Backdrop from TMDB" onclick="openProfileTMDB(\'backdrop\')">From TMDB</button></div></section></div>';
  const basics = document.createElement('div');
  basics.className = 'profile-editor-fields simple-profile-basics';
  for (const id of ['profileDisplayName', 'profileTagline'])
    basics.append(oldFields.querySelector('#' + id).closest('label'));
  const looks = document.createElement('section');
  looks.className = 'simple-profile-looks';
  looks.innerHTML =
    '<h3>Choose a look</h3><div class="profile-look-presets">' +
    Object.entries(lookPresets)
      .map(
        ([id, p]) =>
          `<button type="button" class="look-preset preset-${id}" aria-pressed="${a.accent === p.accent && a.coverStyle === p.coverStyle && a.typography === p.typography}" onclick="chooseProfileLook('${id}')"><i aria-hidden="true">Aa</i><b>${p.label}</b><small>${p.note}</small></button>`,
      )
      .join('') +
    '</div><div class="simple-profile-colors" role="group" aria-label="Profile accent color">' +
    Object.entries(profileAccents)
      .map(
        ([id, color]) =>
          `<button type="button" style="--swatch:${color}" aria-label="${friendlyLook(id)} accent" aria-pressed="${a.accent === id}" data-profile-color="${id}" onclick="chooseSimpleProfileAccent('${id}')"><span aria-hidden="true">✓</span></button>`,
      )
      .join('') +
    '</div>';
  const identity = document.createElement('section');
  identity.className = 'profile-identity-strip';
  identity.innerHTML =
    '<div class="profile-identity-heading"><div><h3>Story identity</h3><p>Pick the character mark that signs your profile. Your story progress stays unchanged.</p></div><span aria-hidden="true">✦</span></div><div class="profile-character-options" role="group" aria-label="Profile character mark"><button type="button" data-character-mark="follow" aria-pressed="' +
    String(a.avatarCharacter === 'follow') +
    '" onclick="chooseSimpleProfileCharacter(\'follow\')"><span class="character-mark-follow">J</span><b>Story character</b></button>' +
    profileCharacters
      .map(
        (id) =>
          `<button type="button" data-character-mark="${id}" aria-pressed="${a.avatarCharacter === id}" onclick="chooseSimpleProfileCharacter('${id}')"><img src="/cinema/avatars/${id}.svg" alt=""><b>${friendlyLook(id)}</b></button>`,
      )
      .join('') +
    '</div>';
  const quickControls = document.createElement('section');
  quickControls.className = 'profile-quick-controls';
  quickControls.innerHTML =
    '<div class="profile-quick-heading"><div><h3>Make it yours</h3><p>Small details that change the way your profile feels.</p></div><span>LIVE</span></div>' +
    quickLookGroups.map((group) => quickLookGroup(group, a)).join('');
  const about = document.createElement('details');
  about.className = 'simple-profile-extra';
  about.innerHTML =
    '<summary>Bio & favorite films <span aria-hidden="true">＋</span></summary><div class="profile-editor-fields"></div>';
  about
    .querySelector('.profile-editor-fields')
    .append(oldFields.querySelector('#profileBio').closest('label'));
  about.append(favorites);
  const more = document.createElement('details');
  more.className = 'simple-profile-extra';
  more.innerHTML =
    '<summary>More options <span aria-hidden="true">＋</span></summary><p>Fine-tune your photos, type and review layout.</p><div class="profile-editor-fields"></div>';
  const advanced = more.querySelector('.profile-editor-fields');
  while (oldFields.firstChild) advanced.append(oldFields.firstChild);
  advanced.insertAdjacentHTML(
    'beforeend',
    Object.keys(lookDefinition.enums)
      .map((k) => lookSelect(k, a))
      .join('') +
      lookRange('coverFocusX', 'Horizontal cover focus', a) +
      lookRange('coverFocusY', 'Vertical cover focus', a) +
      lookRange('coverDim', 'Cover shade', a),
  );
  more.insertAdjacentHTML(
    'beforeend',
    '<button type="button" class="reset-profile-look" onclick="resetProfileLook()">Reset visual settings ↺</button>',
  );
  oldFields.remove();
  media.remove();
  const content = document.createElement('div');
  content.className = 'simple-profile-content';
  content.append(preview, basics, identity, looks, quickControls, about, more);
  form.prepend(content);
  const footer = document.createElement('div');
  footer.className = 'profile-designer-footer';
  sharing.textContent = 'Your profile is visible to JEBAVERSE members.';
  save.textContent = 'Save profile ↗';
  footer.append(sharing, error, save);
  form.append(footer);
  form.noValidate = true;
  const submitProfile = form.onsubmit;
  form.onsubmit = (e) => {
    const draft = readProfileDraft();
    if (!draft.name?.trim()) {
      e.preventDefault();
      form.querySelector('#profileStudioError').textContent = 'Add your screen name before saving.';
      form.querySelector('#profileDisplayName').focus();
      return;
    }
    return submitProfile(e);
  };
  form.oninput = () => {
    readProfileDraft();
    updateProfilePreview();
  };
  form.onchange = () => {
    readProfileDraft();
    updateProfilePreview(true);
  };
  updateProfilePreview();
};
function chooseSimpleProfileAccent(id) {
  if (!profileAccents[id]) return;
  readProfileDraft();
  profileDraft.appearance.accent = id;
  dialog.querySelector('#profileAccent').value = id;
  syncProfilePresetState();
  updateProfilePreview(true);
}
function chooseSimpleProfileCharacter(id) {
  if (id !== 'follow' && !profileCharacters.includes(id)) return;
  readProfileDraft();
  profileDraft.appearance.avatarType = 'character';
  profileDraft.appearance.avatarCharacter = id;
  dialog.querySelector('#profileAvatarType').value = 'character';
  dialog.querySelector('#profileAvatarCharacter').value = id;
  for (const button of dialog.querySelectorAll('[data-character-mark]'))
    button.setAttribute('aria-pressed', String(button.dataset.characterMark === id));
  updateProfilePreview(true);
}
function chooseQuickProfileLook(key, value) {
  const allowed =
    lookDefinition.enums[key] || (key === 'coverStyle' ? ['aurora', 'grid', 'noir'] : []);
  if (!allowed.includes(value)) return;
  readProfileDraft();
  profileDraft.appearance[key] = value;
  syncProfileLookFields();
  syncProfilePresetState();
  updateProfilePreview(true);
}
function syncProfilePresetState() {
  const a = profileDraft?.appearance;
  if (!a) return;
  for (const button of dialog.querySelectorAll('.look-preset')) {
    const id = [...button.classList].find((name) => name.startsWith('preset-'))?.slice(7),
      preset = id && lookPresets[id];
    button.setAttribute(
      'aria-pressed',
      String(
        !!preset &&
          a.accent === preset.accent &&
          a.coverStyle === preset.coverStyle &&
          a.typography === preset.typography,
      ),
    );
  }
}
function syncProfileLookFields() {
  const a = profileDraft.appearance,
    form = dialog.querySelector('#profileStudioForm');
  for (const field of form.querySelectorAll('[data-look-key]'))
    field.value = a[field.dataset.lookKey];
  for (const [id, key] of [
    ['profileAccent', 'accent'],
    ['profileCoverStyle', 'coverStyle'],
  ])
    form.querySelector('#' + id).value = a[key];
  for (const button of form.querySelectorAll('[data-quick-look-key]'))
    button.setAttribute(
      'aria-pressed',
      String(button.dataset.quickLookValue === a[button.dataset.quickLookKey]),
    );
  for (const button of form.querySelectorAll('[data-character-mark]'))
    button.setAttribute('aria-pressed', String(button.dataset.characterMark === a.avatarCharacter));
}
function chooseProfileLook(id) {
  if (!lookPresets[id]) return;
  readProfileDraft();
  const { label, note, ...settings } = lookPresets[id];
  profileDraft.appearance = { ...profileDraft.appearance, ...lookDefinition.defaults, ...settings };
  syncProfileLookFields();
  updateProfilePreview(true);
  for (const b of dialog.querySelectorAll('.look-preset'))
    b.setAttribute('aria-pressed', String(b.classList.contains('preset-' + id)));
  syncProfileLookFields();
}
function resetProfileLook() {
  readProfileDraft();
  profileDraft.appearance = {
    ...profileDraft.appearance,
    ...lookDefinition.defaults,
    accent: 'mint',
    coverStyle: 'aurora',
  };
  syncProfileLookFields();
  updateProfilePreview(true);
  for (const b of dialog.querySelectorAll('.look-preset')) b.setAttribute('aria-pressed', 'false');
}
function updateProfilePreview(animate = false) {
  const host = dialog.querySelector('#profileLivePreview'),
    root = host?.querySelector('.personal-profile');
  if (!root || !profileDraft) return;
  const p = { ...account, ...profileDraft },
    a = profileDraft.appearance;
  applyProfileLook(root, a);
  for (const button of dialog.querySelectorAll('[data-profile-color]'))
    button.setAttribute('aria-pressed', String(button.dataset.profileColor === a.accent));
  root.classList.remove('cover-aurora', 'cover-grid', 'cover-noir');
  root.classList.add('cover-' + a.coverStyle);
  root.querySelector('h1').textContent = p.name || 'Your name';
  const title = root.querySelector('.personal-profile-title');
  for (const [cls, value] of [
    ['profile-tagline', a.tagline],
    ['profile-public-bio', p.bio],
  ]) {
    let node = title.querySelector('.' + cls);
    if (!node) {
      node = document.createElement('p');
      node.className = cls;
      title.insertBefore(node, title.querySelector('.member-stats'));
    }
    node.textContent = value || '';
    node.hidden = !value;
  }
  const avatarURL = profileAvatarURL(p);
  for (const image of [
    root.querySelector('.personal-profile-avatar'),
    dialog.querySelector('.profile-avatar-tools img'),
  ])
    if (image && image.getAttribute('src') !== avatarURL) {
      image.hidden = false;
      image.src = avatarURL;
    }
  const cover = root.querySelector('.personal-profile-cover'),
    src = profileCoverURL(p);
  let image = cover.querySelector('img');
  if (src) {
    if (!image) {
      image = document.createElement('img');
      image.alt = '';
      cover.prepend(image);
    }
    if (image.getAttribute('src') !== src) {
      image.hidden = false;
      image.src = src;
    }
  } else image?.remove();
  host.dataset.favoriteLayout = a.favoriteLayout;
  for (const input of dialog.querySelectorAll('input[type="range"][data-look-key]'))
    input.previousElementSibling.textContent = input.value + '%';
  if (animate && sceneMotionEnabled() && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    profilePreviewAnimation?.cancel();
    profilePreviewAnimation = root.animate(
      [
        { opacity: 0.65, transform: 'translateY(5px)' },
        { opacity: 1, transform: 'translateY(0)' },
      ],
      { duration: 340, easing: 'cubic-bezier(.2,.8,.2,1)' },
    );
  }
}
async function loadProfilePreviewFavorites() {
  const host = dialog.querySelector('#profilePreviewFavorites'),
    version = profilePreviewGeneration,
    ids = [...profileDraft.appearance.favorites];
  const rows = await Promise.allSettled(ids.map(movieDetails));
  if (!host?.isConnected || version !== profilePreviewGeneration) return;
  host.innerHTML =
    rows
      .map((r, i) =>
        r.status === 'fulfilled' && artImage(r.value.poster_path)
          ? `<img src="${artImage(r.value.poster_path, 'w185')}" alt="${esc(r.value.title)}">`
          : '',
      )
      .join('') || '<span>Your four essential films live here.</span>';
}
