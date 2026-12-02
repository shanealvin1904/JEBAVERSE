import { parse, tokenizer } from 'acorn';

const tokenCache = new Map();
function tokens(source) {
  if (!tokenCache.has(source)) {
    const result = [];
    for (const token of tokenizer(source, {
      ecmaVersion: 'latest',
      allowAwaitOutsideFunction: true,
    })) {
      result.push({ ...token, signature: JSON.stringify([token.type.label, token.value]) });
    }
    tokenCache.set(source, result);
  }
  return tokenCache.get(source);
}

/** Locate a JavaScript token sequence, independent of whitespace, comments and quote style. */
export function scriptOffset(source, snippet, start = 0) {
  const wanted = tokens(snippet);
  if (!wanted.length) return source.indexOf(snippet, start);
  const input = tokens(source);
  for (let i = 0; i <= input.length - wanted.length; i++) {
    if (input[i].start < start) continue;
    if (wanted.every((token, j) => token.signature === input[i + j].signature))
      return input[i].start;
  }
  return -1;
}

/** Extract a complete named declaration instead of relying on its physical line count. */
export function functionSource(source, name) {
  const program = parse(source, { ecmaVersion: 'latest', sourceType: 'script' });
  const node = program.body.find(
    (item) => item.type === 'FunctionDeclaration' && item.id?.name === name,
  );
  if (!node) throw new Error('Missing script function: ' + name);
  return source.slice(node.start, node.end);
}
