CREATE TABLE IF NOT EXISTS `daily_checkins` (
	`checkin_id` text PRIMARY KEY,
	`user_id` text NOT NULL,
	`entry_date` text NOT NULL,
	`rating` integer NOT NULL,
	`note` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_daily_checkins_user_id_users_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`user_id`) ON DELETE CASCADE,
	CONSTRAINT `daily_checkins_rating_range` CHECK (`rating` BETWEEN 1 AND 10),
	CONSTRAINT `daily_checkins_entry_date_format` CHECK (`entry_date` GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
	CONSTRAINT `daily_checkins_note_length` CHECK (`note` IS NULL OR length(`note`) <= 1000)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `daily_checkins_user_entry_date_unique` ON `daily_checkins` (`user_id`, `entry_date`);
