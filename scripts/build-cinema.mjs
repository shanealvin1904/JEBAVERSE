import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { transform } from 'esbuild';
import { cinemaEntries } from '../cinema.config.mjs';
import { generateProfileLook } from './generate-profile-look.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const source = path.join(root, 'src/cinema');
const output = path.join(root, 'public/cinema');
const generated = path.join(output, 'generated');
const digest = (content) => createHash('sha256').update(content).digest('hex').slice(0, 12);
let pending;

async function build() {
  await generateProfileLook();
  await fs.mkdir(generated, { recursive: true });
  const manifest = {};
  const shared = await transform(
    await fs.readFile(path.join(root, 'lib/collection-data.ts'), 'utf8'),
    {
      loader: 'ts',
      format: 'iife',
      globalName: 'JebaCollection',
      target: 'es2022',
    },
  );
  async function script(names, label, prefix = '') {
    if (!names.length) return null;
    const inputs = await Promise.all(
      names.map((name) => fs.readFile(path.join(source, 'scripts', name), 'utf8')),
    );
    // Classic globals are intentional: the current UI's handlers share these bindings.
    const result = await transform(
      prefix + inputs.map((code, i) => `\n/* ${names[i]} */\n${code}\n;`).join('\n'),
      {
        loader: 'js',
        target: 'es2022',
        minifyWhitespace: true,
        minifySyntax: true,
        minifyIdentifiers: false,
        legalComments: 'eof',
        sourcemap: 'external',
        sourcefile: label + '.js',
      },
    );
    const file = label + '.' + digest(result.code) + '.js';
    await fs.writeFile(
      path.join(generated, file),
      result.code + '\n//# sourceMappingURL=' + file + '.map\n',
    );
    await fs.writeFile(path.join(generated, file + '.map'), result.map);
    return {
      file: 'generated/' + file,
      bytes: Buffer.byteLength(result.code),
      sourceBytes: inputs.reduce((sum, value) => sum + Buffer.byteLength(value), 0),
    };
  }
  for (const [name, entry] of Object.entries(cinemaEntries)) {
    const styles = await Promise.all(
      entry.styles.map((file) => fs.readFile(path.join(source, 'styles', file), 'utf8')),
    );
    const css = styles
      .join('\n')
      .replace(
        /url\((['"]?)(?!https?:|data:|\/|#)([^'"\)]+)\1\)/g,
        (_, quote, url) => `url('../${url}')`,
      );
    const style = await transform(css, {
      loader: 'css',
      minify: true,
      sourcemap: 'external',
      sourcefile: name + '.css',
    });
    const cssFile = name + '.' + digest(style.code) + '.css';
    await fs.writeFile(
      path.join(generated, cssFile),
      style.code + '\n/*# sourceMappingURL=' + cssFile + '.map */\n',
    );
    await fs.writeFile(path.join(generated, cssFile + '.map'), style.map);
    const head = await script(entry.head, name + '-guard');
    const application = await script(
      entry.scripts,
      name,
      name === 'index' ? shared.code + '\n;' : '',
    );
    let html = await fs.readFile(path.join(source, 'pages', entry.template), 'utf8');
    html = html
      .replace('<!-- cinema:styles -->', `<link rel="stylesheet" href="generated/${cssFile}">`)
      .replace('<!-- cinema:head -->', head ? `<script src="${head.file}"></script>` : '')
      .replace(
        '<!-- cinema:scripts -->',
        application ? `<script src="${application.file}"></script>` : '',
      );
    await fs.writeFile(path.join(output, entry.template), html);
    manifest[name] = {
      html: entry.template,
      css: {
        file: 'generated/' + cssFile,
        bytes: Buffer.byteLength(style.code),
        sourceBytes: Buffer.byteLength(styles.join('\n')),
      },
      head,
      script: application,
    };
  }
  await fs.writeFile(
    path.join(generated, 'manifest.json'),
    JSON.stringify(manifest, null, 2) + '\n',
  );
  const keep = new Set(['manifest.json']);
  for (const entry of Object.values(manifest))
    for (const asset of [entry.css, entry.head, entry.script])
      if (asset) {
        keep.add(path.basename(asset.file));
        keep.add(path.basename(asset.file) + '.map');
      }
  for (const file of await fs.readdir(generated))
    if (!keep.has(file)) await fs.unlink(path.join(generated, file));
  return manifest;
}

export function buildCinema() {
  if (!pending)
    pending = build().finally(() => {
      pending = null;
    });
  return pending;
}

export function cinemaAssets() {
  return {
    name: 'jebaverse-cinema-assets',
    configureServer(server) {
      let timer;
      server.watcher.add([
        source,
        path.join(root, 'lib/collection-data.ts'),
        path.join(output, 'profile-look.json'),
      ]);
      const changed = (file) => {
        if (
          !file.startsWith(source + path.sep) &&
          file !== path.join(root, 'lib/collection-data.ts') &&
          file !== path.join(output, 'profile-look.json')
        )
          return;
        if (file.endsWith(path.join('scripts', 'profile-look.js'))) return;
        clearTimeout(timer);
        timer = setTimeout(
          () =>
            buildCinema()
              .then(() => server.ws.send({ type: 'full-reload' }))
              .catch((error) => server.config.logger.error(error.message)),
          80,
        );
      };
      server.watcher.on('change', changed).on('add', changed).on('unlink', changed);
      server.httpServer?.once('close', () => {
        clearTimeout(timer);
        server.watcher.off('change', changed).off('add', changed).off('unlink', changed);
      });
    },
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = await buildCinema();
  for (const [name, entry] of Object.entries(result))
    console.log(
      `${name}: ${Number(!!entry.head) + Number(!!entry.script)} scripts + 1 stylesheet; ${Math.round((entry.css.bytes + (entry.head?.bytes || 0) + (entry.script?.bytes || 0)) / 1024)} KiB before gzip`,
    );
}
