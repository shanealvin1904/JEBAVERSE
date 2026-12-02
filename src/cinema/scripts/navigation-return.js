/* Shared links resume after sign-in. Only known routes inside this cinema app are accepted. */
(() => {
  const home = '/cinema/index.html',
    key = 'jeba-after-login';
  function safePath(value) {
    try {
      const url = new URL(String(value || ''), location.origin);
      if (url.origin !== location.origin || url.pathname !== home) return home;
      const hash = url.hash.slice(1);
      return !hash ||
        /^(discover|community|account|journey|watchlist|diary|lists|stats)$/.test(hash) ||
        /^film\/[1-9]\d{0,8}$/.test(hash) ||
        /^(review|member)\/[\w-]{1,100}$/.test(hash)
        ? home + url.hash
        : home;
    } catch {
      return home;
    }
  }
  function remember(value) {
    const path = safePath(value);
    try {
      sessionStorage.setItem(key, path);
    } catch {}
    return path;
  }
  function pending() {
    const next = new URLSearchParams(location.search).get('next');
    if (next !== null) return remember(next);
    try {
      return safePath(sessionStorage.getItem(key));
    } catch {
      return home;
    }
  }
  function login(extra = '') {
    const path = remember(location.pathname + location.hash),
      q = new URLSearchParams(extra);
    q.set('next', path);
    return '/cinema/login.html?' + q;
  }
  function enter() {
    const path = pending();
    try {
      sessionStorage.removeItem(key);
    } catch {}
    location.href = path;
  }
  window.JebaReturn = { safePath, remember, pending, login, enter };
  if (location.pathname.includes('/login') && new URLSearchParams(location.search).has('next'))
    pending();
})();
