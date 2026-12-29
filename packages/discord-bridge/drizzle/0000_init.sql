CREATE TABLE `archived_messages` (
	`kind` text NOT NULL,
	`container_id` text NOT NULL,
	`message_id` text NOT NULL,
	`container` text NOT NULL,
	`message` text NOT NULL,
	`search_text` text NOT NULL,
	`sent_at_ms` integer NOT NULL,
	`archived_at` text NOT NULL,
	PRIMARY KEY(`kind`, `container_id`, `message_id`)
);
--> statement-breakpoint
CREATE INDEX `archived_messages_sent_at_idx` ON `archived_messages` (`sent_at_ms`);--> statement-breakpoint
CREATE TABLE `container_preferences` (
	`kind` text NOT NULL,
	`container_id` text NOT NULL,
	`choice` text NOT NULL,
	PRIMARY KEY(`kind`, `container_id`)
);
--> statement-breakpoint
CREATE TABLE `last_used_choice` (
	`id` integer PRIMARY KEY NOT NULL,
	`choice` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `launch_records` (
	`request_key` text PRIMARY KEY NOT NULL,
	`container` text NOT NULL,
	`choice` text NOT NULL,
	`outcome` text NOT NULL,
	`created_at` text NOT NULL
);
