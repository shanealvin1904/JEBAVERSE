CREATE TABLE `reward_events` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`kind` text NOT NULL,
	`character` text NOT NULL,
	`entity_key` text NOT NULL,
	`dedupe_key` text NOT NULL,
	`xp` integer DEFAULT 0 NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`meta` text DEFAULT '{}' NOT NULL,
	`created` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `reward_user_entity` ON `reward_events` (`user_id`,`kind`,`entity_key`);--> statement-breakpoint
CREATE UNIQUE INDEX `reward_user_dedupe` ON `reward_events` (`user_id`,`dedupe_key`);--> statement-breakpoint
ALTER TABLE `profiles` ADD `onboarded` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `profiles` ADD `reward_theme` text DEFAULT 'mint' NOT NULL;