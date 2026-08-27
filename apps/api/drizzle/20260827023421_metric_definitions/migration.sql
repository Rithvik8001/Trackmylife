CREATE TABLE `metric_definitions` (
	`metric_id` text PRIMARY KEY,
	`user_id` text NOT NULL,
	`template_key` text,
	`template_version` integer,
	`name` text NOT NULL,
	`normalized_name` text NOT NULL,
	`category` text NOT NULL,
	`value_type` text NOT NULL,
	`unit` text,
	`minimum_value` real,
	`maximum_value` real,
	`decimal_places` integer NOT NULL,
	`archived_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_metric_definitions_user_id_users_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`user_id`) ON DELETE CASCADE,
	CONSTRAINT "metric_definitions_template_provenance" CHECK(("template_key" IS NULL AND "template_version" IS NULL AND "category" = 'custom') OR ("template_key" IS NOT NULL AND "template_version" > 0 AND "category" <> 'custom')),
	CONSTRAINT "metric_definitions_name_length" CHECK(length("name") BETWEEN 1 AND 80 AND length("normalized_name") BETWEEN 1 AND 80),
	CONSTRAINT "metric_definitions_unit_length" CHECK("unit" IS NULL OR length("unit") BETWEEN 1 AND 24),
	CONSTRAINT "metric_definitions_template_key_length" CHECK("template_key" IS NULL OR length("template_key") BETWEEN 1 AND 64),
	CONSTRAINT "metric_definitions_category" CHECK("category" IN ('activity', 'recovery', 'nutrition', 'wellness', 'digital_wellbeing', 'productivity', 'lifestyle', 'custom')),
	CONSTRAINT "metric_definitions_value_type" CHECK("value_type" IN ('count', 'decimal', 'duration', 'scale')),
	CONSTRAINT "metric_definitions_bound_order" CHECK("minimum_value" IS NULL OR "maximum_value" IS NULL OR "minimum_value" < "maximum_value"),
	CONSTRAINT "metric_definitions_decimal_places" CHECK("decimal_places" BETWEEN 0 AND 3 AND ("value_type" = 'decimal' OR "decimal_places" = 0)),
	CONSTRAINT "metric_definitions_type_configuration" CHECK(("value_type" = 'count' AND ("minimum_value" IS NULL OR ("minimum_value" BETWEEN 0 AND 1000000000 AND "minimum_value" = CAST("minimum_value" AS INTEGER))) AND ("maximum_value" IS NULL OR ("maximum_value" BETWEEN 0 AND 1000000000 AND "maximum_value" = CAST("maximum_value" AS INTEGER)))) OR ("value_type" = 'decimal' AND ("minimum_value" IS NULL OR "minimum_value" BETWEEN -1000000000000 AND 1000000000000) AND ("maximum_value" IS NULL OR "maximum_value" BETWEEN -1000000000000 AND 1000000000000)) OR ("value_type" = 'duration' AND "unit" = 'minutes' AND "minimum_value" = 0 AND "maximum_value" = 1440 AND "decimal_places" = 0) OR ("value_type" = 'scale' AND "unit" IS NULL AND "minimum_value" BETWEEN 1 AND 10 AND "maximum_value" BETWEEN 1 AND 10 AND "minimum_value" = CAST("minimum_value" AS INTEGER) AND "maximum_value" = CAST("maximum_value" AS INTEGER) AND "decimal_places" = 0))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `metric_definitions_user_name_unique` ON `metric_definitions` (`user_id`,`normalized_name`);--> statement-breakpoint
CREATE UNIQUE INDEX `metric_definitions_user_template_unique` ON `metric_definitions` (`user_id`,`template_key`);--> statement-breakpoint
CREATE INDEX `metric_definitions_user_active_created_idx` ON `metric_definitions` (`user_id`,`archived_at`,`created_at`,`metric_id`);
--> statement-breakpoint
CREATE TRIGGER `metric_definitions_active_limit_insert`
BEFORE INSERT ON `metric_definitions`
WHEN NEW.`archived_at` IS NULL AND (
	SELECT count(*)
	FROM `metric_definitions`
	WHERE `user_id` = NEW.`user_id` AND `archived_at` IS NULL
) >= 25
BEGIN
	SELECT RAISE(ABORT, 'metric_definitions_active_limit');
END;
--> statement-breakpoint
CREATE TRIGGER `metric_definitions_active_limit_unarchive`
BEFORE UPDATE OF `archived_at` ON `metric_definitions`
WHEN OLD.`archived_at` IS NOT NULL AND NEW.`archived_at` IS NULL AND (
	SELECT count(*)
	FROM `metric_definitions`
	WHERE `user_id` = NEW.`user_id` AND `archived_at` IS NULL
) >= 25
BEGIN
	SELECT RAISE(ABORT, 'metric_definitions_active_limit');
END;
