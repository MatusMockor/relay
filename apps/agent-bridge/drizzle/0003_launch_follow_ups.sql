ALTER TABLE `container_preferences` ADD `chosen_at_ms` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `last_used_choice` ADD `chosen_at_ms` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `launch_records` ADD `follow_up_pending` integer DEFAULT false NOT NULL;