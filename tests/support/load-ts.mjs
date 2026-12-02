import { createRequire } from 'node:module';
const nativeRequire = createRequire(import.meta.url);
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';
export function tsLoader(overrides = {}) {
  const cache = new Map();
  function load(file) {
    file = path.resolve(file);
    if (!path.extname(file)) file += '.ts';
    if (cache.has(file)) return cache.get(file).exports;
    if (file.endsWith('.json')) return JSON.parse(fs.readFileSync(file, 'utf8'));
    const module = { exports: {} };
    cache.set(file, module);
    const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    }).outputText;
    const context = {
      module,
      exports: module.exports,
      require: (id) => {
        if (['node:crypto', 'node:buffer'].includes(id)) return nativeRequire(id);
        if (!id.startsWith('.')) throw Error('Unexpected import ' + id);
        return load(path.resolve(path.dirname(file), id));
      },
      crypto,
      TextEncoder,
      TextDecoder,
      Uint8Array,
      AbortSignal,
      Request,
      Response,
      Headers,
      URL,
      URLSearchParams,
      fetch: async () => {
        throw Error('Unexpected network');
      },
      ...overrides,
    };
    vm.runInNewContext(code, context, { filename: file });
    return module.exports;
  }
  return load;
}
