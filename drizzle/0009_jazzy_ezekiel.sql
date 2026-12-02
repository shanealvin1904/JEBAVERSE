CREATE INDEX `comments_post_created` ON `comments` (`post_id`,`created`);--> statement-breakpoint
CREATE INDEX `followers_by_member` ON `follows` (`followed_id`);--> statement-breakpoint
CREATE INDEX `reviews_movie_created` ON `posts` (`movie_id`,`created`);--> statement-breakpoint
CREATE INDEX `reviews_created` ON `posts` (`created`);