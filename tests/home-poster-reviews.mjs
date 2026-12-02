import { scriptOffset, functionSource } from './support/script-source.mjs';
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const source = fs.readFileSync('src/cinema/scripts/social.js', 'utf8');
const esc = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char],
  );
const context = {
  window: { profileAvatarURL: () => null },
  esc,
  encodeURIComponent,
  Number,
  String,
  Boolean,
  artImage: (path, size) => (path ? 'https://image.tmdb.org/t/p/' + size + path : ''),
  jsValue: (value) => esc(JSON.stringify(String(value))),
  stars: (value) =>
    '<span class="rating-stars" aria-label="' + value / 2 + ' out of 5 stars">stars</span>',
};
vm.createContext(context);
vm.runInContext(
  source.slice(
    scriptOffset(source, 'function homePosterReviewCard('),
    scriptOffset(source, 'function socialReviewCard('),
  ),
  context,
);
const post = {
  id: 'review-123',
  user_id: 'member-1',
  film: 'A film <title>',
  name: 'Maya <script>',
  movie_id: 414906,
  rating: 9,
  poster_path: '/original.jpg',
  review_poster_path: '/custom.jpg',
  body: 'A secret ending <spoiler>',
  spoiler: 1,
  character: 'batman',
};
let html = context.homePosterReviewCard(post);
assert.ok(html.includes('/w500/custom.jpg'), 'review artwork wins over the default film poster');
assert.ok(html.includes('4.5 out of 5 stars'));
assert.ok(html.includes('Contains spoilers.'));
assert.ok(!html.includes('A secret ending'), 'spoilers stay hidden in the activity preview');
assert.ok(!html.includes('<script>'));
assert.ok(html.includes('Maya &lt;script&gt;'));
assert.ok(html.includes('#review/review-123'));
assert.ok(html.includes('#member/member-1'));
html = context.homePosterReviewCard({
  ...post,
  spoiler: 0,
  body: 'A public <thought>',
  movie_id: null,
  poster_path: null,
  review_poster_path: null,
  character: 'unexpected',
});
assert.ok(html.includes('A public &lt;thought&gt;'));
assert.ok(
  !html.includes('#film/0'),
  'older reviews with no movie ID never link to an invalid film',
);
assert.ok(html.includes('home-review-fallback'));
assert.ok(html.includes('avatars/batman.svg'));
assert.ok(!html.includes('undefined'));
console.log(
  'PASS: poster activity preserves custom artwork, ratings, safe text, hidden spoilers and legacy review links.',
);
const attributes = {},
  button = {
    dataset: { reviewLike: 'review-123' },
    isConnected: true,
    setAttribute: (key, value) => (attributes[key] = value),
  };
Object.assign(context, {
  account: { id: 'viewer' },
  reviewStore: new Map([['review-123', { name: 'Maya Lens', likes: 0, liked: false }]]),
  document: { querySelectorAll: () => [button] },
  api: async () => ({ ok: true }),
  report: (error) => {
    throw error;
  },
});
vm.runInContext(
  source.slice(
    scriptOffset(source, 'async function likeReview('),
    scriptOffset(source, 'async function followReviewer('),
  ),
  context,
);
await context.likeReview('review-123', true, button);
assert.equal(attributes['aria-label'], 'Unlike review by Maya Lens');
assert.equal(attributes['aria-pressed'], 'true');
assert.ok(button.innerHTML.includes('1'));
assert.equal(button.disabled, false);
await context.likeReview('review-123', false, button);
assert.equal(attributes['aria-label'], 'Like review by Maya Lens');
assert.equal(attributes['aria-pressed'], 'false');
assert.ok(button.innerHTML.includes('0'));
console.log(
  'PASS: review reactions retain their author label and update counts, pressed state and follow-up action.',
);
