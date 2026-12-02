import { scriptOffset, functionSource } from './support/script-source.mjs';
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const source = fs.readFileSync('src/cinema/scripts/reference-experience.js', 'utf8'),
  start = scriptOffset(source, 'function referenceScenePaths'),
  end = scriptOffset(source, 'function referencePreloadImage');
const context = vm.createContext({});
vm.runInContext(source.slice(start, end), context);
const movie = {
  backdrop_path: '/clean.jpg',
  poster_path: '/poster.jpg',
  images: {
    backdrops: [
      { file_path: '/lettered.jpg', iso_639_1: 'en', aspect_ratio: 1.78, width: 2000 },
      { file_path: '/clean.jpg', iso_639_1: null, aspect_ratio: 1.78, width: 3840 },
      { file_path: '/still.jpg', iso_639_1: null, aspect_ratio: 1.78, width: 1920 },
      { file_path: '/portrait.jpg', iso_639_1: null, aspect_ratio: 0.67, width: 2000 },
    ],
  },
};
let paths = context.referenceScenePaths(movie, '/lettered.jpg');
assert.equal(paths.backdrop, '/clean.jpg');
assert.equal(paths.focus, '/still.jpg', 'the framed image is distinct from its surround');
paths = context.referenceScenePaths(movie, '/still.jpg');
assert.equal(paths.backdrop, '/still.jpg', 'valid text-free saved backdrops remain usable');
assert.equal(paths.focus, '/clean.jpg');
assert.equal(
  context.referenceScenePaths({ backdrop_path: '/fallback.jpg' }).focus,
  '/fallback.jpg',
);
assert.equal(context.referenceScenePaths({ poster_path: '/only.jpg' }).backdrop, '/only.jpg');
console.log(
  'PASS: text-free landscape artwork, distinct stills, valid saved preferences and graceful image fallbacks.',
);
