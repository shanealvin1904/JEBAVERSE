import { ARCS, FEATURE_STAGES, EARNED_FEATURES } from '../data/cinematic-arcs';
export async function developmentFor(
  db: any,
  uid: string,
  character: string,
  vault: { characterXP: number; closedChapters: number },
) {
  const arc = ARCS[character];
  const choices = await db
    .prepare(
      'SELECT COALESCE(SUM(CASE WHEN choice=0 THEN 1 ELSE 0 END),0) a,COALESCE(SUM(CASE WHEN choice=1 THEN 1 ELSE 0 END),0) b FROM story_chapters WHERE user_id=? AND character=?',
    )
    .bind(uid, character)
    .first();
  const actions =
    (
      await db
        .prepare(
          "SELECT kind,COUNT(*) n FROM reward_events WHERE user_id=? AND character=? AND status='earned' AND kind IN ('log','review','collection') GROUP BY kind",
        )
        .bind(uid, character)
        .all()
    ).results || [];
  const count = (kind: string) => Number(actions.find((row: any) => row.kind === kind)?.n || 0),
    a = Number(choices?.a) || 0,
    b = Number(choices?.b) || 0,
    done = vault.closedChapters;
  let index = 0;
  for (let i = 1; i < FEATURE_STAGES.length; i++)
    if (vault.characterXP >= FEATURE_STAGES[i].xp && done >= FEATURE_STAGES[i].chapters) index = i;
  const next = FEATURE_STAGES[index + 1],
    previous = FEATURE_STAGES[index];
  const fraction = next
    ? (Math.min(1, Math.max(0, (vault.characterXP - previous.xp) / (next.xp - previous.xp))) +
        Math.min(
          1,
          Math.max(0, (done - previous.chapters) / (next.chapters - previous.chapters)),
        )) /
      2
    : 1;
  const weights: Record<string, number[]> = {
    batman: [b * 8 + count('review') * 5, a * 4 + done * 7, a * 8 + count('collection') * 5],
    'spider-man': [a * 8 + count('review') * 5, b * 7 + done * 6, a * 6 + count('collection') * 5],
    'darth-vader': [
      a * 8 + done * 5,
      count('log') * 7 + count('review') * 5,
      b * 9 + count('collection') * 4,
    ],
    'iron-man': [b * 8 + count('collection') * 6, a * 8 + done * 5, a * 5 + count('review') * 6],
    'harry-potter': [
      count('log') * 7 + done * 5,
      a * 8 + count('review') * 5,
      b * 8 + count('collection') * 5,
    ],
    joker: [
      a * 8 + count('review') * 5,
      count('log') * 7 + done * 5,
      b * 8 + count('collection') * 6,
    ],
  };
  return {
    artwork: {
      poster: { unlocked: index >= 1, stage: 2, xp: 40, chapters: 1 },
      backdrop: { unlocked: index >= 2, stage: 3, xp: 150, chapters: 3 },
    },
    rank: index + 1,
    rankName: arc.ranks[index],
    stages: FEATURE_STAGES.map((s, i) => ({
      ...s,
      rank: i + 1,
      name: arc.ranks[i],
      reached: index >= i,
    })),
    nextRank: next
      ? {
          name: arc.ranks[index + 1],
          xp: next.xp,
          chapters: next.chapters,
          xpRemaining: Math.max(0, next.xp - vault.characterXP),
          chaptersRemaining: Math.max(0, next.chapters - done),
        }
      : null,
    percent: Math.round(Math.max(0, Math.min(1, fraction)) * 100),
    paths: arc.paths,
    choices: [a, b],
    traits: arc.traits.map((t: string[], i: number) => ({
      name: t[0],
      hint: t[1],
      value: Math.min(100, 10 + (weights[character]?.[i] || 0)),
    })),
    features: EARNED_FEATURES.map((f) => ({
      ...f,
      unlocked: index + 1 >= f.stage,
      requiredXP: FEATURE_STAGES[f.stage - 1].xp,
      requiredChapters: FEATURE_STAGES[f.stage - 1].chapters,
    })),
    arc: { title: arc.title, logline: arc.logline, cast: arc.cast },
    note: 'Traits grow through your saved choices and verified cinema activity. Each character keeps a separate path.',
  };
}
