async function signOutAccount() {
  try {
    await api('auth/logout', {});
    location.href = '/cinema/login.html?intent=login';
  } catch (error) {
    report(error);
  }
}
function accountRecoveryDialog(code) {
  show(
    '<div class="eyebrow">ACCOUNT SECURITY</div><h2>Save your new recovery code.</h2><p>This replaces the previous code. Keep it private; it is your recovery method if you forget your password.</p><code class="recovery-code" id="accountRecoveryCode"></code><button style="margin-top:20px" onclick="dialog.close();location.reload()">I’ve saved it · Continue ↗</button>',
  );
  document.querySelector('#accountRecoveryCode').textContent = code;
}
function configurePassword() {
  const native = !!account?.username;
  show(
    '<div class="eyebrow">YOUR ACCOUNT / PASSWORD LOGIN</div><h2>' +
      (native ? 'Change your password' : 'Add username & password') +
      '</h2><p>' +
      (native
        ? 'Other active password sessions will be signed out.'
        : 'Keep this account, diary and owner access. Use the email address from your existing ChatGPT account.') +
      '</p><form id="passwordSetup" class="password-form">' +
      (native
        ? '<label for="currentPassword">Current password</label><input id="currentPassword" type="password" autocomplete="current-password" required maxlength="128">'
        : '<label for="setupEmail">Email address</label><input id="setupEmail" type="email" autocomplete="email" required value="' +
          esc(account.email) +
          '"><label for="setupUsername">Username</label><input id="setupUsername" autocomplete="username" pattern="[A-Za-z0-9_]{3,24}" minlength="3" maxlength="24" required>') +
      '<label for="setupPassword">New password</label><input id="setupPassword" type="password" autocomplete="new-password" minlength="15" maxlength="128" required><p class="auth-form-note">Use a phrase of at least 15 characters. You’ll receive a new private recovery code.</p><button class="primary" type="submit">Save account login</button><p id="setupError" role="alert"></p></form>',
  );
  document.querySelector('#passwordSetup').onsubmit = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const owner = account?.id;
    const current = () =>
      form.isConnected && dialog.open && dialog.contains(form) && account?.id === owner;
    event.submitter.disabled = true;
    try {
      const body = { password: form.querySelector('#setupPassword').value };
      if (native) body.currentPassword = form.querySelector('#currentPassword').value;
      else {
        body.email = form.querySelector('#setupEmail').value;
        body.username = form.querySelector('#setupUsername').value;
      }
      const data = await api('auth/' + (native ? 'change-password' : 'link'), body, owner);
      if (!current()) return;
      form.querySelector('#setupPassword').value = '';
      accountRecoveryDialog(data.recoveryCode);
    } catch (error) {
      if (!current()) return;
      form.querySelector('#setupError').textContent = error.message;
      event.submitter.disabled = false;
    }
  };
}
const accountPasswordPreviousRender = renderAccount;
renderAccount = function () {
  accountPasswordPreviousRender();
  if (!account) return;
  const card = document.createElement('section');
  card.className = 'account-login-card';
  card.innerHTML =
    '<div class="eyebrow">YOUR SIGN-IN</div><h3>' +
    (account.username ? '@' + esc(account.username) : 'Your existing ChatGPT account') +
    '</h3><p>' +
    esc(account.email || '') +
    (account.username && !account.emailVerified ? ' · Email not verified' : '') +
    '</p><p>' +
    (account.username
      ? 'Use your username or email and password. Password recovery uses the private code saved at sign-up.'
      : 'You can add a username and password to this same account without losing your films or progress.') +
    '</p><button onclick="configurePassword()">' +
    (account.username ? 'Change password' : 'Add username & password') +
    ' ↗</button>';
  main.append(card);
};
async function lockAccount() {
  try {
    await api('auth/lock', {});
    location.href = '/cinema/login.html?intent=login';
  } catch (error) {
    report(error);
  }
}
function configurePin() {
  show(
    '<div class="eyebrow">TRUSTED DEVICE / QUICK ACCESS</div><h2>Set your device PIN.</h2><p>Only this browser can use this PIN. Your password is still required on a new device.</p><form id="devicePinForm" class="password-form"><label for="devicePassword">Current password</label><input id="devicePassword" type="password" autocomplete="current-password" required maxlength="128"><label for="devicePin">New 6-digit PIN</label><input id="devicePin" type="password" inputmode="numeric" pattern="[0-9]{6}" minlength="6" maxlength="6" autocomplete="off" required><label for="devicePinConfirm">Confirm PIN</label><input id="devicePinConfirm" type="password" inputmode="numeric" pattern="[0-9]{6}" minlength="6" maxlength="6" autocomplete="off" required><p class="auth-form-note">PIN access lasts 30 days and locks after five wrong attempts. Use “Lock with PIN” to return later. Signing out removes this device’s PIN access.</p><button class="primary" type="submit">Save device PIN</button><p id="devicePinError" class="form-error" role="alert"></p></form>',
  );
  document.querySelector('#devicePinForm').onsubmit = async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const owner = account?.id;
    const current = () =>
      form.isConnected && dialog.open && dialog.contains(form) && account?.id === owner;
    const pin = form.querySelector('#devicePin').value;
    if (pin !== form.querySelector('#devicePinConfirm').value) {
      form.querySelector('#devicePinError').textContent = 'The PINs must match.';
      return;
    }
    e.submitter.disabled = true;
    try {
      await api(
        'auth/pin-setup',
        {
          pin,
          currentPassword: form.querySelector('#devicePassword').value,
        },
        owner,
      );
      if (!current()) return;
      dialog.close();
      toast('Your device PIN is ready');
      renderAccount();
    } catch (err) {
      if (!current()) return;
      form.querySelector('#devicePinError').textContent = err.message;
      e.submitter.disabled = false;
    }
  };
}
function signOutEverywhere() {
  show(
    '<div class="eyebrow">ACCOUNT SECURITY</div><h2>Sign out every device.</h2><p>This revokes all password sessions and PIN devices. Your diary and rewards stay saved.</p><form class="password-form" id="revokeForm"><label for="revokePassword">Current password</label><input id="revokePassword" type="password" autocomplete="current-password" required maxlength="128"><button type="submit">Sign out everywhere</button><p id="revokeError" role="alert"></p></form>',
  );
  document.querySelector('#revokeForm').onsubmit = async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const owner = account?.id;
    const current = () =>
      form.isConnected && dialog.open && dialog.contains(form) && account?.id === owner;
    e.submitter.disabled = true;
    try {
      await api(
        'auth/logout-all',
        {
          currentPassword: form.querySelector('#revokePassword').value,
        },
        owner,
      );
      if (!current()) return;
      location.href = '/cinema/login.html?intent=login';
    } catch (err) {
      if (!current()) return;
      form.querySelector('#revokeError').textContent = err.message;
      e.submitter.disabled = false;
    }
  };
}
const securityPreviousRender = renderAccount;
renderAccount = function () {
  securityPreviousRender();
  if (!account?.username) return;
  const card = document.createElement('section');
  card.className = 'account-login-card';
  card.innerHTML =
    '<div class="eyebrow">QUICK ACCESS / THIS DEVICE</div><h3>Your private entrance.</h3><p>Choose a 6-digit PIN for this trusted browser. New browsers always need your account password.</p><div class="security-actions"><button onclick="configurePin()">Set or reset device PIN ↗</button><button id="pinLockButton" hidden onclick="lockAccount()">Lock with PIN ◇</button><button onclick="signOutEverywhere()">Sign out all devices</button></div><p id="deviceStatus" role="status"></p>';
  main.append(card);
  fetch('/api/auth/device', { cache: 'no-store' })
    .then((r) => r.json())
    .then((d) => {
      const lock = document.querySelector('#pinLockButton'),
        status = document.querySelector('#deviceStatus');
      if (lock) lock.hidden = !d.available;
      if (status)
        status.textContent = d.available
          ? 'PIN is active on this browser.'
          : d.locked
            ? 'PIN is locked. Confirm your password to set it up again.'
            : 'No device PIN is saved here.';
    })
    .catch(() => {});
};

