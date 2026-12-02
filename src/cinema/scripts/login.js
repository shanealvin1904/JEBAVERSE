let selected = 'batman',
  user = null,
  characters = [],
  intent = new URLSearchParams(location.search).get('intent') || 'create',
  loginMotion = true;
const host = document.querySelector('#onboardingContent'),
  error = document.querySelector('#error'),
  motion = document.querySelector('#motion');
const escapeText = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char],
  );
let loginScene = new MovingBackdrop(document.querySelector('#loginScene'), [
  { url: 'neon-orbit.jpg' },
]);
function loginMotionLabel() {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  motion.textContent = reduced
    ? 'Motion reduced'
    : loginMotion
      ? 'Ⅱ Pause motion'
      : ' Resume motion';
  motion.disabled = reduced;
  motion.setAttribute('aria-pressed', String(loginMotion && !reduced));
}
motion.onclick = () => {
  loginMotion = !loginMotion;
  loginScene.setMotion(loginMotion);
  document.body.classList.toggle('brand-motion-off', !loginMotion);
  loginMotionLabel();
};
loginMotionLabel();
matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', loginMotionLabel);
fetch('/api/movie/335984')
  .then((r) => (r.ok ? r.json() : Promise.reject()))
  .then((movie) => {
    const images = filmSceneImages(movie);
    if (images.length) {
      loginScene.destroy();
      loginScene = new MovingBackdrop(document.querySelector('#loginScene'), images, {
        motion: loginMotion,
      });
    }
  })
  .catch(() => {});
function setStage(character) {
  document.body.classList.toggle('character-stage', character);
  document
    .querySelectorAll('.onboarding-steps span')
    .forEach((step, i) => step.classList.toggle('active', i === (character ? 1 : 0)));
}
function setIntent(value) {
  intent = value;
  pinMode = false;
  renderWelcome();
}
function renderCharacters() {
  if (!user) {
    renderWelcome();
    return;
  }
  setStage(true);
  error.textContent = '';
  selected = characters.some((c) => c.id === user.character) ? user.character : characters[0].id;
  let pending = '';
  try {
    pending = sessionStorage.getItem('jebaverse-pending-name') || '';
  } catch {}
  host.innerHTML =
    '<div class="character-intro"><div class="eyebrow">Choose your character</div><h1>Who are you<br><em>watching as?</em></h1><p class="intro">Pick a favorite. You’ll get their story, challenges and artwork, plus a few film recommendations.</p></div><div class="characters" role="group" aria-label="Choose your character">' +
    characters
      .map(
        (c) =>
          '<button class="character" data-id="' +
          c.id +
          '" aria-pressed="false" style="--tone:' +
          c.color +
          '" onclick="choose(\'' +
          c.id +
          '\')"><div class="portrait"><img src="/cinema/avatars/' +
          c.id +
          '.svg" alt="' +
          escapeText(c.name) +
          ' character icon"></div><strong>' +
          escapeText(c.name) +
          '</strong><small>' +
          escapeText(c.title) +
          '</small></button>',
      )
      .join('') +
    '</div><div id="characterTraits"></div>' +
    (!user.onboarded
      ? '<div class="onboarding-name"><label for="characterName">Your screen name</label><input id="characterName" maxlength="40" autocomplete="nickname" placeholder="Choose your screen name" value="' +
        escapeText(pending || (user.name === 'Film explorer' ? '' : user.name)) +
        '"></div>'
      : '') +
    '<button id="continue" class="continue" onclick="confirmCharacter()">Continue </button><p class="hint">Each character has a daily story, exclusive artwork and a collection of rewards. Switch later without losing progress.</p><p class="onboarding-privacy">The owner can see your email (if added), username, character, XP, collectibles and visit dates. Your diary stays personal. Reviews you publish are visible to the community.</p><button class="back-account" onclick="renderWelcome()">Back to account</button>';
  choose(selected);
}
function choose(id) {
  const c = characters.find((c) => c.id === id);
  if (!c) return;
  selected = id;
  document.documentElement.style.setProperty('--accent', c.color);
  window.renderCharacterBrand?.(id);
  document
    .querySelectorAll('.character')
    .forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.id === id)));
  document.querySelector('#characterTraits').innerHTML =
    '<div class="character-world-label">DAILY STORY / ' +
    escapeText(c.world || 'Your character’s world') +
    '</div><div class="character-trait-heading"><span class="eyebrow">' +
    escapeText(c.title.toUpperCase()) +
    '</span><h2>' +
    escapeText(c.name) +
    '</h2><p>' +
    escapeText(c.description) +
    '</p></div><div class="trait-grid"><div class="trait-positive"><span>＋ YOUR STRENGTH</span><p>' +
    escapeText(c.perk) +
    '</p></div><div class="trait-tradeoff"><span>↔ YOUR TRADEOFF</span><p>' +
    escapeText(c.tradeoff) +
    '</p></div><div class="trait-quest"><span>✧ CHARACTER CHALLENGE</span><strong>' +
    escapeText(c.mission.title) +
    '</strong><p>' +
    escapeText(c.mission.description) +
    '</p><b>+' +
    c.mission.xp +
    ' XP · ' +
    escapeText(c.mission.badge) +
    ' badge</b></div></div>';
  document.querySelector('#continue').innerHTML =
    'Continue as ' + escapeText(c.name) + ' <span></span>';
}
async function confirmCharacter() {
  const button = document.querySelector('#continue');
  button.disabled = true;
  error.textContent = '';
  const name = document.querySelector('#characterName')?.value.trim() || user.name;
  if (!name) {
    error.textContent = 'Choose a screen name before entering.';
    button.disabled = false;
    return;
  }
  try {
    const response = await fetch('/api/character', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ character: selected, name }),
    });
    const data = await response.json();
    if (!response.ok) throw Error(data.error || 'Could not save your character.');
    try {
      sessionStorage.removeItem('jebaverse-pending-name');
      localStorage.setItem('jebaverse-character', selected);
    } catch {}
    window.JebaReturn.enter();
  } catch (e) {
    error.textContent = e.message;
    button.disabled = false;
  }
}
async function startOnboarding() {
  if (emailFlow === 'verify' || emailFlow === 'reset') {
    renderEmailLink();
    return;
  }
  try {
    const [accountResponse, catalogResponse, deviceResponse, emailResponse] = await Promise.all([
      fetch('/api/me', { cache: 'no-store' }),
      fetch('/api/characters'),
      fetch('/api/auth/device', { cache: 'no-store' }),
      fetch('/api/auth/email-options', { cache: 'no-store' }).catch(() => null),
    ]);
    if (!accountResponse.ok || !catalogResponse.ok)
      throw Error('Account access is temporarily unavailable. Please try again.');
    const accountData = await accountResponse.json(),
      catalog = await catalogResponse.json();
    authEmailEnabled = !!(emailResponse?.ok && (await emailResponse.json()).enabled);
    user = accountData.user;
    characters = catalog.characters;
    if (deviceResponse.ok) {
      pinDevice = await deviceResponse.json();
      pinMode = !!pinDevice.available && intent === 'login';
    }
    if (!Array.isArray(characters) || characters.length !== 6)
      throw Error('Character selection is unavailable. Please try again.');
    if (new URLSearchParams(location.search).get('step') === 'character' && user)
      renderCharacters();
    else renderWelcome();
  } catch (e) {
    host.innerHTML =
      '<h1>Your story<br><em>is still here.</em></h1><p>We could not reach the account service.</p><button class="continue" onclick="startOnboarding()">Try again </button>';
    error.textContent = e.message;
  }
}
startOnboarding();
