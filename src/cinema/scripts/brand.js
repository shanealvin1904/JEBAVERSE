const jebaMarks = {
  batman: {
    color: '#e3ba62',
    label: 'Gotham edition',
    shape:
      '<path class="brand-symbol" d="m10 25 13 3 5-8 4 6 4-6 5 8 13-3-9 12-7-3-6 11-6-11-7 3Z"/>',
  },
  'spider-man': {
    color: '#fa7f98',
    label: 'Neighborhood edition',
    shape:
      '<g class="brand-ring" fill="none" stroke="currentColor" stroke-width=".7" opacity=".55"><circle cx="32" cy="32" r="23"/><circle cx="32" cy="32" r="15"/><path d="M32 9v46M9 32h46M16 16l32 32m0-32L16 48"/></g>',
  },
  'darth-vader': {
    color: '#ff7b86',
    label: 'Outer Rim edition',
    shape:
      '<path class="brand-symbol" fill="none" stroke="currentColor" stroke-width="1.5" d="m20 45-5-7 8-20 9-6 9 6 8 20-5 7-12 7Z"/><path d="m20 33 8-5v7Zm24 0-8-5v7Z" fill="currentColor"/>',
  },
  'iron-man': {
    color: '#7cecff',
    label: 'Arc reactor edition',
    shape:
      '<circle class="brand-ring" cx="32" cy="32" r="22" fill="none" stroke="currentColor" stroke-width="4" stroke-dasharray="2 9"/><path class="brand-symbol" d="m32 49-16-28h32Z" fill="none" stroke="currentColor" stroke-width="1.2"/>',
  },
  'harry-potter': {
    color: '#b7f1df',
    label: 'Magic edition',
    shape:
      '<path class="brand-magic" d="m34 9-14 25h12l-2 21 17-29H35l5-17Z" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="m13 20 2 3 3-2-2 3 2 3-3-1-2 2 1-3Z" fill="currentColor"/>',
  },
  joker: {
    color: '#b6f777',
    label: 'Wild card edition',
    shape:
      '<g class="brand-card"><rect x="17" y="10" width="30" height="44" rx="5" fill="none" stroke="currentColor" stroke-width="1.4" transform="rotate(-12 32 32)"/><path d="m32 17 8 13-8 13-8-13Z" fill="currentColor" opacity=".3"/></g>',
  },
};
let jebaBrandNumber = 0;
window.renderCharacterBrand = function (character) {
  const config = jebaMarks[character] || {
    color: '#94fbe1',
    label: 'Your cinema universe',
    shape: '',
  };
  document.querySelectorAll('a.brand').forEach((brand) => {
    if (brand.dataset.character === String(character || 'default')) return;
    const gradient = 'jebaMark' + ++jebaBrandNumber;
    brand.dataset.character = character || 'default';
    brand.classList.add('character-brand');
    brand.style.setProperty('--brand-color', config.color);
    brand.setAttribute('aria-label', 'JEBAVERSE · ' + config.label);
    brand.innerHTML =
      '<span class="brand-mark"><svg aria-hidden="true" viewBox="0 0 64 64"><defs><radialGradient id="' +
      gradient +
      '"><stop stop-color="' +
      config.color +
      '" stop-opacity=".2"/><stop offset="1" stop-color="#101923"/></radialGradient></defs><rect x="1" y="1" width="62" height="62" rx="18" fill="url(#' +
      gradient +
      ')" stroke="currentColor" stroke-opacity=".45"/><circle class="brand-halo" cx="32" cy="32" r="26" fill="none" stroke="currentColor" stroke-opacity=".12"/>' +
      config.shape +
      '<path class="brand-j" d="M37 20v18c0 8-14 8-14 0" fill="none" stroke="#f0fff6" stroke-width="4" stroke-linecap="round"/></svg></span><span class="brand-word">JEBA<i>VERSE</i><small>' +
      config.label +
      '</small></span>';
  });
};
window.renderCharacterBrand('');
