export type CharacterReward = {
  id: string;
  character: string;
  kind: string;
  name: string;
  xp: number;
  days: number;
  tasks?: number;
  chapters?: number;
  decisions?: number;
  path?: number;
  tmdb?: number;
  color?: string;
  subtitle: string;
};
export const FILM_ART: Record<string, Array<{ id: number; title: string }>> = {
  batman: [
    { id: 414906, title: 'The Batman' },
    { id: 155, title: 'The Dark Knight' },
  ],
  'spider-man': [
    { id: 569094, title: 'Across the Spider-Verse' },
    { id: 634649, title: 'Spider-Man: No Way Home' },
  ],
  'darth-vader': [
    { id: 11, title: 'Star Wars' },
    { id: 1891, title: 'The Empire Strikes Back' },
  ],
  'iron-man': [
    { id: 1726, title: 'Iron Man' },
    { id: 10138, title: 'Iron Man 2' },
  ],
  'harry-potter': [
    { id: 671, title: 'The Philosopher’s Stone' },
    { id: 673, title: 'The Prisoner of Azkaban' },
  ],
  joker: [
    { id: 475557, title: 'Joker' },
    { id: 155, title: 'The Dark Knight' },
  ],
};
export function taskArt(character: string): CharacterReward[] {
  const films = FILM_ART[character] || [];
  return [
    ...films.map((film, i) => ({
      id: character + '-film-' + (i + 1),
      character,
      kind: 'movie-art',
      name: film.title,
      xp: 0,
      days: 0,
      tasks: i === 0 ? 3 : 7,
      tmdb: film.id,
      subtitle: 'Movie poster · Film artwork via TMDB',
    })),
    {
      id: character + '-comic',
      character,
      kind: 'comic',
      name: 'The Next Chapter · Issue 01',
      xp: 0,
      days: 0,
      tasks: 10,
      subtitle: 'Original JEBAVERSE comic-style cover',
    },
  ];
}
