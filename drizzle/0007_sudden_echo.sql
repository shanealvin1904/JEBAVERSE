CREATE TABLE `character_visits` (
	`user_id` text NOT NULL,
	`character` text NOT NULL,
	`day` text NOT NULL,
	PRIMARY KEY(`user_id`, `character`, `day`)
);
