/* Bounded pointer motion and honest feedback for real account actions. */
function jebaCardTarget(x, y, rect) {
  const nx = Math.max(-1, Math.min(1, ((x - rect.left) / Math.max(1, rect.width)) * 2 - 1)),
    ny = Math.max(-1, Math.min(1, ((y - rect.top) / Math.max(1, rect.height)) * 2 - 1));
  return { rx: -ny * 2.4, ry: nx * 3.2, x: 50 + nx * 42, y: 50 + ny * 42 };
}
class JebaCardMotion {
  constructor(allowed) {
    this.allowed = allowed;
    this.card = null;
    this.frame = null;
    this.values = { rx: 0, ry: 0, x: 50, y: 50 };
    this.target = { ...this.values };
    this.resting = false;
    this.tick = this.tick.bind(this);
  }
  point(card, x, y) {
    if (!this.allowed()) return this.reset();
    if (this.card !== card) {
      this.reset();
      this.card = card;
      card.classList.add('is-card-interactive');
    }
    this.resting = false;
    this.target = jebaCardTarget(x, y, card.getBoundingClientRect());
    this.wake();
  }
  leave() {
    if (!this.card) return;
    this.resting = true;
    this.target = { rx: 0, ry: 0, x: 50, y: 50 };
    this.wake();
  }
  wake() {
    if (this.card && this.allowed() && this.frame === null)
      this.frame = requestAnimationFrame(this.tick);
  }
  tick() {
    this.frame = null;
    if (!this.card?.isConnected || !this.allowed()) return this.reset();
    let moving = false;
    for (const key of ['rx', 'ry', 'x', 'y']) {
      this.values[key] += (this.target[key] - this.values[key]) * 0.22;
      if (Math.abs(this.values[key] - this.target[key]) > 0.025) moving = true;
    }
    const style = this.card.style;
    style.setProperty('--card-rx', this.values.rx.toFixed(3) + 'deg');
    style.setProperty('--card-ry', this.values.ry.toFixed(3) + 'deg');
    style.setProperty('--card-light-x', this.values.x.toFixed(2) + '%');
    style.setProperty('--card-light-y', this.values.y.toFixed(2) + '%');
    if (moving) this.frame = requestAnimationFrame(this.tick);
    else if (this.resting) this.reset();
  }
  reset() {
    if (this.frame !== null) cancelAnimationFrame(this.frame);
    this.frame = null;
    if (this.card) {
      this.card.classList.remove('is-card-interactive');
      for (const key of ['--card-rx', '--card-ry', '--card-light-x', '--card-light-y'])
        this.card.style.removeProperty(key);
    }
    this.card = null;
    this.resting = false;
    this.values = { rx: 0, ry: 0, x: 50, y: 50 };
    this.target = { ...this.values };
  }
}
(() => {
  const main = document.querySelector('#main');
  if (!main) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)'),
    fine = matchMedia('(pointer: fine)');
  let sleeping = false,
    hideStatusTimer = null;
  const enabled = () =>
    !sleeping &&
    !reduced.matches &&
    !document.hidden &&
    !document.body.classList.contains('motion-off') &&
    !document.body.classList.contains('page-asleep');
  const motion = new JebaCardMotion(() => enabled() && fine.matches);
  const selector = '.home-review-poster,.cinema-rail .poster';
  document.addEventListener(
    'pointermove',
    (event) => {
      const card = event.target.closest?.(selector);
      if (card && !card.closest('[inert]')) motion.point(card, event.clientX, event.clientY);
      else motion.leave();
    },
    { passive: true },
  );
  document.addEventListener(
    'pointerout',
    (event) => {
      if (
        motion.card &&
        !(event.relatedTarget instanceof Node && motion.card.contains(event.relatedTarget))
      )
        motion.leave();
    },
    { passive: true },
  );
  addEventListener('scroll', () => motion.reset(), { passive: true });
  const successTimers = new WeakMap();
  window.JebaInteractions = {
    pending(button, busy) {
      if (!button?.classList) return;
      button.classList.toggle('is-action-pending', busy);
      button.setAttribute('aria-busy', String(busy));
    },
    complete(button) {
      if (!button?.isConnected || !enabled()) return;
      clearTimeout(successTimers.get(button));
      button.classList.remove('is-action-complete');
      void button.offsetWidth;
      button.classList.add('is-action-complete');
      successTimers.set(
        button,
        setTimeout(() => {
          button.classList.remove('is-action-complete');
          successTimers.delete(button);
        }, 480),
      );
    },
  };
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'site-motion-control';
  toggle.onclick = () => window.toggleSceneMotion?.();
  document.body.append(toggle);
  const nav = document.querySelector('#nav');
  const mountToggle = () => {
    const menu = document.body.classList.contains('reference-edition')
      ? document.querySelector('#referenceNavigation .ref-menu-utility')
      : document.body.classList.contains('studio-edition')
        ? document.querySelector('#studioNavigation .studio-menu-utility')
        : document.body.classList.contains('noir-edition')
          ? nav?.querySelector('.universe-menu>div')
          : null;
    if (menu && toggle.parentElement !== menu) menu.append(toggle);
  };
  const menuObserver = nav ? new MutationObserver(mountToggle) : null;
  menuObserver?.observe(nav, { childList: true, subtree: true });
  mountToggle();
  function syncToggle() {
    const on = !document.body.classList.contains('motion-off');
    toggle.disabled = reduced.matches;
    toggle.dataset.motion = reduced.matches ? 'reduced' : on ? 'on' : 'off';
    toggle.textContent = reduced.matches ? 'Reduced motion' : on ? 'Motion on' : 'Motion off';
    toggle.setAttribute('aria-pressed', String(on && !reduced.matches));
    toggle.setAttribute(
      'aria-label',
      reduced.matches
        ? 'Reduced motion is enabled'
        : on
          ? 'Pause all animations'
          : 'Resume all animations',
    );
    if (!enabled()) motion.reset();
  }
  const panel = document.createElement('section');
  panel.id = 'collectionSync';
  panel.className = 'collection-sync';
  panel.hidden = true;
  panel.setAttribute('role', 'status');
  panel.setAttribute('aria-live', 'polite');
  panel.setAttribute('aria-atomic', 'true');
  panel.innerHTML =
    '<span class="collection-sync-icon" aria-hidden="true"></span><div><strong></strong><span class="collection-sync-detail"></span></div><button type="button" hidden>Retry saving</button>';
  const title = panel.querySelector('strong'),
    detail = panel.querySelector('.collection-sync-detail'),
    retry = panel.querySelector('button');
  retry.onclick = () => window.retryJebaCollection?.();
  document.body.append(panel);
  window.JebaCollectionStatus = (status, message = '') => {
    clearTimeout(hideStatusTimer);
    hideStatusTimer = null;
    panel.dataset.state = status;
    panel.hidden = status === 'idle';
    retry.hidden = status !== 'error';
    title.textContent =
      status === 'saving'
        ? 'Saving your collection…'
        : status === 'saved'
          ? 'Collection saved.'
          : 'Your changes haven’t synced.';
    detail.textContent = status === 'error' ? message || 'Try again to keep these changes.' : '';
    detail.hidden = status !== 'error';
    if (status === 'saved')
      hideStatusTimer = setTimeout(() => {
        panel.hidden = true;
        hideStatusTimer = null;
      }, 1800);
  };
  const initial = window.jebaCollectionSaveStatus?.();
  if (initial) window.JebaCollectionStatus(initial.status, initial.message);
  addEventListener('online', () => window.retryJebaCollection?.());
  const state = new MutationObserver(syncToggle);
  state.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  const content = new MutationObserver(() => {
    if (motion.card && !motion.card.isConnected) motion.reset();
  });
  content.observe(main, { childList: true, subtree: true });
  reduced.addEventListener('change', syncToggle);
  fine.addEventListener('change', () => motion.reset());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) motion.reset();
  });
  addEventListener('pagehide', () => {
    sleeping = true;
    motion.reset();
    state.disconnect();
    content.disconnect();
    menuObserver?.disconnect();
    clearTimeout(hideStatusTimer);
  });
  addEventListener('pageshow', (event) => {
    if (event.persisted) {
      sleeping = false;
      if (nav) menuObserver?.observe(nav, { childList: true, subtree: true });
      mountToggle();
      state.observe(document.body, { attributes: true, attributeFilter: ['class'] });
      content.observe(main, { childList: true, subtree: true });
      syncToggle();
      const current = window.jebaCollectionSaveStatus?.();
      if (current) window.JebaCollectionStatus(current.status, current.message);
    }
  });
  syncToggle();
})();
