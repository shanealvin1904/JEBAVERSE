import {
  sqliteTable,
  text,
  integer,
  primaryKey,
  uniqueIndex,
  index,
} from 'drizzle-orm/sqlite-core';
export const profiles = sqliteTable('profiles', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  character: text('character').notNull().default('batman'),
  bio: text('bio').notNull().default(''),
  appearance: text('appearance').notNull().default('{}'),
  collection: text('collection').notNull().default('{}'),
  onboarded: integer('onboarded').notNull().default(0),
  rewardTheme: text('reward_theme').notNull().default('mint'),
  createdAt: text('created_at').notNull().default(''),
  lastSeen: text('last_seen').notNull().default(''),
});
export const posts = sqliteTable(
  'posts',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    film: text('film').notNull(),
    movieId: integer('movie_id'),
    filmYear: text('film_year').notNull().default(''),
    posterPath: text('poster_path'),
    reviewPosterPath: text('review_poster_path'),
    reviewBackdropPath: text('review_backdrop_path'),
    watched: text('watched').notNull().default(''),
    edited: text('edited').notNull().default(''),
    body: text('body').notNull(),
    rating: integer('rating').notNull(),
    spoiler: integer('spoiler').notNull().default(0),
    created: text('created').notNull(),
  },
  (t) => [
    uniqueIndex('review_user_movie').on(t.userId, t.movieId),
    index('reviews_movie_created').on(t.movieId, t.created),
    index('reviews_created').on(t.created),
  ],
);
export const comments = sqliteTable(
  'comments',
  {
    id: text('id').primaryKey(),
    postId: text('post_id').notNull(),
    userId: text('user_id').notNull(),
    body: text('body').notNull(),
    created: text('created').notNull(),
  },
  (t) => [index('comments_post_created').on(t.postId, t.created)],
);
export const likes = sqliteTable(
  'likes',
  { postId: text('post_id').notNull(), userId: text('user_id').notNull() },
  (t) => [primaryKey({ columns: [t.postId, t.userId] })],
);

export const previewCache = sqliteTable('preview_cache', {
  cacheKey: text('cache_key').primaryKey(),
  payload: text('payload').notNull(),
  expires: integer('expires').notNull(),
});

export const rewardEvents = sqliteTable(
  'reward_events',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    kind: text('kind').notNull(),
    character: text('character').notNull(),
    entityKey: text('entity_key').notNull(),
    dedupeKey: text('dedupe_key').notNull(),
    xp: integer('xp').notNull().default(0),
    status: text('status').notNull().default('pending'),
    meta: text('meta').notNull().default('{}'),
    created: text('created').notNull(),
  },
  (t) => [
    uniqueIndex('reward_user_entity').on(t.userId, t.kind, t.entityKey),
    uniqueIndex('reward_user_dedupe').on(t.userId, t.dedupeKey),
  ],
);

export const accountVisits = sqliteTable(
  'account_visits',
  {
    userId: text('user_id').notNull(),
    day: text('day').notNull(),
    created: text('created').notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.day] })],
);
export const storyChapters = sqliteTable(
  'story_chapters',
  {
    userId: text('user_id').notNull(),
    character: text('character').notNull(),
    day: text('day').notNull(),
    chapter: integer('chapter').notNull(),
    streak: integer('streak').notNull(),
    missed: integer('missed').notNull().default(0),
    baseTension: integer('base_tension').notNull().default(0),
    tension: integer('tension').notNull().default(0),
    choice: integer('choice').notNull().default(-1),
    completed: integer('completed').notNull().default(0),
    closed: integer('closed').notNull().default(0),
    created: text('created').notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.character, t.day] })],
);
export const characterRewards = sqliteTable(
  'character_rewards',
  {
    userId: text('user_id').notNull(),
    rewardId: text('reward_id').notNull(),
    character: text('character').notNull(),
    created: text('created').notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.rewardId] })],
);

export const accountCredentials = sqliteTable(
  'account_credentials',
  {
    userId: text('user_id').primaryKey(),
    email: text('email').notNull(),
    username: text('username').notNull(),
    passwordHash: text('password_hash').notNull(),
    recoveryHash: text('recovery_hash').notNull(),
    emailVerified: integer('email_verified').notNull().default(0),
    created: text('created').notNull(),
  },
  (t) => [
    uniqueIndex('account_email_unique').on(t.email),
    uniqueIndex('account_username_unique').on(t.username),
  ],
);
export const accountSessions = sqliteTable('account_sessions', {
  method: text('method').notNull().default('password'),
  tokenHash: text('token_hash').primaryKey(),
  userId: text('user_id').notNull(),
  expires: integer('expires').notNull(),
  created: text('created').notNull(),
});
export const authLimits = sqliteTable('auth_limits', {
  key: text('key').primaryKey(),
  count: integer('count').notNull().default(0),
  expires: integer('expires').notNull(),
});

export const accountDevices = sqliteTable('account_devices', {
  tokenHash: text('token_hash').primaryKey(),
  userId: text('user_id').notNull(),
  pinHash: text('pin_hash').notNull(),
  expires: integer('expires').notNull(),
  attempts: integer('attempts').notNull().default(0),
  created: text('created').notNull(),
});
export const storyReaders = sqliteTable(
  'story_readers',
  {
    userId: text('user_id').notNull(),
    character: text('character').notNull(),
    epilogueRead: integer('epilogue_read').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.userId, t.character] })],
);

export const characterVisits = sqliteTable(
  'character_visits',
  {
    userId: text('user_id').notNull(),
    character: text('character').notNull(),
    day: text('day').notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.character, t.day] })],
);

export const follows = sqliteTable(
  'follows',
  {
    followerId: text('follower_id').notNull(),
    followedId: text('followed_id').notNull(),
    created: text('created').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.followerId, t.followedId] }),
    index('followers_by_member').on(t.followedId),
  ],
);
export const filmArtPreferences = sqliteTable(
  'film_art_preferences',
  {
    userId: text('user_id').notNull(),
    movieId: integer('movie_id').notNull(),
    posterPath: text('poster_path'),
    backdropPath: text('backdrop_path'),
    updated: text('updated').notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.movieId] })],
);

export const profileMedia = sqliteTable(
  'profile_media',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    kind: text('kind').notNull(),
    objectKey: text('object_key').notNull(),
    mime: text('mime').notNull(),
    size: integer('size').notNull(),
    created: text('created').notNull(),
  },
  (t) => [uniqueIndex('profile_media_user_kind').on(t.userId, t.kind)],
);

export const reviewSaves = sqliteTable(
  'review_saves',
  {
    userId: text('user_id').notNull(),
    postId: text('post_id').notNull(),
    created: text('created').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.postId] }),
    index('review_saves_by_user').on(t.userId, t.created),
    index('review_saves_by_post').on(t.postId),
  ],
);

export const accountEmailTokens = sqliteTable(
  'account_email_tokens',
  {
    tokenHash: text('token_hash').primaryKey(),
    userId: text('user_id').notNull(),
    purpose: text('purpose').notNull(),
    email: text('email').notNull(),
    credentialSnapshot: text('credential_snapshot').notNull(),
    expires: integer('expires').notNull(),
    created: integer('created').notNull(),
  },
  (t) => [
    index('email_tokens_by_user').on(t.userId, t.purpose),
    index('email_tokens_by_expiry').on(t.expires),
  ],
);
