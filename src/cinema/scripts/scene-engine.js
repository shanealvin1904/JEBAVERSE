/* Two image layers crossfade without replacing film information or loading video. */
(() => {
  const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
  window.sceneImageURL = function (path, size = 'w1280') {
    return typeof path === 'string' && /^\/[\w.-]+\.(?:jpe?g|png|webp)$/i.test(path)
      ? 'https://image.tmdb.org/t/p/' + size + path
      : '';
  };
  window.filmSceneImages = function (movie, film = {}) {
    const paths = [
      movie.backdrop_path,
      ...(movie.images?.backdrops || []).map((frame) => frame.file_path),
    ];
    const seen = new Set(),
      images = [];
    for (const path of paths) {
      const url = sceneImageURL(path);
      if (url && !seen.has(path)) {
        seen.add(path);
        images.push({ path, url, thumbnail: sceneImageURL(path, 'w300') });
      }
    }
    if (
      !images.length &&
      /^https:\/\/image\.tmdb\.org\/t\/p\/[\w]+\/[\w.-]+$/.test(film.image || '')
    )
      images.push({ path: null, url: film.image, thumbnail: film.image });
    return images.slice(0, 8);
  };
  window.MovingBackdrop = class {
    constructor(host, images, options = {}) {
      this.host = host;
      this.images = images;
      this.options = options;
      this.index = -1;
      this.layer = 0;
      this.disposed = false;
      this.sequence = 0;
      this.timer = null;
      this.failed = new Set();
      this.requestedMotion = options.motion !== false;
      this.layers = [0, 1].map(() => {
        const img = document.createElement('img');
        img.alt = '';
        img.className = 'scene-layer';
        img.decoding = 'async';
        host.append(img);
        return img;
      });
      this.visibility = () => this.schedule();
      this.reduced = () => this.setMotion(this.requestedMotion);
      document.addEventListener('visibilitychange', this.visibility);
      motionQuery.addEventListener('change', this.reduced);
      this.setMotion(this.requestedMotion);
      if (images.length) this.select(Math.max(0, Math.min(images.length - 1, options.index || 0)));
    }
    async select(index, manual = false) {
      if (this.disposed || !this.images[index]) return;
      clearTimeout(this.timer);
      const sequence = ++this.sequence,
        item = this.images[index],
        image = new Image();
      image.decoding = 'async';
      const ready = new Promise((resolve) => {
        image.onload = () => resolve(true);
        image.onerror = () => resolve(false);
      });
      image.src = item.url;
      const loaded = await ready;
      if (this.disposed || sequence !== this.sequence) return;
      if (!loaded) {
        this.failed.add(index);
        const next = this.images.findIndex((_image, i) => !this.failed.has(i) && i !== index);
        if (next >= 0) this.select(next);
        return;
      }
      const next = this.index < 0 ? 0 : 1 - this.layer,
        layer = this.layers[next];
      layer.src = item.url;
      layer.classList.add('is-active');
      this.layers[1 - next].classList.remove('is-active');
      this.layer = next;
      this.index = index;
      this.host.dataset.frame = String(index + 1);
      this.options.onChange?.(index, manual);
      this.schedule();
    }
    setMotion(enabled) {
      this.requestedMotion = enabled;
      this.moving = enabled && !motionQuery.matches && !navigator.connection?.saveData;
      this.host.classList.toggle('motion-paused', !this.moving);
      this.schedule();
    }
    schedule() {
      clearTimeout(this.timer);
      if (
        !this.disposed &&
        this.moving &&
        this.options.cycle !== false &&
        !document.hidden &&
        this.images.length - this.failed.size > 1
      )
        this.timer = setTimeout(() => {
          let next = (this.index + 1) % this.images.length;
          while (this.failed.has(next)) next = (next + 1) % this.images.length;
          this.select(next);
        }, 8500);
    }
    step(direction) {
      this.select(
        (Math.max(0, this.index) + direction + this.images.length) % this.images.length,
        true,
      );
    }
    destroy() {
      if (this.disposed) return;
      this.disposed = true;
      this.sequence++;
      clearTimeout(this.timer);
      document.removeEventListener('visibilitychange', this.visibility);
      motionQuery.removeEventListener('change', this.reduced);
      this.layers.forEach((img) => img.remove());
    }
  };
})();
