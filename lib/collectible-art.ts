import { ARCS } from '../data/cinematic-arcs';
import { WORLDS } from '../data/story-worlds';
const xml = (value: string) =>
  String(value).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]!,
  );
export const emblems: Record<string, string> = {
  batman:
    '<path d="M-230-35-130-10-90-65-45-20-35-90 0-55 35-90 45-20 90-65 130-10 230-35 150 40 90 25 40 75 0 42-40 75-90 25-150 40Z"/>',
  'spider-man':
    '<circle r="165" fill="none" stroke="currentColor" stroke-width="2"/><g fill="none" stroke="currentColor" stroke-width="2"><path d="M0-165V165M-165 0H165M-118-118 118 118M118-118-118 118"/><path d="M-115-115Q0-35 115-115M-165 0Q-35 0-115 115M0 165Q0 35 115 115M165 0Q35 0 115-115"/></g><ellipse rx="17" ry="37"/><circle cy="-46" r="14"/><g fill="none" stroke="currentColor" stroke-width="8"><path d="m-8-30-50-40-28-45m78 85 50-40 28-45M-10-10-65-25-100-70m110 60 55-15 35-45M-10 10-65 25-95 75m105-65 55 15 30 50M-8 30-48 70-50 130m58-100 40 40 2 60"/></g>',
  'darth-vader':
    '<path d="M-95 115-155 70-98-100-45-145H45L98-100 155 70 95 115 0 150Z" fill="none" stroke="currentColor" stroke-width="7"/><path d="M-10-120V-5L-95 35-65-85ZM10-120V-5L95 35 65-85Z" opacity=".4"/><path d="M-85 60-25 25-25 65ZM85 60 25 25 25 65ZM0 30-35 100H35Z"/><path d="M-95 105H95M-10 60V92M10 60V92" fill="none" stroke="currentColor" stroke-width="5"/>',
  'iron-man':
    '<circle r="155" fill="none" stroke="currentColor" stroke-width="4"/><circle r="130" fill="none" stroke="currentColor" stroke-width="20" stroke-dasharray="9 20"/><circle r="105" fill="none" stroke="currentColor" stroke-width="2"/><path d="M0 83-83-61H83Z"/><path d="M0 50-50-38H50Z" fill="#122131"/>',
  'harry-potter':
    '<path d="M25-170-90 20H-10L-25 170 105-35H25L75-170Z"/><g fill="none" stroke="currentColor" stroke-width="5"><circle cx="-100" cy="25" r="57"/><circle cx="100" cy="25" r="57"/><path d="M-43 25Q0-10 43 25"/></g>',
  joker:
    '<g transform="rotate(-13)"><rect x="-100" y="-160" width="200" height="320" rx="18" fill="none" stroke="currentColor" stroke-width="5"/><path d="M0-80 55 0 0 80-55 0Z"/><path d="M-55 85Q0 135 55 85" fill="none" stroke="currentColor" stroke-width="6"/><path d="m-66-120 12 20 12-20m80 240 12-20 12 20" fill="none" stroke="currentColor" stroke-width="4"/></g>',
};
export function collectibleSVG(reward: any, name: string, uid: string) {
  const w = WORLDS[reward.character],
    color = w.accent;
  let seed = 0;
  for (const c of uid + reward.id) seed = (Math.imul(seed, 31) + c.charCodeAt(0)) >>> 0;
  const serial = seed.toString(16).toUpperCase().padStart(8, '0'),
    dawn = reward.id.endsWith('-dawn') || reward.path === 1,
    isRelic = reward.kind === 'relic',
    isBadge = reward.kind === 'badge',
    isComic = reward.kind === 'comic';
  const skyline = Array.from({ length: 19 }, (_, i) => {
    const h = 65 + ((i * 47 + seed) % 130);
    return '<rect x="' + i * 50 + '" y="' + (940 - h) + '" width="37" height="' + h + '"/>';
  }).join('');
  const rain = Array.from(
    { length: 35 },
    (_, i) =>
      '<path d="M' + ((i * 113 + seed) % 900) + ' ' + (120 + ((i * 61) % 730)) + 'l-15 40"/>',
  ).join('');
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1200" viewBox="0 0 900 1200" role="img" aria-label="' +
    xml(reward.name) +
    '"><defs><radialGradient id="halo"><stop stop-color="' +
    color +
    '" stop-opacity=".34"/><stop offset="1" stop-color="#080f1e" stop-opacity="0"/></radialGradient><linearGradient id="bg" x2="1" y2="1"><stop stop-color="#131d2c"/><stop offset="1" stop-color="#040912"/></linearGradient><linearGradient id="beam" x2="0" y2="1"><stop stop-color="' +
    color +
    '" stop-opacity="0"/><stop offset="1" stop-color="' +
    color +
    '" stop-opacity=".15"/></linearGradient></defs><rect width="900" height="1200" fill="url(#bg)"/><circle cx="' +
    (dawn ? 640 : 420) +
    '" cy="' +
    (dawn ? 400 : 500) +
    '" r="550" fill="url(#halo)"/><path d="M180 940 450 150 720 940Z" fill="url(#beam)"/><g fill="none" stroke="' +
    color +
    '" opacity=".09">' +
    rain +
    '<circle cx="450" cy="510" r="285"/><circle cx="450" cy="510" r="245" stroke-dasharray="3 13"/></g><rect x="38" y="38" width="824" height="1124" rx="10" fill="none" stroke="' +
    color +
    '" stroke-opacity=".35"/><path d="M38 170V38H170M730 38H862V170M862 1030V1162H730M170 1162H38V1030" fill="none" stroke="' +
    color +
    '" stroke-width="2"/><g font-family="Arial,sans-serif" fill="' +
    color +
    '"><text x="76" y="100" font-size="17" letter-spacing="6">JEBAVERSE / CHARACTER VAULT</text><text x="76" y="133" font-size="10" letter-spacing="4" opacity=".7">' +
    xml(
      reward.decisions
        ? ARCS[reward.character].paths[reward.path].toUpperCase() + ' CUT'
        : reward.kind.toUpperCase(),
    ) +
    ' · PERSONAL EDITION ' +
    serial +
    '</text></g><g transform="translate(450 510) ' +
    (isBadge ? 'scale(.85)' : '') +
    '" fill="' +
    color +
    '" color="' +
    color +
    '">' +
    (isRelic
      ? '<rect x="-240" y="-235" width="480" height="470" rx="20" fill="none" stroke="currentColor" stroke-opacity=".5" stroke-width="2"/><path d="M-210-205h120m-120 20h60m240 360h120m-60 20h60" fill="none" stroke="currentColor" stroke-width="3"/>'
      : '') +
    (isComic
      ? '<path d="M-340-280h220l-45 65h-175Z" fill="currentColor"/><text x="-322" y="-240" fill="#07101b" font-family="Arial" font-weight="bold" font-size="22">ISSUE 01</text><path d="m-345 220 690-440m-690 485 690-440" stroke="currentColor" stroke-opacity=".2" stroke-width="12"/>'
      : '') +
    emblems[reward.character] +
    (isBadge
      ? '<circle r="210" fill="none" stroke="currentColor" stroke-width="5"/><circle r="225" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="3 12"/><path d="m-110 180-15 135 125-50 125 50-15-135" fill="none" stroke="currentColor" stroke-width="3"/>'
      : '') +
    (isComic
      ? '<path d="M-300-280h210l-40 50h-170Z" fill="currentColor"/><text x="-280" y="-248" fill="#07101b" font-family="Arial" font-size="19">ISSUE 01</text><path d="m-350 230 700-460m-700 500 700-460" stroke="currentColor" stroke-opacity=".18" stroke-width="10"/>'
      : '') +
    '</g><g fill="' +
    color +
    '" opacity=".12">' +
    skyline +
    '</g><path d="M76 944H824" stroke="' +
    color +
    '" stroke-opacity=".6"/><g font-family="Arial,sans-serif"><text x="76" y="990" fill="' +
    color +
    '" font-size="12" letter-spacing="5">' +
    xml(w.name.toUpperCase()) +
    '</text><text x="76" y="1040" fill="#f1f5ed" font-size="' +
    (reward.name.length > 28 ? 27 : 35) +
    '" letter-spacing="-1">' +
    xml(reward.name) +
    '</text><text x="76" y="1080" fill="#b5c7cf" font-size="14">Earned by ' +
    xml(name.slice(0, 40)) +
    ' · Your story. Your collection.</text><text x="76" y="1122" fill="#67818f" font-size="9" letter-spacing="3">ORIGINAL FAN ART · DIGITAL KEEPSAKE · NOT FOR SALE</text></g></svg>'
  );
}
