import { ARCS } from '../data/cinematic-arcs';
import { WORLDS, EPILOGUES } from '../data/story-worlds';
import { emblems } from './collectible-art';
const xml = (s: string) =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]!,
  );
const lines = (text: string, width = 82) => {
  const out: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    if ((line + ' ' + word).length > width) {
      out.push(line);
      line = word;
    } else line += (line ? ' ' : '') + word;
  }
  if (line) out.push(line);
  return out;
};
export async function comicEdition(db: any, uid: string, reward: any) {
  const rows =
    (
      await db
        .prepare(
          'SELECT chapter,day,choice FROM story_chapters WHERE user_id=? AND character=? AND closed=1 ORDER BY day LIMIT 2',
        )
        .bind(uid, reward.character)
        .all()
    ).results || [];
  if (rows.length < 2) return null;
  const world = WORLDS[reward.character],
    opening = EPILOGUES[reward.character];
  const episodes = rows.map((row: any) => ({
    row,
    episode: world.episodes[(row.chapter - 1) % world.episodes.length],
  }));
  const path = rows.map((row: any) => ARCS[reward.character].paths[row.choice]).join(' / ');
  const pages = [
    {
      title: 'Epilogue · The echo',
      caption: opening.caption,
      panels: [
        opening.text,
        'Before this ending, there were two decisions. This is the version you chose.',
      ],
    },
    ...episodes.map(({ row, episode }: any, i: number) => ({
      title: 'Chapter ' + row.chapter + ' · ' + episode[0],
      caption: 'Your choice: ' + episode[row.choice === 0 ? 2 : 4],
      panels: [
        episode[1]
          .replaceAll('{place}', world.locations[i])
          .replaceAll('{artifact}', world.artifact),
        episode[row.choice === 0 ? 3 : 5],
      ],
    })),
    {
      title: 'The story you set in motion',
      caption: path,
      panels: [
        ARCS[reward.character].echoes[rows[1].choice],
        ARCS[reward.character].chapters[(rows[1].chapter - 1) % 8].hook,
      ],
    },
  ];
  return {
    title: reward.name,
    character: reward.character,
    path,
    pages,
    choices: rows.map((r: any) => ({ chapter: r.chapter, choice: r.choice, day: r.day })),
    note: 'Original JEBAVERSE fan comic. Inspired by your character path; not an official studio or publisher release.',
  };
}
export function comicPageSVG(edition: any, page: number, name: string) {
  const w = WORLDS[edition.character],
    p = edition.pages[page],
    color = w.accent;
  const city = (y: number, seed: number) =>
    Array.from({ length: 15 }, (_, i) => {
      const h = 60 + ((i * 43 + seed) % 150);
      return `<rect x="${40 + i * 56}" y="${y - h}" width="42" height="${h}"/>`;
    }).join('');
  const caption = (text: string, y: number) =>
    lines(text)
      .map(
        (line, i) =>
          `<text x="75" y="${y + i * 20}" font-size="16" fill="#e4eee9">${xml(line)}</text>`,
      )
      .join('');
  const panels = p.panels
    .map((text: string, i: number) => {
      const top = 190 + i * 440;
      return `<g><rect x="45" y="${top}" width="810" height="410" rx="8" fill="#0e1a2b" stroke="${color}" stroke-opacity=".45"/><circle cx="${i ? 620 : 280}" cy="${top + 130}" r="105" fill="${color}" opacity=".07"/><g fill="${color}" opacity=".14">${city(top + 280, page * 37 + i * 93)}</g><path d="M55 ${top + 250} 845 ${top + 50}M55 ${top + 270} 845 ${top + 70}" stroke="${color}" opacity=".1" stroke-width="5"/><g transform="translate(${i ? 640 : 260} ${top + 135}) scale(.4)" fill="${color}" color="${color}">${emblems[edition.character]}</g><rect x="60" y="${top + 290}" width="780" height="105" rx="5" fill="#050c17" opacity=".94"/>${caption(text, top + 310)}</g>`;
    })
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 1200" width="900" height="1200"><rect width="900" height="1200" fill="#050b14"/><g font-family="Arial,sans-serif"><text x="45" y="65" font-size="13" letter-spacing="4" fill="${color}">JEBAVERSE ORIGINALS / ISSUE 01</text><text x="45" y="110" font-size="27" fill="#f0f4ef">${xml(p.title)}</text><text x="45" y="150" font-size="14" fill="${color}">${xml(p.caption)}</text>${panels}<text x="45" y="1120" font-size="13" fill="${color}">YOUR EDITION · ${xml(name.slice(0, 40))} · ${xml(edition.path)}</text><text x="45" y="1152" font-size="10" fill="#8da5b5">ORIGINAL FAN COMIC · NOT AN OFFICIAL RELEASE · PAGE ${page + 1} / ${edition.pages.length}</text></g></svg>`;
}
