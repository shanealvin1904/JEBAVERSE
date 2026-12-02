/* A readable type transition; the newest route wins and pause settles it immediately. */
(() => {
  const curtain = document.createElement('div');
  curtain.id = 'typeTransition';
  curtain.setAttribute('aria-hidden', 'true');
  curtain.innerHTML =
    '<div class="type-transition-line top">JEBAVERSE</div><div class="type-transition-word"><span>JEBA</span><span>VERSE</span></div><div class="type-transition-line bottom">JEBAVERSE</div><div class="type-transition-caption">YOUR CINEMA. YOUR EDITION.</div>';
  document.body.append(curtain);
  const previous = window.onhashchange,
    reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let sequence = 0,
    timers = [],
    pending = null;
  const clear = () => {
    timers.forEach(clearTimeout);
    timers = [];
  };
  const hide = () => {
    curtain.className = '';
    main.classList.remove('type-page-enter');
    main.removeAttribute('aria-busy');
  };
  const allowed = () => !reduced.matches && sceneMotionEnabled() && !document.hidden;
  const settle = () => {
    sequence++;
    clear();
    const action = pending;
    pending = null;
    hide();
    action?.();
  };
  window.onhashchange = (event) => {
    const token = ++sequence;
    clear();
    pending = () => previous?.call(window, event);
    if (!allowed()) {
      const action = pending;
      pending = null;
      hide();
      action?.();
      return;
    }
    curtain.className = '';
    void curtain.offsetWidth;
    curtain.className = 'is-covering';
    main.setAttribute('aria-busy', 'true');
    timers.push(
      setTimeout(() => {
        if (token !== sequence) return;
        const action = pending;
        pending = null;
        action?.();
        main.classList.add('type-page-enter');
      }, 280),
    );
    timers.push(
      setTimeout(() => {
        if (token === sequence) curtain.className = 'is-leaving';
      }, 360),
    );
    timers.push(
      setTimeout(() => {
        if (token === sequence) hide();
      }, 680),
    );
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) settle();
  });
  reduced.addEventListener?.('change', () => {
    if (reduced.matches) settle();
  });
  const preference =
    typeof MutationObserver === 'undefined'
      ? null
      : new MutationObserver(() => {
          if (!allowed()) settle();
        });
  preference?.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  window.addEventListener('pagehide', () => {
    sequence++;
    clear();
    pending = null;
    hide();
    preference?.disconnect();
  });
  window.addEventListener('pageshow', (event) => {
    if (event.persisted)
      preference?.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  });
})();
