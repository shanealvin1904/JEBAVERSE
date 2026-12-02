CREATE TABLE `account_visits` (
	`user_id` text NOT NULL,
	`day` text NOT NULL,
	`created` text NOT NULL,
	PRIMARY KEY(`user_id`, `day`)
);
--> statement-breakpoint
CREATE TABLE `character_rewards` (
	`user_id` text NOT NULL,
	`reward_id` text NOT NULL,
	`character` text NOT NULL,
	`created` text NOT NULL,
	PRIMARY KEY(`user_id`, `reward_id`)
);
--> statement-breakpoint
CREATE TABLE `story_chapters` (
	`user_id` text NOT NULL,
	`character` text NOT NULL,
	`day` text NOT NULL,
	`chapter` integer NOT NULL,
	`streak` integer NOT NULL,
	`missed` integer DEFAULT 0 NOT NULL,
	`base_tension` integer DEFAULT 0 NOT NULL,
	`tension` integer DEFAULT 0 NOT NULL,
	`choice` integer DEFAULT -1 NOT NULL,
	`completed` integer DEFAULT 0 NOT NULL,
	`created` text NOT NULL,
	PRIMARY KEY(`user_id`, `character`, `day`)
);
--> statement-breakpoint
ALTER TABLE `profiles` ADD `created_at` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `profiles` ADD `last_seen` text DEFAULT '' NOT NULL;