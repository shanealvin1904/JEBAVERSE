/* The public app shell contains no account records; personal APIs authorize every request. */
window.jebaAccessReady = fetch('/api/me', { cache: 'no-store' }).then(async (response) => {
  if (!response.ok) throw Error('Account verification is unavailable.');
  const data = await response.json();
  if (!data.user) {
    location.replace(window.JebaReturn.login());
    return null;
  }
  if (!data.user.onboarded) {
    location.replace(window.JebaReturn.login('step=character'));
    return null;
  }
  return data;
});
window.jebaAccessReady.catch(() => location.replace(window.JebaReturn.login('reason=unavailable')));
