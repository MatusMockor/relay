ALTER TABLE `launch_records` ADD `source_fingerprint` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `launch_records` ADD `remember` integer DEFAULT false NOT NULL;--> statement-breakpoint
CREATE INDEX `launch_records_source_fingerprint_idx` ON `launch_records` (`source_fingerprint`);