async function installAccountEmail(root, owner) {
  if (!account?.username) return;
  const section = document.createElement('details');
  const summary = document.createElement('summary');
  summary.textContent = 'Email verification';
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  status.textContent = account.emailVerified
    ? 'Email verified. Password reset by email is available when delivery is connected.'
    : 'Verify your email to enable password reset messages.';
  section.append(summary, status);
  root.querySelector('#accountSecurity')?.append(section);
  if (account.emailVerified) return;
  try {
    const options = await api('auth/email-options');
    if (!section.isConnected || account?.id !== owner) return;
    if (!options.enabled) {
      status.textContent =
        'Email delivery is being connected. Keep your private recovery code safe.';
      return;
    }
    const button = document.createElement('button');
    button.textContent = 'Send verification email';
    section.append(button);
    button.onclick = async () => {
      button.disabled = true;
      try {
        const data = await api('auth/request-verification', {});
        if (section.isConnected && account?.id === owner)
          status.textContent = data.message || 'This email is already verified.';
      } catch (err) {
        if (section.isConnected && account?.id === owner) {
          status.textContent = err.message;
          button.disabled = false;
        }
      }
    };
  } catch {
    if (section.isConnected)
      status.textContent = 'Email status could not load. Reopen Account to try again.';
  }
}
