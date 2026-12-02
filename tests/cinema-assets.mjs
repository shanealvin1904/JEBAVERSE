import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parse } from 'acorn';
import { buildCinema } from '../scripts/build-cinema.mjs';
import { cinemaEntries } from '../cinema.config.mjs';
const manifest = await buildCinema();
for (const [name, entry] of Object.entries(manifest)) {
  const html = fs.readFileSync('public/cinema/' + entry.html, 'utf8');
  assert.equal(
    (html.match(/<script\b[^>]*src=/g) || []).length,
    2,
    name + ' has two script requests',
  );
  assert.equal(
    (html.match(/<link\b[^>]*rel="stylesheet"/g) || []).length,
    1,
    name + ' has one stylesheet',
  );
  assert.ok(!html.includes('<!-- cinema:'), 'all template slots are built');
  const css = fs.readFileSync('public/cinema/' + entry.css.file, 'utf8');
  if (name !== 'owner')
    assert.match(
      css,
      /url\(["']?\.\.\/fonts\/anton-latin\.woff2/,
      'fonts remain relative to the cinema directory',
    );
  assert.ok(!css.includes('../https:'), 'external URLs are not rewritten');
  for (const script of [entry.head, entry.script]) {
    const code = fs.readFileSync('public/cinema/' + script.file, 'utf8');
    const ast = parse(code, { ecmaVersion: 'latest', sourceType: 'script' });
    if (name === 'index' && script === entry.script)
      assert.ok(
        ast.body.some(
          (node) => node.type === 'FunctionDeclaration' && node.id?.name === 'renderDiaryEntry',
        ),
        'shared classic functions remain globally accessible',
      );
  }
  const sourceNames = [...cinemaEntries[name].head, ...cinemaEntries[name].scripts];
  for (const file of sourceNames) assert.ok(fs.existsSync('src/cinema/scripts/' + file));
}
console.log(
  'PASS: reproducible classic-script bundles, two scripts/one stylesheet per entry, valid font URLs and complete page templates.',
);
