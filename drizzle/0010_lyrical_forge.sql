CREATE TABLE `profile_media` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`kind` text NOT NULL,
	`object_key` text NOT NULL,
	`mime` text NOT NULL,
	`size` integer NOT NULL,
	`created` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `profile_media_user_kind` ON `profile_media` (`user_id`,`kind`);--> statement-breakpoint
ALTER TABLE `posts` ADD `review_poster_path` text;--> statement-breakpoint
ALTER TABLE `posts` ADD `review_backdrop_path` text;--> statement-breakpoint
ALTER TABLE `profiles` ADD `appearance` text DEFAULT '{}' NOT NULL;