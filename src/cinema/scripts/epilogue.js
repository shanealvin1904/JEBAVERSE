/* Original, silent motion comics. Playback never awards XP or acknowledges a story. */
(() => {
  const frames = {
    batman: [
      [
        'AFTER THE LAST SIGNAL',
        'Gotham finally breathes.',
        'Dawn reaches Gotham. The streets are quiet, but one light still burns above the archive.',
        'city',
      ],
      [
        'SOMEONE MADE IT HOME',
        'Your help mattered.',
        'A witness is safe because of you. The city is a little calmer.',
        'light',
      ],
      [
        'ONE QUESTION REMAINS',
        'A file with your name.',
        'An unfinished case waits on the desk. Even this ending has a mystery.',
        'file',
      ],
      [
        'REWIND TO THE BEGINNING',
        'How did you get here?',
        'Return to the first signal. Your choices will reveal how this ending came to be.',
        'rewind',
      ],
    ],
    'spider-man': [
      [
        'AFTER MOVIE NIGHT',
        'One last rooftop.',
        'The neighborhood screening is over. Empty chairs face the morning sky.',
        'city',
      ],
      [
        'A THANK-YOU ON THE RADIO',
        'Small acts reach far.',
        'A radio whispers a thank-you. Somewhere below, a stranger has made it home because of you.',
        'signal',
      ],
      [
        'A BLOCK BROUGHT TOGETHER',
        'That is your kind of heroism.',
        'One small favor connected the whole neighborhood. But where did it begin?',
        'light',
      ],
      [
        'REWIND TO THE FIRST FAVOR',
        'Start with one person.',
        'Return to the first rooftop request. Choose who to help and which lead to follow.',
        'rewind',
      ],
    ],
    'darth-vader': [
      [
        'BEYOND THE ECLIPSE',
        'The silence is broken.',
        'A distant orbital station begins transmitting again. The sector has found a voice.',
        'space',
      ],
      [
        'A ROUTE NO ARCHIVE KNOWS',
        'Your chart has changed.',
        'An unfamiliar path glows on the star chart. You brought the fleet somewhere new.',
        'map',
      ],
      [
        'THE CREW IS WAITING',
        'What led to this order?',
        'The crew awaits your next command. First, remember the signal that started the expedition.',
        'signal',
      ],
      [
        'REWIND TO THE FIRST COORDINATE',
        'Follow the distant voice.',
        'Return to the voice beyond the rim. Your decisions will chart the journey.',
        'rewind',
      ],
    ],
    'iron-man': [
      [
        'MORNING IN THE WORKSHOP',
        'The light stayed on.',
        'Sunrise reaches an empty workshop. A new reactor is still humming.',
        'lab',
      ],
      [
        'BUILT TOGETHER',
        'A spark became a promise.',
        'Beside the reactor is a handwritten note: built together. Your work helped more than a machine.',
        'reactor',
      ],
      [
        'ONE SPACE LEFT BLANK',
        'Even the final design is unfinished.',
        'The blueprint holds a deliberate blank. There is still something left to discover.',
        'file',
      ],
      [
        'REWIND TO THE FIRST SPARK',
        'Back to the midnight experiment.',
        'Return to the first prototype. Decide when to protect the team and when to test the impossible.',
        'rewind',
      ],
    ],
    'harry-potter': [
      [
        'AFTER THE LAST PAGE',
        'Another reader arrives.',
        'The hidden library opens its door. A new reader steps into the quiet.',
        'library',
      ],
      [
        'THE LIGHT YOU LEFT BEHIND',
        'Your kindness shows the way.',
        'A lantern you left burning lights the next reader’s path. Your journey helped someone else.',
        'lantern',
      ],
      [
        'A LINE OF SILVER INK',
        'The atlas remembers.',
        'An enchanted atlas traces the story that brought you here. Its first page is waiting.',
        'map',
      ],
      [
        'TURN BACK TO THE DARK LANTERN',
        'Every ending has a first page.',
        'Return to the night the lantern went dark. Your choices will light the path ahead.',
        'rewind',
      ],
    ],
    joker: [
      [
        'WHEN THE APPLAUSE ENDS',
        'The carnival is empty.',
        'Morning reaches the silent carnival. The projectionist’s chair holds a single card.',
        'carnival',
      ],
      [
        'AN UNWRITTEN LAST LINE',
        'The ending is still a question.',
        'The card’s final line is blank. Did you bring order to the night, or teach it a new trick?',
        'card',
      ],
      [
        'ONE CARD OUT OF PLACE',
        'Look closer at the pattern.',
        'Something small changed the whole performance. To understand it, rewind the film.',
        'signal',
      ],
      [
        'REWIND THE FIRST FRAME',
        'Deal the story again.',
        'Return to the first misplaced card. Your decisions will give this ending its meaning.',
        'rewind',
      ],
    ],
  };
  const palettes = {
    batman: '#e3ba62',
    'spider-man': '#fa7f98',
    'darth-vader': '#ff7b86',
    'iron-man': '#7cecff',
    'harry-potter': '#b7f1df',
    joker: '#b6f777',
  };
  const escape = (value) =>
    String(value ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
  const reduced = matchMedia('(prefers-reduced-motion: reduce)'),
    seen = new Set();
  let current = null;
  class Timeline {
    constructor(count = 4, duration = 8000) {
      this.count = count;
      this.duration = duration;
      this.index = 0;
      this.elapsed = 0;
      this.playing = false;
      this.ended = false;
    }
    step(ms) {
      if (!this.playing || this.ended) return false;
      this.elapsed += Math.max(0, Math.min(ms, 1000));
      if (this.elapsed < this.duration) return false;
      if (this.index < this.count - 1) {
        this.index++;
        this.elapsed = 0;
        return true;
      }
      this.elapsed = this.duration;
      this.playing = false;
      this.ended = true;
      return true;
    }
    select(index) {
      this.index = Math.max(0, Math.min(this.count - 1, index));
      this.elapsed = 0;
      this.ended = false;
    }
  }
  function seenKey(uid, character) {
    return 'jeba-epilogue-motion-v2:' + uid + ':' + character;
  }
  function hasSeen(key) {
    if (seen.has(key)) return true;
    try {
      return sessionStorage.getItem(key) === 'seen';
    } catch {
      return false;
    }
  }
  function remember(key) {
    seen.add(key);
    try {
      sessionStorage.setItem(key, 'seen');
    } catch {}
  }
  function city(character) {
    if (character === 'darth-vader')
      return '<circle class="ep-planet" cx="220" cy="165" r="98"/><ellipse cx="220" cy="165" rx="150" ry="27" transform="rotate(-23 220 165)" fill="none" stroke="currentColor" opacity=".3"/><path class="ep-station" d="M500 230h150v16H500zm30-55h90v125h-90zM475 210h32v50h-32zm170 0h32v50h-32z"/>';
    if (character === 'harry-potter')
      return '<g class="ep-skyline"><path d="M110 390V240h55v-70h35v70h70v150zm190 0V220h50v-90h30v90h60v170zm190 0V250h55V160h35v90h50v140z"/><path d="m143 170 39-75 36 75m115-40 32-65 32 65m130 30 36-72 35 72"/></g><path class="ep-lit-window" d="M341 390V295q24-35 48 0v95Z"/>';
    if (character === 'iron-man')
      return '<g class="ep-workshop" fill="none" stroke="currentColor"><path d="M90 385V130h550v255M90 160h550M130 385V200h470v185M180 350h380m-320 0 20-65h190l30 65M320 200v40h130"/><path d="m130 200 160 100m310-100L450 300" stroke-dasharray="4 12"/></g>';
    if (character === 'joker')
      return '<g class="ep-skyline"><path d="M80 390V285l85-105 85 105v105zm320 0V260l90-90 90 90v130z"/><path d="M50 285h230M375 260h230" fill="none" stroke="currentColor" stroke-width="5"/></g><g fill="none" stroke="currentColor" opacity=".3"><circle cx="360" cy="225" r="105"/><path d="m360 120 85 165H275Zm0 0v210m-105-105h210m-180-75 150 150m-150 0 150-150"/></g>';
    return (
      '<g class="ep-skyline">' +
      Array.from({ length: 15 }, (_, i) => {
        const height = 65 + ((i * 47) % 140);
        return '<path d="M' + i * 53 + ' 400V' + (400 - height) + 'h40v' + height + 'Z"/>';
      }).join('') +
      '</g><path d="M70 315h180v85H70Z" fill="#0b1420"/><path class="ep-lit-window" d="M128 332h25v32h-25Z"/><path d="M530 300h140v100H530Z" fill="#0b1420"/>'
    );
  }
  function scene(character, kind) {
    const art = {
      city: '<path class="ep-sunbeam" d="M420 75 80 400h640Z"/><circle class="ep-sun" cx="420" cy="125" r="65"/>',
      space:
        '<path class="ep-signal-line" d="M190 200Q400 20 570 210" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="6 14"/>',
      lab: '<circle class="ep-sun" cx="510" cy="140" r="60"/><path class="ep-sunbeam" d="M510 140 200 400h420Z"/>',
      library: '<path class="ep-sunbeam" d="M365 250 250 400h230Z"/>',
      carnival:
        '<path class="ep-signal-line" d="M90 100Q360 170 620 100" fill="none" stroke="currentColor" stroke-dasharray="2 19" stroke-width="5"/>',
      light:
        '<g class="ep-home"><path d="m310 240 50-45 50 45v75H310Z"/><path d="M350 315v-40h20v40" fill="#0a1420"/><circle class="ep-person" cx="465" cy="275" r="10"/><path class="ep-person" d="M454 290h22v40h-22Z"/></g><path class="ep-signal-line" d="M440 325Q410 350 370 325" fill="none" stroke="currentColor" stroke-width="2"/>',
      file: '<g class="ep-object ep-file" transform="translate(265 130)"><path d="M0 25V0h80l18 25h115v165H0Z" fill="#101e2b" stroke="currentColor" stroke-width="2"/><path class="ep-draw" d="M30 65h145m-145 25h105m-105 25h145m-145 25h65" fill="none" stroke="currentColor" stroke-width="2"/><rect class="ep-stamp" x="115" y="123" width="67" height="29" rx="3" fill="currentColor" opacity=".16"/><text x="125" y="143" fill="currentColor" font-size="12" font-family="Arial">UNSOLVED</text></g>',
      signal:
        '<g class="ep-object" transform="translate(300 175)"><rect width="130" height="100" rx="12" fill="#101e2b" stroke="currentColor" stroke-width="2"/><circle cx="92" cy="50" r="22" fill="none" stroke="currentColor"/><path d="M20 30h42m-42 15h42m-42 15h42m-42 15h42M110 0l25-60" stroke="currentColor"/><circle class="ep-radio-wave" cx="130" cy="-35" r="28" fill="none" stroke="currentColor"/><circle class="ep-radio-wave second" cx="130" cy="-35" r="48" fill="none" stroke="currentColor"/></g>',
      reactor:
        '<g class="ep-object" transform="translate(365 218)"><circle class="ep-reactor" r="77" fill="#101e2b" stroke="currentColor" stroke-width="9"/><circle r="57" fill="none" stroke="currentColor" stroke-width="3" stroke-dasharray="3 9"/><path d="m0 38-38-65h76Z" fill="currentColor" opacity=".8"/></g>',
      lantern:
        '<g class="ep-object ep-lantern" transform="translate(365 195)"><path d="M-22-35v-25q22-32 44 0v25M-46-35h92l-8 95h-76Z" fill="#101e2b" stroke="currentColor" stroke-width="3"/><path class="ep-flame" d="M0-12q-24 30 0 57 24-20 0-57" fill="currentColor"/><path d="M-50 65h100" stroke="currentColor" stroke-width="5"/></g>',
      map: '<g class="ep-object" transform="translate(235 135)"><path d="m0 0 85 20L170 0l90 20v160l-90-20-85 20-85-20Z" fill="#101e2b" stroke="currentColor" stroke-width="2"/><path d="M85 20v160m85-180v160" stroke="currentColor" opacity=".3"/><path class="ep-draw" d="M30 130Q80 40 120 105T230 55" fill="none" stroke="currentColor" stroke-width="3" stroke-dasharray="4 8"/><circle class="ep-stamp" cx="230" cy="55" r="8" fill="currentColor"/></g>',
      card: '<g class="ep-object ep-playing-card" transform="translate(310 115)"><rect width="115" height="190" rx="10" fill="#101e2b" stroke="currentColor" stroke-width="3"/><path d="m57 45 30 45-30 45-30-45Z" fill="currentColor" opacity=".6"/><path class="ep-draw" d="M25 158h65" stroke="currentColor" stroke-width="2"/></g>',
      rewind:
        '<g class="ep-rewind" transform="translate(365 215)"><circle r="92" fill="#101e2b" stroke="currentColor" stroke-opacity=".3"/><path d="m-8-38-50 38 50 38Zm63 0L5 0l50 38Z" fill="currentColor"/><circle class="ep-clock-ring" r="107" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="2 17"/></g>',
    };
    const stars = Array.from(
      { length: 20 },
      (_, i) =>
        '<circle cx="' +
        (35 + ((i * 127) % 700)) +
        '" cy="' +
        (20 + ((i * 43) % 210)) +
        '" r="' +
        (i % 3 === 0 ? 1.8 : 1) +
        '" fill="currentColor" opacity=".25"/>',
    ).join('');
    return (
      '<svg class="ep-world" viewBox="0 0 760 430" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><defs><radialGradient id="epGlow"><stop stop-color="currentColor" stop-opacity=".19"/><stop offset="1" stop-color="#07101a" stop-opacity="0"/></radialGradient></defs><rect width="760" height="430" fill="#07101a"/><circle cx="380" cy="210" r="330" fill="url(#epGlow)"/>' +
      stars +
      '<g class="ep-environment">' +
      city(character) +
      '</g>' +
      art[kind] +
      '<path d="M0 400h760" stroke="currentColor" stroke-opacity=".23"/></svg>'
    );
  }
  function pause() {
    if (!current) return;
    current.timeline.playing = false;
    cancelAnimationFrame(current.raf);
    current.raf = 0;
    current.last = 0;
    updateControls();
  }
  function tick(time) {
    const p = current;
    if (!p?.root?.isConnected || document.hidden) {
      pause();
      return;
    }
    const index = p.timeline.index;
    p.timeline.step(p.last ? time - p.last : 0);
    p.last = time;
    if (index !== p.timeline.index) paintFrame();
    updateControls();
    if (p.timeline.playing) p.raf = requestAnimationFrame(tick);
  }
  function play() {
    if (!current?.root?.isConnected || document.hidden) return;
    current.timeline.playing = true;
    current.root.dataset.sceneStatic = 'false';
    if (current.timeline.ended) {
      current.timeline.select(0);
      paintFrame();
    }
    current.last = 0;
    cancelAnimationFrame(current.raf);
    current.raf = requestAnimationFrame(tick);
    updateControls();
  }
  function updateControls() {
    const p = current;
    if (!p?.root?.isConnected) return;
    const t = p.timeline,
      r = p.root;
    r.dataset.playing = String(t.playing);
    r.dataset.reduced = String(reduced.matches);
    r.style.setProperty('--frame-progress', String(t.elapsed / t.duration));
    const playButton = r.querySelector('[data-ep-action="play"]');
    playButton.textContent = t.playing
      ? 'Ⅱ Pause'
      : t.ended
        ? '↻ Replay'
        : reduced.matches
          ? '▶ Play captions'
          : '▶ Play';
    playButton.setAttribute('aria-pressed', String(t.playing));
    r.querySelector('[data-ep-action="previous"]').disabled = t.index === 0;
    r.querySelector('[data-ep-action="next"]').disabled = t.index === p.frames.length - 1;
    r.querySelector('[data-ep-action="continue"]').hidden = t.index !== p.frames.length - 1;
    r.querySelector('.ep-scene-count').textContent =
      'SCENE 0' + (t.index + 1) + ' / 0' + p.frames.length;
    r.querySelectorAll('[data-ep-scene]').forEach((button, i) => {
      button.setAttribute('aria-pressed', String(i === t.index));
      button.classList.toggle('complete', i < t.index);
    });
  }
  function paintFrame() {
    const p = current;
    if (!p?.root?.isConnected) return;
    const f = p.frames[p.timeline.index],
      r = p.root;
    r.dataset.sceneStatic = String(!p.timeline.playing);
    r.querySelector('.ep-stage').innerHTML =
      scene(p.character, f[3]) +
      '<div class="ep-frame-label">' +
      escape(p.name) +
      ' / EPILOGUE</div><img class="ep-character" src="/cinema/avatars/' +
      p.character +
      '.svg" alt="">';
    r.querySelector('.ep-kicker').textContent = f[0];
    r.querySelector('.ep-caption h2').textContent = f[1];
    r.querySelector('.ep-caption p').textContent = f[2];
    updateControls();
  }
  function dismiss() {
    if (!current) return;
    pause();
    current.open = false;
    current.dismissed = true;
    current.textMode = false;
    current.root = null;
  }
  function select(index) {
    if (!current) return;
    current.timeline.select(index);
    current.last = 0;
    paintFrame();
  }
  async function action(event) {
    const b = event.target.closest('[data-ep-action],[data-ep-scene]');
    if (!b || !current) return;
    if (b.dataset.epScene !== undefined) {
      select(Number(b.dataset.epScene));
      return;
    }
    const type = b.dataset.epAction;
    if (type === 'play') current.timeline.playing ? pause() : play();
    if (type === 'next' || type === 'previous')
      select(current.timeline.index + (type === 'next' ? 1 : -1));
    if (type === 'replay') {
      select(0);
      if (!reduced.matches && !document.body.classList.contains('motion-off')) play();
    }
    if (type === 'text') {
      const callback = current.options.onText;
      dismiss();
      current.textMode = true;
      callback();
    }
    if (type === 'continue') {
      const p = current;
      pause();
      b.disabled = true;
      p.open = false;
      p.dismissed = true;
      p.textMode = false;
      try {
        await p.options.onContinue();
        window.scrollTo({ top: 0, behavior: 'instant' });
      } catch (error) {
        p.open = true;
        p.dismissed = false;
        if (b.isConnected) b.disabled = false;
        p.root
          ?.querySelector('.ep-error')
          ?.replaceChildren(document.createTextNode(error.message || 'Please try again.'));
      }
    }
  }
  function mount(options) {
    const { progress, userId, host } = options,
      character = progress?.character?.id;
    if (!progress?.story?.epilogue || !frames[character]) return false;
    const key = seenKey(userId, character);
    if (current?.key !== key) {
      pause();
      current = {
        key,
        character,
        name: progress.character.name,
        frames:
          Array.isArray(progress.story.cinema?.epilogueFrames) &&
          progress.story.cinema.epilogueFrames.length === 4
            ? progress.story.cinema.epilogueFrames
            : frames[character],
        timeline: new Timeline(),
        open: !hasSeen(key),
        dismissed: false,
        root: null,
        options,
        raf: 0,
        last: 0,
      };
    }
    current.options = options;
    if (!current.open) return false;
    remember(key);
    if (current.root?.isConnected) return true;
    const p = current,
      first = p.timeline.index === 0 && p.timeline.elapsed === 0;
    p.root = document.createElement('section');
    p.root.className = 'epilogue-experience';
    p.root.style.setProperty('--ep-accent', palettes[character]);
    p.root.innerHTML =
      '<div class="ep-topline"><div><div class="eyebrow">YOUR STORY / AN ANIMATED EPILOGUE</div><h1>The ending comes first.</h1><p>Four short scenes. Then it’s your turn.</p></div><button data-ep-action="text">Skip animation · Read instead ↗</button></div><div class="ep-cinema glass-panel"><div class="ep-stage"></div><div class="ep-caption" aria-live="polite" aria-atomic="true"><div class="ep-kicker"></div><h2></h2><p></p></div><div class="ep-controls"><div class="ep-playback"><button data-ep-action="previous" aria-label="Previous epilogue scene">←</button><button data-ep-action="play" aria-pressed="false">▶ Play</button><button data-ep-action="next" aria-label="Next epilogue scene">→</button></div><span class="ep-scene-count"></span><button data-ep-action="replay" aria-label="Replay epilogue from the beginning">↻ Restart</button></div><div class="ep-scenes" role="group" aria-label="Epilogue scenes">' +
      p.frames
        .map(
          (f, i) =>
            '<button data-ep-scene="' +
            i +
            '" aria-label="Scene ' +
            (i + 1) +
            ': ' +
            escape(f[1]) +
            '" aria-pressed="false"><i></i><span>0' +
            (i + 1) +
            '</span></button>',
        )
        .join('') +
      '</div><div class="ep-finish"><span>Your choices will explain how this ending happened.</span><button class="primary" data-ep-action="continue" hidden>' +
      escape(
        progress.story.epilogueRead
          ? 'Continue my story ↗'
          : 'Begin chapter ' + progress.story.chapter + ' ↗',
      ) +
      '</button></div><p class="ep-error" role="alert"></p></div><p class="ep-footnote">' +
      (reduced.matches
        ? 'Reduced motion is on. Use the arrows to read at your own pace.'
        : 'A silent, original motion comic · Pause or choose any scene at any time.') +
      '</p>';
    host.replaceChildren(p.root);
    p.root.addEventListener('click', action);
    paintFrame();
    if (first && !reduced.matches && !document.body.classList.contains('motion-off')) play();
    return true;
  }
  function replay() {
    if (!current) return;
    pause();
    current.open = true;
    current.textMode = false;
    current.timeline.select(0);
    current.root = null;
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause();
  });
  addEventListener('hashchange', () => {
    if (location.hash !== '#journey') pause();
  });
  document.addEventListener('input', (event) => {
    if (event.target.id === 'search') pause();
  });
  reduced.addEventListener('change', () => {
    if (reduced.matches) pause();
    updateControls();
  });
  new MutationObserver(() => {
    if (document.body.classList.contains('motion-off')) pause();
  }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  window.JebaEpilogue = {
    mount,
    replay,
    dismiss,
    Timeline,
    frames,
    textMode: () => !!current?.textMode,
  };
})();
