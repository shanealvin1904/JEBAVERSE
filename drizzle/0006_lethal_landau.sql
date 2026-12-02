CREATE TABLE `account_devices` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`pin_hash` text NOT NULL,
	`expires` integer NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`created` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `story_readers` (
	`user_id` text NOT NULL,
	`character` text NOT NULL,
	`epilogue_read` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`user_id`, `character`)
);
--> statement-breakpoint
ALTER TABLE `account_sessions` ADD `method` text DEFAULT 'password' NOT NULL;--> statement-breakpoint
ALTER TABLE `story_chapters` ADD `closed` integer DEFAULT 0 NOT NULL;