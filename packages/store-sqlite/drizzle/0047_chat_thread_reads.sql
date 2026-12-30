CREATE TABLE `chat_thread_reads` (
	`conversation_id` text NOT NULL,
	`root_ts` text NOT NULL,
	`last_read_ts` text NOT NULL,
	PRIMARY KEY(`conversation_id`, `root_ts`),
	FOREIGN KEY (`conversation_id`) REFERENCES `chat_conversations`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `chat_thread_reads_position_idx` ON `chat_thread_reads` (`last_read_ts`);--> statement-breakpoint
ALTER TABLE `chat_connections` ADD `replies_since` text;--> statement-breakpoint
UPDATE `chat_connections` SET `replies_since` = strftime('%Y-%m-%dT%H:%M:%fZ', 'now');
