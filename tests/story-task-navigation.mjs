import { scriptOffset, functionSource } from './support/script-source.mjs';
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const source = fs.readFileSync('src/cinema/scripts/community.js', 'utf8'),
  composeCode = source.slice(
    scriptOffset(source, 'function compose(){'),
    scriptOffset(source, 'async function deletePost('),
  );
for (const route of ['journey', 'community']) {
  let rendered = 0,
    feed = 0,
    closed = 0;
  const form = {},
    fields = {
      '#postform': form,
      '#postfilm': { value: 'A film' },
      '#postbody': { value: 'A'.repeat(90) },
      '#postrating': { value: '8' },
      '#postspoiler': { checked: false },
    };
  const context = {
    account: { id: 'test' },
    films: [],
    esc: (s) => s,
    show: () => {},
    signIn: () => {},
    document: { querySelector: (s) => fields[s] },
    api: async () => ({ ok: true }),
    dialog: { close: () => closed++ },
    page: () => route,
    render: () => rendered++,
    renderCommunity: () => feed++,
    toast: () => {},
    report: (e) => {
      throw e;
    },
  };
  vm.runInNewContext(composeCode + ';compose();', context);
  await form.onsubmit({ preventDefault() {}, submitter: { disabled: false } });
  assert.equal(closed, 1);
  assert.equal(rendered, route === 'journey' ? 1 : 0);
  assert.equal(feed, route === 'community' ? 1 : 0);
}
const app = fs.readFileSync('src/cinema/scripts/app.js', 'utf8'),
  logCode = app.slice(
    scriptOffset(app, 'function openLog('),
    scriptOffset(app, 'function deleteEntry('),
  );
for (const route of ['journey', 'discover']) {
  const form = {},
    fields = {
      '#logform': form,
      '#film': { value: '0' },
      '#date': { value: '2026-11-16' },
      '#rating': { value: '4' },
      '#review': { value: 'A memory' },
      '#rewatch': { checked: false },
      '#spoiler': { checked: false },
    };
  const location = { hash: '' },
    context = {
      dialog: { dataset: {}, close() {} },
      films: [{ id: 0, title: 'Test' }],
      esc: (s) => s,
      show: () => {},
      document: { querySelector: (s) => fields[s] },
      state: { diary: [], watch: [0] },
      save: () => true,
      render: () => {},
      toast: () => {},
      page: () => route,
      crypto,
      location,
    };
  vm.runInNewContext(logCode + ';openLog();', context);
  form.onsubmit({ preventDefault() {} });
  assert.equal(location.hash, route === 'journey' ? 'journey' : 'diary');
  assert.equal(context.state.diary.length, 1);
}
console.log(
  'PASS: story reviews and diary tasks return to the story; community reviews and other diary actions retain their normal destinations.',
);
