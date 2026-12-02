import { scriptOffset, functionSource } from './support/script-source.mjs';
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const source = fs.readFileSync('src/cinema/scripts/social.js', 'utf8'),
  choose = source.slice(
    scriptOffset(source, 'async function chooseReviewMovie('),
    scriptOffset(source, 'function setReviewComposerFilm('),
  ),
  art = source.slice(
    scriptOffset(source, 'function reviewComposerArtwork('),
    scriptOffset(source, 'function selectReviewRating('),
  );
const fields = new Map();
for (const id of [
  'reviewFilmSearch',
  'selectedReviewFilm',
  'reviewFilmResults',
  'reviewArtPanel',
  'reviewFormError',
  'reviewText',
  'reviewCharCount',
  'reviewSpoiler',
  'reviewWatched',
  'reviewExistingNote',
])
  fields.set('#' + id, {
    value: '',
    textContent: '',
    innerHTML: '',
    hidden: false,
    checked: false,
  });
let pending = [],
  applied = [],
  ratings = [];
const c = {
  selection: 0,
  artRequest: 0,
  saving: false,
  form: { isConnected: true, querySelector: (q) => fields.get(q) },
  contentTouched: false,
  defaultRating: 8,
};
const context = {
  reviewComposer: c,
  films: [
    { tmdb: 11, title: 'First film' },
    { tmdb: 22, title: 'Second film' },
  ],
  composerMovie: null,
  composerSearchVersion: 0,
  composerSearchTimer: null,
  clearTimeout,
  currentReviewComposer: (x) => x === context.reviewComposer && x.form.isConnected,
  movieDetails: async (id) => ({ id, title: 'Film ' + id }),
  api: (q) => new Promise((resolve, reject) => pending.push({ q, resolve, reject })),
  selectReviewRating: (value) => ratings.push(value),
  setReviewComposerFilm: (ctx, movie, own) => applied.push({ id: movie.id, own }),
};
vm.createContext(context);
vm.runInContext(choose + art, context);
let task = context.chooseReviewMovie(11);
fields.get('#reviewText').value = 'A draft typed before selecting a film.';
c.contentTouched = true;
pending.shift().resolve({
  ownReview: {
    body: 'An older review that must not replace my draft.',
    rating: 4,
    spoiler: true,
    watched: '2026-01-01',
  },
});
await task;
assert.equal(fields.get('#reviewText').value, 'A draft typed before selecting a film.');
assert.equal(ratings.length, 0, 'film lookup preserves user-selected rating and text');
assert.equal(applied[0].id, 11);
c.contentTouched = false;
task = context.chooseReviewMovie(11);
pending.shift().resolve({
  ownReview: { body: 'The saved review.', rating: 9, spoiler: true, watched: '2026-01-01' },
});
await task;
assert.equal(fields.get('#reviewText').value, 'The saved review.');
assert.equal(ratings.at(-1), 9);
const slow = context.chooseReviewMovie(11),
  fast = context.chooseReviewMovie(22);
pending[1].resolve({ ownReview: null });
await fast;
pending[0].resolve({ ownReview: { body: 'Wrong film review.', rating: 1 } });
await slow;
assert.equal(applied.at(-1).id, 22, 'late lookup cannot replace the new selected film');
assert.equal(fields.get('#reviewText').value, '');
pending = [];
task = context.chooseReviewMovie(11);
c.form.isConnected = false;
pending
  .shift()
  .resolve({ ownReview: { body: 'A detached form must remain untouched.', rating: 1 } });
const before = applied.length;
await task;
assert.equal(applied.length, before);
assert.equal(
  JSON.stringify(
    context.reviewComposerArtwork({
      art: { poster: '/p.jpg', backdrop: '/b.jpg' },
      baseArt: { poster: '/p.jpg', backdrop: '/b.jpg' },
    }),
  ),
  '{}',
  'unchanged existing images need no new unlock',
);
assert.equal(
  JSON.stringify(
    context.reviewComposerArtwork({
      art: { poster: '/p.jpg', backdrop: null },
      baseArt: { poster: '/p.jpg', backdrop: '/b.jpg' },
    }),
  ),
  '{"backdrop":null}',
  'restoring a cover sends only that change',
);
console.log(
  'PASS: film selection preserves typed drafts, loads untouched saved reviews, ignores stale/detached responses and only submits artwork changes.',
);
