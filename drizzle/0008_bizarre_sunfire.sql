CREATE TABLE `film_art_preferences` (
	`user_id` text NOT NULL,
	`movie_id` integer NOT NULL,
	`poster_path` text,
	`backdrop_path` text,
	`updated` text NOT NULL,
	PRIMARY KEY(`user_id`, `movie_id`)
);
--> statement-breakpoint
CREATE TABLE `follows` (
	`follower_id` text NOT NULL,
	`followed_id` text NOT NULL,
	`created` text NOT NULL,
	PRIMARY KEY(`follower_id`, `followed_id`)
);
--> statement-breakpoint
ALTER TABLE `posts` ADD `movie_id` integer;--> statement-breakpoint
ALTER TABLE `posts` ADD `film_year` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `posts` ADD `poster_path` text;--> statement-breakpoint
ALTER TABLE `posts` ADD `watched` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `posts` ADD `edited` text DEFAULT '' NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `review_user_movie` ON `posts` (`user_id`,`movie_id`);