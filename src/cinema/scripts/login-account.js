let pendingRecoveryCode = '',
  pinDevice = null,
  pinMode = false;
let activeLoginAction = null;
function beginLoginAction(root) {
  if (activeLoginAction || !root?.isConnected) return null;
  const controls = [...host.querySelectorAll('button,input,select,textarea')].map((node) => ({
    node,
    disabled: node.disabled,
  }));
  controls.forEach(({ node }) => {
    node.disabled = true;
  });
  const action = { root, controls };
  activeLoginAction = action;
  return action;
}
function currentLoginAction(action) {
  return activeLoginAction === action && action.root.isConnected && host.contains(action.root);
}
function finishLoginAction(action) {
  if (activeLoginAction !== action) return;
  activeLoginAction = null;
  action.controls.forEach(({ node, disabled }) => {
    if (node.isConnected) node.disabled = disabled;
  });
}
async function loginJSON(path, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);
  try {
    const response = await fetch('/api/' + path, { ...options, signal: controller.signal });
    const data = await response.json().catch((error) => {
      if (error.name === 'AbortError') throw error;
      throw Error('Account access is temporarily unavailable. Please try again.');
    });
    if (!response.ok) throw Error(data.error || 'Please try again.');
    return data;
  } catch (error) {
    if (error.name === 'AbortError')
      throw Error(
        'The request took too long. Please try again. If you just created an account, try logging in.',
      );
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
async function loginAPI(action, body) {
  const data = await loginJSON('auth/' + action, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (
    [
      'signup',
      'login',
      'pin-login',
      'logout',
      'lock',
      'recover',
      'change-password',
      'logout-all',
      'reset-password',
    ].includes(action)
  )
    window.jebaSessionChanged?.();
  return data;
}
function passwordField(label = 'Password', fresh = false) {
  return (
    '<label for="authPassword">' +
    label +
    '</label><div class="password-wrap"><input id="authPassword" type="password" autocomplete="' +
    (fresh ? 'new-password' : 'current-password') +
    '" required ' +
    (fresh ? 'minlength="15" ' : '') +
    'maxlength="128"><button type="button" class="password-toggle" onclick="toggleAuthPassword(this)" aria-label="Show password" aria-pressed="false">Show</button></div>' +
    (fresh
      ? '<p class="password-hint" id="passwordHint">Use 15 or more characters. A memorable phrase works well.</p><div class="password-meter" aria-hidden="true"><i></i></div>'
      : '')
  );
}
function toggleAuthPassword(button) {
  const field = document.querySelector('#authPassword'),
    reveal = field.type === 'password';
  field.type = reveal ? 'text' : 'password';
  button.textContent = reveal ? 'Hide' : 'Show';
  button.setAttribute('aria-label', reveal ? 'Hide password' : 'Show password');
  button.setAttribute('aria-pressed', String(reveal));
}
function renderWelcome() {
  setStage(false);
  error.textContent = '';
  window.renderCharacterBrand?.(user?.onboarded ? user.character : '');
  const create = intent === 'create',
    recover = intent === 'recover',
    pin = pinMode && !create && !recover && pinDevice?.available;
  const fields = pin
    ? '<div class="pin-device-icon" aria-hidden="true">⌘</div><p class="pin-greeting">Welcome back, @' +
      escapeText(pinDevice.username) +
      '.</p><label for="authPin">Your 6-digit device PIN</label><input class="pin-entry" id="authPin" type="password" inputmode="numeric" pattern="[0-9]{6}" minlength="6" maxlength="6" autocomplete="off" required placeholder="••••••"><p class="password-hint">Only this trusted browser can use this PIN.</p>'
    : recover
      ? '<label for="authIdentifier">Email or username</label><input id="authIdentifier" autocomplete="username" autocapitalize="none" required maxlength="254"><label for="recoveryCode">Recovery code</label><input id="recoveryCode" autocapitalize="off" autocorrect="off" spellcheck="false" autocomplete="off" required maxlength="80" placeholder="The code saved when you joined">' +
        passwordField('New password', true)
      : create
        ? '<label for="authEmail">Email address</label><input id="authEmail" type="email" autocomplete="email" required maxlength="254" placeholder="you@gmail.com"><label for="authUsername">Username</label><input id="authUsername" autocomplete="username" autocapitalize="none" spellcheck="false" required minlength="3" maxlength="24" pattern="[A-Za-z0-9_]{3,24}" placeholder="Choose a username">' +
          passwordField('Password', true)
        : '<label for="authIdentifier">Email or username</label><input id="authIdentifier" autocomplete="username" autocapitalize="none" required maxlength="254" placeholder="Your email or username">' +
          passwordField();
  host.innerHTML = `<div class="welcome-layout"><section class="welcome-story"><div class="eyebrow">JEBAVERSE / A place for film people</div><h1>Keep a little<br>of <em>every film.</em></h1><p>Keep track of what you watch. When a film sticks with you, there’s a place to talk about it.</p><div class="login-character-orbit" aria-hidden="true">${['batman', 'spider-man', 'iron-man', 'harry-potter'].map((c, i) => '<img src="/cinema/avatars/' + c + '.svg" alt="" style="--i:' + i + '">').join('')}<span>Choose a character<br><b>when you join.</b></span></div><div class="welcome-features"><span>Keep a diary of what you watch.</span><span>Swap reviews with other film lovers.</span><span>Follow a character story and collect artwork.</span></div></section><section class="auth-panel"><div class="auth-tabs" role="group" aria-label="Account access"><button aria-pressed="${create}" onclick="setIntent('create')">Create account</button><button aria-pressed="${!create}" onclick="setIntent('login')">Log in</button></div><div class="eyebrow auth-eyebrow">${pin ? 'This browser' : recover ? 'Account recovery' : create ? 'Come on in' : 'Good to see you again'}</div><h2>${pin ? 'Welcome back.' : recover ? 'Reset your password.' : create ? 'Join JEBAVERSE.' : 'Welcome back.'}</h2>${user && !recover ? '<div class="current-session"><span>Currently signed in as ' + escapeText(user.name) + '.</span><button type="button" onclick="continueAccount()">Continue </button><button type="button" onclick="switchLoginAccount()">Sign out</button></div>' : ''}<form id="nativeAuthForm">${fields}<button class="continue auth-continue" type="submit">${pin ? 'Unlock with PIN' : recover ? 'Save new password' : create ? 'Create account' : 'Log in'} <span></span></button><p id="nativeError" class="form-error" role="alert"></p></form><div class="auth-secondary">${!create && !recover && pinDevice?.available ? '<button onclick="togglePinMode()">' + (pin ? 'Use my password' : 'Use device PIN') + '</button>' : ''}<button onclick="${recover ? "setIntent('login')" : 'renderRecoveryChoice()'}">${recover ? 'Back to login' : 'Forgot password?'}</button></div>${!create && !recover && pinDevice?.locked ? '<p class="form-error">PIN locked after five attempts. Log in with your password to set it up again.</p>' : ''}<p class="auth-form-note">${pin ? 'PIN access lasts up to 30 days on this browser. Five failed attempts require your password.' : recover ? 'Use your private recovery code to choose a new password.' : create ? 'Create with Gmail or another email. Save the private recovery code shown next.' : 'New device? Use your password. PIN access is available only after you set it up here.'}</p><form class="legacy-signin" method="post" action="/api/auth/chatgpt" target="_top"><p>Joined earlier with ChatGPT? Continue to your existing diary and progress.</p><button type="submit">Continue with ChatGPT </button></form></section></div>`;
  document.querySelector('#nativeAuthForm').addEventListener('submit', submitNativeAuth);
  if (create || recover)
    document.querySelector('#authPassword').addEventListener('input', (event) => {
      const n = Array.from(event.target.value).length;
      document.querySelector('.password-meter i').style.width = Math.min(100, (n / 20) * 100) + '%';
      document.querySelector('#passwordHint').textContent =
        n < 15
          ? `${15 - n} more characters to reach the minimum.`
          : 'Length requirement met. Use a unique phrase.';
    });
  if (new URLSearchParams(location.search).get('reason') === 'unavailable')
    error.textContent = 'We could not verify your account. Please log in again.';
}
function togglePinMode() {
  pinMode = !pinMode;
  renderWelcome();
}
async function submitNativeAuth(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const action = beginLoginAction(form);
  if (!action) return;
  error.textContent = '';
  const button = event.submitter,
    oldLabel = button.innerHTML,
    panel = form.closest('.auth-panel'),
    message = form.querySelector('#nativeError'),
    password = form.querySelector('#authPassword,#authPin');
  button.textContent = 'Please wait…';
  panel.setAttribute('aria-busy', 'true');
  try {
    const create = intent === 'create',
      recover = intent === 'recover',
      pin = pinMode && !create && !recover && pinDevice?.available;
    const body = pin
      ? { pin: form.querySelector('#authPin').value }
      : { password: form.querySelector('#authPassword').value };
    if (!pin) {
      if (create) {
        body.email = form.querySelector('#authEmail').value;
        body.username = form.querySelector('#authUsername').value;
      } else body.identifier = form.querySelector('#authIdentifier').value;
      if (recover) body.recoveryCode = form.querySelector('#recoveryCode').value.trim();
    }
    const data = await loginAPI(
      pin ? 'pin-login' : recover ? 'recover' : create ? 'signup' : 'login',
      body,
    );
    if (!currentLoginAction(action)) return;
    password.value = '';
    if (recover) {
      user = null;
      showLoginRecovery(data.recoveryCode, true);
      return;
    }
    const d = await loginJSON('me', { cache: 'no-store' });
    if (!currentLoginAction(action)) return;
    if (!d.user) throw Error('Your account was saved. Please log in to continue.');
    user = d.user;
    if (data.recoveryCode) showLoginRecovery(data.recoveryCode, false);
    else continueAccount();
  } catch (e) {
    if (currentLoginAction(action)) message.textContent = e.message;
  } finally {
    button.innerHTML = oldLabel;
    panel.removeAttribute('aria-busy');
    finishLoginAction(action);
  }
}
function showLoginRecovery(code, reset) {
  pendingRecoveryCode = code;
  host.innerHTML =
    '<div class="auth-panel security-step"><div class="eyebrow">' +
    (reset ? 'PASSWORD UPDATED' : 'ACCOUNT CREATED') +
    '</div><h2>Save your recovery code.</h2><p>Save this recovery code somewhere private. It is shown once and replaces any previous code.</p><code class="recovery-code" id="privateRecoveryCode"></code><div class="recovery-actions"><button onclick="copyLoginRecovery()">Copy recovery code</button></div><label class="saved-code-check"><input type="checkbox" onchange="document.querySelector(\'#finishRecovery\').disabled=!this.checked"> I have saved my recovery code.</label><button id="finishRecovery" class="continue" disabled onclick="finishLoginRecovery(' +
    reset +
    ')">' +
    (reset ? 'Back to login' : 'Continue · Set up quick access') +
    ' </button><p class="auth-form-note">Keep this code private. It can recover your account even without email access.</p></div>';
  document.querySelector('#privateRecoveryCode').textContent = code;
}
async function copyLoginRecovery() {
  try {
    await navigator.clipboard.writeText(pendingRecoveryCode);
    error.textContent = 'Recovery code copied. Keep it private.';
  } catch {
    error.textContent = 'Select and copy the recovery code above.';
  }
}
function finishLoginRecovery(reset) {
  pendingRecoveryCode = '';
  if (reset) {
    leaveEmailFlow();
  } else if (authEmailEnabled) showSignupVerification();
  else showPinSetup();
}
function showPinSetup() {
  setStage(false);
  host.innerHTML =
    '<section class="auth-panel security-step"><div class="eyebrow">OPTIONAL / THIS DEVICE ONLY</div><h2>A quicker way to log in.</h2><p>Set a 6-digit PIN for quick access on this private device. You’ll still use your password on new browsers.</p><form id="pinSetupForm"><label for="pinPassword">Confirm your account password</label><input id="pinPassword" type="password" autocomplete="current-password" required maxlength="128"><label for="newPin">Choose a 6-digit PIN</label><input id="newPin" class="pin-entry" type="password" inputmode="numeric" pattern="[0-9]{6}" minlength="6" maxlength="6" autocomplete="off" required><label for="confirmPin">Confirm PIN</label><input id="confirmPin" type="password" inputmode="numeric" pattern="[0-9]{6}" minlength="6" maxlength="6" autocomplete="off" required><p class="auth-form-note">Use a private device. PIN access expires in 30 days and locks after 5 failed attempts. Signing out forgets the device; “Lock with PIN” keeps it ready.</p><button class="continue" type="submit">Save PIN & choose character </button><p id="pinSetupError" class="form-error" role="alert"></p></form><button class="back-account" onclick="renderCharacters()">Skip for now </button></section>';
  document.querySelector('#pinSetupForm').onsubmit = async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const pin = form.querySelector('#newPin').value;
    const status = form.querySelector('#pinSetupError');
    if (pin !== form.querySelector('#confirmPin').value) {
      status.textContent = 'The two PINs must match.';
      return;
    }
    const action = beginLoginAction(form);
    if (!action) return;
    try {
      await loginAPI('pin-setup', {
        pin,
        currentPassword: form.querySelector('#pinPassword').value,
      });
      if (!currentLoginAction(action)) return;
      renderCharacters();
    } catch (err) {
      if (currentLoginAction(action)) status.textContent = err.message;
    } finally {
      finishLoginAction(action);
    }
  };
}
function continueAccount() {
  if (!user) {
    renderWelcome();
    return;
  }
  if (user.onboarded) window.JebaReturn.enter();
  else renderCharacters();
}
async function switchLoginAccount() {
  const action = beginLoginAction(document.querySelector('.current-session'));
  if (!action) return;
  try {
    await loginAPI('logout', {});
    if (!currentLoginAction(action)) return;
    user = null;
    pinDevice = null;
    pinMode = false;
    intent = 'login';
    renderWelcome();
  } catch (e) {
    if (currentLoginAction(action)) error.textContent = e.message;
  } finally {
    finishLoginAction(action);
  }
}
