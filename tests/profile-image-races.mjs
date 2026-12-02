import { scriptOffset, functionSource } from './support/script-source.mjs';
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const source = fs.readFileSync('src/cinema/scripts/customization.js', 'utf8');
let decoded,
  shown = 0,
  revoked = 0,
  notices = [];
const fields = new Map(),
  canvas = { width: 512, height: 512, getContext: () => ({ fillRect() {}, drawImage() {} }) };
for (const id of ['cropZoom', 'cropX', 'cropY', 'saveCroppedProfileImage'])
  fields.set('#' + id, { value: id === 'cropZoom' ? '1' : '50' });
fields.set('#profileCropCanvas', canvas);
const context = {
  account: { id: 'alice' },
  dossierSequence: 1,
  dialog: { open: true, classList: { add() {} }, querySelector: (q) => fields.get(q) },
  cropEditor: null,
  Image: class {
    naturalWidth = 8000;
    naturalHeight = 6000;
    decode() {
      return new Promise((resolve) => (decoded = resolve));
    }
  },
  URL: { createObjectURL: () => 'blob:fixture', revokeObjectURL: () => revoked++ },
  toast: (m) => notices.push(m),
  show: () => {
    shown++;
    context.dossierSequence++;
  },
  document: {},
  setTimeout,
  clearTimeout,
};
vm.createContext(context);
vm.runInContext(
  source.slice(
    scriptOffset(source, 'function profileFlowCurrent('),
    scriptOffset(source, '\nconst customizationRender='),
  ),
  context,
);
const file = { name: 'phone.jpg', type: 'image/jpeg', size: 15000000 };
let pending = context.openProfileImageEditor(file, 'avatar');
context.dossierSequence++;
decoded();
await pending;
assert.equal(shown, 0);
assert.equal(revoked, 1, 'changing dialogs discards decoded photos and releases their URL');
pending = context.openProfileImageEditor(file, 'backdrop');
context.account = { id: 'bob' };
decoded();
await pending;
assert.equal(shown, 0);
assert.equal(revoked, 2, 'changing account cannot open the old crop');
pending = context.openProfileImageEditor(file, 'avatar');
context.dialog.open = false;
decoded();
await pending;
assert.equal(shown, 0);
assert.equal(revoked, 3, 'closing editor cancels decode result');
context.dialog.open = true;
pending = context.openProfileImageEditor(file, 'avatar');
decoded();
await pending;
assert.equal(shown, 1, 'a valid 48 MP/15 MB phone photo can be cropped');
assert.equal(context.cropEditor.owner, 'bob');
await context.openProfileImageEditor({ ...file, size: 21000000 }, 'avatar');
assert.match(notices.at(-1), /20 MB/);
await context.openProfileImageEditor({ ...file, type: 'text/html' }, 'avatar');
assert.match(notices.at(-1), /JPG/);
// A thumbnail must load before it can become a persisted selection.
const pickerSource = fs.readFileSync('src/cinema/scripts/profile-image-picker.js', 'utf8'),
  saveButton = {},
  error = {},
  tile = { dataset: { profileTmdbPath: '/photo.jpg' }, classList: { add() {} }, setAttribute() {} };
const c = {
  selected: '/photo.jpg',
  saving: false,
  loadedPaths: new Set(),
  failedPaths: new Set(),
  host: { contains: (b) => b === tile },
};
const image = { closest: () => tile };
const p = {
  profileImagePicker: c,
  currentProfileImagePicker: (x) => x === c,
  dialog: { querySelector: (q) => (q === '#saveTmdbProfileImage' ? saveButton : error) },
};
vm.createContext(p);
vm.runInContext(
  pickerSource.slice(
    pickerSource.indexOf('function updateProfileTMDBSaveState('),
    pickerSource.indexOf('function drawProfileTMDBImages('),
  ),
  p,
);
p.updateProfileTMDBSaveState(c);
assert.equal(saveButton.disabled, true);
p.profileTMDBImageLoaded(image);
assert.equal(saveButton.disabled, false);
p.profileTMDBImageFailed(image);
assert.equal(saveButton.disabled, true);
assert.equal(c.selected, null);
assert.equal(tile.disabled, true);
assert.match(error.textContent, /could not load/);
console.log(
  'PASS: delayed photo decode cannot replace another dialog/account, phone image bounds, released URLs and failed/unloaded thumbnails cannot be saved.',
);
// Late profile saves must not close a replacement editor.
let resolveSave,
  closes = 0,
  refreshes = 0;
const form = {
  isConnected: true,
  dataset: {},
  querySelectorAll: () => [],
  querySelector: () => ({}),
};
const profile = {
  account: { id: 'alice' },
  profileDraft: null,
  profileDraftOwner: null,
  dossierSequence: 1,
  profileBodyFromAccount: () => ({ name: 'Alice', appearance: { favorites: [] } }),
  profileAccents: { mint: '#fff' },
  profileCharacters: ['batman'],
  profileAvatarURL: () => '',
  esc: (s) => s,
  show: () => profile.dossierSequence++,
  dialog: { open: true, classList: { add() {} }, close: () => closes++ },
  document: { querySelector: () => form },
  readProfileDraft: () => profile.profileDraft,
  fillDraftFavorites() {},
  api: () => new Promise((resolve) => (resolveSave = resolve)),
  refreshOwnProfile: async () => {
    refreshes++;
  },
  render() {},
  toast() {},
};
vm.createContext(profile);
vm.runInContext(
  source.slice(
    scriptOffset(source, 'function openProfileCustomizer('),
    scriptOffset(source, 'async function fillDraftFavorites('),
  ),
  profile,
);
vm.runInContext(
  source.slice(
    scriptOffset(source, 'function profileFlowCurrent('),
    scriptOffset(source, 'function pickProfileImage('),
  ),
  profile,
);
profile.openProfileCustomizer();
pending = form.onsubmit({ preventDefault() {} });
profile.dossierSequence++;
resolveSave({ ok: true });
await pending;
assert.equal(refreshes, 1);
assert.equal(closes, 0, 'late profile save does not close a new dialog');
console.log('PASS: late profile save refreshes account data without closing a new editor.');
