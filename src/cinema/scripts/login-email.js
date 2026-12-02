let authEmailEnabled = false;
let emailFlow = new URLSearchParams(location.search).get('flow');
let emailLinkToken = '';
if (emailFlow === 'verify' || emailFlow === 'reset') {
  emailLinkToken = new URLSearchParams(location.hash.slice(1)).get('token') || '';
  history.replaceState(null, '', location.pathname + '?flow=' + emailFlow);
}
function renderEmailLink() {
  setStage(false);
  const verify = emailFlow === 'verify';
  host.innerHTML = `<section class="auth-panel security-step"><div class="eyebrow">ACCOUNT SECURITY</div><h2>${verify ? 'Confirm your email.' : 'Choose a new password.'}</h2><p>${verify ? 'Confirm this address belongs to you. This does not sign you in or change your password.' : 'Your other sessions and device PINs will be signed out after this change.'}</p><form id="emailLinkForm">${verify ? '' : passwordField('New password', true) + '<label for="emailPasswordConfirm">Confirm new password</label><input id="emailPasswordConfirm" type="password" autocomplete="new-password" required minlength="15" maxlength="128">'}<button class="continue" type="submit">${verify ? 'Verify my email' : 'Save new password'}</button><p id="emailLinkStatus" role="status"></p></form><button type="button" onclick="leaveEmailFlow()">Back to login</button></section>`;
  document.querySelector('#emailLinkForm').onsubmit = async (event) => {
    event.preventDefault();
    const status = document.querySelector('#emailLinkStatus');
    const button = event.submitter;
    if (
      !verify &&
      document.querySelector('#authPassword').value !==
        document.querySelector('#emailPasswordConfirm').value
    ) {
      status.textContent = 'The two passwords must match.';
      return;
    }
    button.disabled = true;
    try {
      const body = { token: emailLinkToken };
      if (!verify) body.password = document.querySelector('#authPassword').value;
      const data = await loginAPI(verify ? 'verify-email' : 'reset-password', body);
      emailLinkToken = '';
      if (!verify) {
        user = null;
        showLoginRecovery(data.recoveryCode, true);
      } else {
        status.textContent = 'Email verified. You can now recover this account by email.';
        button.hidden = true;
      }
    } catch (err) {
      status.textContent = err.message;
      button.disabled = false;
    }
  };
}
function leaveEmailFlow() {
  emailFlow = null;
  emailLinkToken = '';
  history.replaceState(null, '', location.pathname + '?intent=login');
  intent = 'login';
  pinMode = false;
  startOnboarding();
}
function renderRecoveryChoice() {
  if (!authEmailEnabled) {
    setIntent('recover');
    return;
  }
  setStage(false);
  host.innerHTML =
    '<section class="auth-panel security-step"><div class="eyebrow">ACCOUNT RECOVERY</div><h2>Let’s get you back in.</h2><p>Use the email you verified in your account. You can also use the private recovery code saved when you joined.</p><form id="emailResetRequest"><label for="resetIdentifier">Email or username</label><input id="resetIdentifier" autocomplete="username" autocapitalize="none" required maxlength="254"><button class="continue" type="submit">Request reset link</button><p id="resetRequestStatus" role="status"></p></form><div class="auth-secondary"><button onclick="setIntent(\'recover\')">Use recovery code</button><button onclick="setIntent(\'login\')">Back to login</button></div></section>';
  document.querySelector('#emailResetRequest').onsubmit = async (event) => {
    event.preventDefault();
    event.submitter.disabled = true;
    const status = document.querySelector('#resetRequestStatus');
    try {
      const data = await loginAPI('request-reset', {
        identifier: document.querySelector('#resetIdentifier').value,
      });
      status.textContent = data.message;
    } catch (err) {
      status.textContent = err.message;
      event.submitter.disabled = false;
    }
  };
}
function showSignupVerification() {
  setStage(false);
  host.innerHTML =
    '<section class="auth-panel security-step"><div class="eyebrow">ACCOUNT SECURITY</div><h2>Keep a way back in.</h2><p>Verify your email to enable password reset messages. You can finish this later in Account → Security.</p><button id="signupVerifyEmail" class="continue">Send verification email</button><p id="signupVerifyStatus" role="status"></p><button onclick="showPinSetup()">Continue setting up my account</button></section>';
  document.querySelector('#signupVerifyEmail').onclick = async (event) => {
    event.currentTarget.disabled = true;
    const status = document.querySelector('#signupVerifyStatus');
    try {
      const data = await loginAPI('request-verification', {});
      status.textContent = data.message || 'This email is already verified.';
    } catch (err) {
      status.textContent = err.message;
      event.target.disabled = false;
    }
  };
}
