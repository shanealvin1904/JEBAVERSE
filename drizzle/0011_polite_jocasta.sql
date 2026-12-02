CREATE TABLE `review_saves` (
	`user_id` text NOT NULL,
	`post_id` text NOT NULL,
	`created` text NOT NULL,
	PRIMARY KEY(`user_id`, `post_id`)
);
--> statement-breakpoint
CREATE INDEX `review_saves_by_user` ON `review_saves` (`user_id`,`created`);--> statement-breakpoint
CREATE INDEX `review_saves_by_post` ON `review_saves` (`post_id`);