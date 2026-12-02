/* Scroll drives the composition; frames are requested only when something changes. */
function cinemaScrollProgress(rect, viewport, sticky = false) {
  const distance = sticky ? Math.max(1, rect.height - viewport) : Math.max(1, rect.height);
  return Math.min(1, Math.max(0, -rect.top / distance));
}
function cinemaRevealProgress(top, viewport) {
  return Math.min(1, Math.max(0, (viewport * 0.94 - top) / Math.max(1, viewport * 0.55)));
}
(() => {
  let frame = 0,
    scenes = [],
    headings = [],
    sections = [],
    disposed = false;
  const main = document.querySelector('#main'),
    reduce = matchMedia('(prefers-reduced-motion: reduce)');
  function enabled() {
    return !document.hidden && !document.body.classList.contains('motion-off') && !reduce.matches;
  }
  function compactHeader(compact) {
    if (document.body.classList.contains('home-scrolled') !== compact)
      document.body.classList.toggle('home-scrolled', compact);
  }
  function reset() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    for (const scene of scenes) {
      scene.style.removeProperty('--scene-scroll');
      scene.style.removeProperty('--scene-x');
    }
    for (const heading of headings) heading.style.removeProperty('--type-progress');
    for (const section of sections) section.style.removeProperty('--section-progress');
    compactHeader(false);
  }
  function update() {
    frame = 0;
    if (!enabled() || disposed) return;
    const viewport = innerHeight;
    let pastOpening = false;
    for (const scene of scenes) {
      if (!scene.isConnected) continue;
      const rect = scene.getBoundingClientRect(),
        sticky = scene.classList.contains('opening-scroll');
      scene.style.setProperty(
        '--scene-scroll',
        cinemaScrollProgress(rect, viewport, sticky).toFixed(4),
      );
      if (sticky) pastOpening = rect.bottom < viewport * 0.25;
    }
    for (const heading of headings) {
      if (heading.isConnected)
        heading.style.setProperty(
          '--type-progress',
          cinemaRevealProgress(heading.getBoundingClientRect().top, viewport).toFixed(4),
        );
    }
    for (const section of sections) {
      if (section.isConnected)
        section.style.setProperty(
          '--section-progress',
          cinemaRevealProgress(section.getBoundingClientRect().top, viewport).toFixed(4),
        );
    }
    compactHeader(pastOpening);
  }
  function schedule() {
    if (!frame && enabled() && !disposed) frame = requestAnimationFrame(update);
  }
  const reveals =
    typeof IntersectionObserver === 'undefined'
      ? null
      : new IntersectionObserver(
          (entries) => {
            for (const entry of entries)
              if (entry.isIntersecting) {
                entry.target.classList.add('atlas-visible');
                reveals.unobserve(entry.target);
              }
          },
          { threshold: 0.1 },
        );
  function scan() {
    scenes = [...main.querySelectorAll('[data-atlas-scene]')];
    headings = [
      ...main.querySelectorAll(
        '.atlas-community>header h2,.home-recommendations>header h2,.account-page-heading h1,.ref-page-intro h1,.reviews-page-heading h1',
      ),
    ];
    sections = [...main.querySelectorAll('.atlas-reveal')];
    for (const heading of headings) {
      if (heading.querySelector(':scope>.scroll-type-line')) continue;
      const line = document.createElement('span');
      line.className = 'scroll-type-line';
      while (heading.firstChild) line.append(heading.firstChild);
      heading.append(line);
      heading.classList.add('scroll-type-heading');
    }
    for (const section of sections)
      if (!section.classList.contains('atlas-visible')) reveals?.observe(section);
    if (enabled()) schedule();
    else reset();
  }
  const changes = new MutationObserver(scan),
    preferences = new MutationObserver(refresh);
  changes.observe(main, { childList: true, subtree: true });
  function refresh() {
    if (document.hidden) {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      return;
    }
    if (enabled()) schedule();
    else reset();
  }
  document.addEventListener(
    'pointermove',
    (event) => {
      if (!enabled() || event.pointerType === 'touch') return;
      const scene = event.target.closest?.('.opening-scroll');
      if (scene)
        scene.style.setProperty('--scene-x', ((event.clientX / innerWidth - 0.5) * 2).toFixed(3));
    },
    { passive: true },
  );
  document.body.classList.add('motion-ready');
  preferences.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  addEventListener('scroll', schedule, { passive: true });
  addEventListener('resize', schedule, { passive: true });
  document.addEventListener('visibilitychange', refresh);
  reduce.addEventListener?.('change', refresh);
  addEventListener('pagehide', () => {
    disposed = true;
    changes.disconnect();
    preferences.disconnect();
    reveals?.disconnect();
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
  });
  addEventListener('pageshow', (event) => {
    if (event.persisted) {
      disposed = false;
      changes.observe(main, { childList: true, subtree: true });
      preferences.observe(document.body, { attributes: true, attributeFilter: ['class'] });
      scan();
    }
  });
  scan();
})();
