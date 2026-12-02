import { scriptOffset, functionSource } from './support/script-source.mjs';
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const source = fs.readFileSync('src/cinema/scripts/customization.js', 'utf8');
class Picture {
  constructor(fallback, cover = false) {
    this.dataset = { avatarFallback: fallback };
    this.cover = cover;
    this.src = 'https://image.tmdb.org/t/p/w185/missing.jpg';
  }
  matches() {
    return this.cover;
  }
  getAttribute() {
    return this.src;
  }
  closest() {
    return null;
  }
}
const characters = ['batman', 'spider-man', 'darth-vader', 'iron-man', 'harry-potter', 'joker'];
const context = {
  window: {},
  HTMLImageElement: Picture,
  profileCharacters: characters,
  artImage: (path) => (path ? 'https://image.tmdb.org/t/p/w185' + path : ''),
  document: { querySelector: () => null },
};
vm.createContext(context);
vm.runInContext(
  source.slice(
    scriptOffset(source, 'function appearanceOf('),
    scriptOffset(source, "document.addEventListener('error'"),
  ),
  context,
);
for (const character of characters) {
  const url = context.profileAvatarURL({ character });
  for (const page of [
    'https://jeba.test/',
    'https://jeba.test/cinema/login',
    'https://jeba.test/cinema/index.html',
  ])
    assert.equal(new URL(url, page).pathname, '/cinema/avatars/' + character + '.svg');
}
for (const fallback of ['avatars/batman.svg', '/cinema/avatars/batman.svg']) {
  const picture = new Picture(fallback);
  context.profileImageFallback(picture);
  assert.equal(picture.src, '/cinema/avatars/batman.svg');
  assert.ok(!picture.hidden);
  context.profileImageFallback(picture);
  assert.equal(picture.hidden, true, 'a broken fallback must not create a retry loop');
}
const invalid = new Picture('https://untrusted.test/avatar.svg');
context.profileImageFallback(invalid);
assert.equal(invalid.hidden, true);
assert.ok(!invalid.src.includes('untrusted'));
const cover = new Picture('', true);
context.profileImageFallback(cover);
assert.equal(cover.hidden, true);
assert.equal(context.profileAvatarURL({ character: 'unknown' }), '/cinema/avatars/batman.svg');
assert.ok(
  context
    .profileAvatarURL({ appearance: { avatarType: 'tmdb', avatarPath: '/person.jpg' } })
    .endsWith('/person.jpg'),
);
console.log(
  'PASS: canonical character icons across entry URLs, safe image fallback, broken-image loop prevention and retained TMDB pictures.',
);
