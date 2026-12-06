CREATE TABLE `sync_retry` (
	`mailbox_id` text NOT NULL,
	`kind` text NOT NULL,
	`uid` integer NOT NULL,
	`account_id` text NOT NULL,
	`uid_validity` integer NOT NULL,
	`message_id` text,
	`retries` integer NOT NULL,
	`passes` integer NOT NULL,
	`reason` text NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`mailbox_id`, `kind`, `uid`),
	FOREIGN KEY (`mailbox_id`) REFERENCES `mailboxes`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade
);
