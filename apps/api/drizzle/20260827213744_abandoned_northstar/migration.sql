CREATE TABLE `metric_entries` (
	`entry_id` text PRIMARY KEY,
	`user_id` text NOT NULL,
	`metric_id` text NOT NULL,
	`entry_date` text NOT NULL,
	`value` real NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_metric_entries_user_id_users_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`user_id`) ON DELETE CASCADE,
	CONSTRAINT `fk_metric_entries_metric_id_metric_definitions_metric_id_fk` FOREIGN KEY (`metric_id`) REFERENCES `metric_definitions`(`metric_id`) ON DELETE CASCADE,
	CONSTRAINT "metric_entries_entry_date_format" CHECK("entry_date" GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]')
);
--> statement-breakpoint
CREATE UNIQUE INDEX `metric_entries_metric_entry_date_unique` ON `metric_entries` (`metric_id`,`entry_date`);--> statement-breakpoint
CREATE INDEX `metric_entries_user_entry_date_idx` ON `metric_entries` (`user_id`,`entry_date`);
--> statement-breakpoint
CREATE TRIGGER `metric_entries_user_matches_definition_insert`
BEFORE INSERT ON `metric_entries`
WHEN NEW.`user_id` <> (
	SELECT `user_id`
	FROM `metric_definitions`
	WHERE `metric_id` = NEW.`metric_id`
)
BEGIN
	SELECT RAISE(ABORT, 'metric_entries_user_mismatch');
END;
--> statement-breakpoint
CREATE TRIGGER `metric_entries_user_matches_definition_update`
BEFORE UPDATE OF `user_id`, `metric_id` ON `metric_entries`
WHEN NEW.`user_id` <> (
	SELECT `user_id`
	FROM `metric_definitions`
	WHERE `metric_id` = NEW.`metric_id`
)
BEGIN
	SELECT RAISE(ABORT, 'metric_entries_user_mismatch');
END;
--> statement-breakpoint
CREATE TRIGGER `metric_entries_definition_active_insert`
BEFORE INSERT ON `metric_entries`
WHEN (
	SELECT `archived_at`
	FROM `metric_definitions`
	WHERE `metric_id` = NEW.`metric_id`
) IS NOT NULL
BEGIN
	SELECT RAISE(ABORT, 'metric_entries_archived');
END;
--> statement-breakpoint
CREATE TRIGGER `metric_entries_definition_active_update`
BEFORE UPDATE ON `metric_entries`
WHEN (
	SELECT `archived_at`
	FROM `metric_definitions`
	WHERE `metric_id` = NEW.`metric_id`
) IS NOT NULL
BEGIN
	SELECT RAISE(ABORT, 'metric_entries_archived');
END;