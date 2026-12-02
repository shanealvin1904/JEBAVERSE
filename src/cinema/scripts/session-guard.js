/* Cross-tab events contain no account identifiers or credentials. */
(() => {
  const protectedPage = !location.pathname.includes('/login');
  let channel;
  try {
    channel = new BroadcastChannel('jebaverse-session');
  } catch {}
  const leave = () => {
    if (!protectedPage) return;
    document.documentElement.style.visibility = 'hidden';
    location.replace('/cinema/login.html?intent=login');
  };
  if (channel)
    channel.onmessage = (event) => {
      if (event.data === 'changed') leave();
    };
  window.jebaSessionChanged = () => channel?.postMessage('changed');
  addEventListener('pageshow', (event) => {
    if (event.persisted && protectedPage) location.reload();
  });
})();
