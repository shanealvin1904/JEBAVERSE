import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

export async function generateProfileLook() {
  const definition = JSON.parse(
    await fs.readFile(new URL('../public/cinema/profile-look.json', import.meta.url), 'utf8'),
  );
  const target = new URL('../src/cinema/scripts/profile-look.js', import.meta.url);
  const code =
    '/* Generated from profile-look.json. */\nwindow.JebaProfileLook = ' +
    JSON.stringify(definition) +
    ';\n';
  const current = await fs.readFile(target, 'utf8').catch(() => '');
  if (current !== code) await fs.writeFile(target, code);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await generateProfileLook();
