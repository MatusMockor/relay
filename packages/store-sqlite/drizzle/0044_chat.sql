CREATE TABLE `chat_connections` (
	`id` text PRIMARY KEY NOT NULL,
	`provider` text NOT NULL,
	`external_workspace_id` text NOT NULL,
	`workspace_name` text NOT NULL,
	`workspace_url` text NOT NULL,
	`workspace_icon_url` text,
	`self_member_id` text NOT NULL,
	`self_name` text NOT NULL,
	`status` text NOT NULL,
	`last_error` text,
	`can_write` integer NOT NULL,
	`agent_access` integer DEFAULT false NOT NULL,
	`show_all` integer NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `chat_conversations` (
	`id` text PRIMARY KEY NOT NULL,
	`connection_id` text NOT NULL,
	`kind` text NOT NULL,
	`name` text NOT NULL,
	`topic` text,
	`member_id` text,
	`muted` integer NOT NULL,
	`archived` integer NOT NULL,
	`visible` integer DEFAULT false NOT NULL,
	`last_read_ts` text,
	`latest_ts` text,
	`latest_sent_at` text,
	`latest_sent_at_ts` integer,
	`latest_author_name` text,
	`latest_text` text,
	`unread_count` integer DEFAULT 0 NOT NULL,
	`mention_count` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`connection_id`) REFERENCES `chat_connections`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `chat_conversations_order_idx` ON `chat_conversations` (`latest_ts`,`id`);--> statement-breakpoint
CREATE INDEX `chat_conversations_connection_order_idx` ON `chat_conversations` (`connection_id`,`latest_ts`,`id`);--> statement-breakpoint
CREATE TABLE `chat_emoji` (
	`connection_id` text NOT NULL,
	`name` text NOT NULL,
	`url` text NOT NULL,
	PRIMARY KEY(`connection_id`, `name`),
	FOREIGN KEY (`connection_id`) REFERENCES `chat_connections`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `chat_members` (
	`connection_id` text NOT NULL,
	`id` text NOT NULL,
	`display_name` text NOT NULL,
	`avatar_url` text,
	`is_bot` integer NOT NULL,
	`is_self` integer NOT NULL,
	PRIMARY KEY(`connection_id`, `id`),
	FOREIGN KEY (`connection_id`) REFERENCES `chat_connections`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `chat_messages` (
	`seq` integer PRIMARY KEY NOT NULL,
	`id` text NOT NULL,
	`conversation_id` text NOT NULL,
	`ts` text NOT NULL,
	`thread_ts` text,
	`root_ts` text NOT NULL,
	`in_channel` integer NOT NULL,
	`author_id` text,
	`author_name` text NOT NULL,
	`author_avatar_url` text,
	`sent_at` text NOT NULL,
	`sent_at_ts` integer NOT NULL,
	`edited_at` text,
	`text` text NOT NULL,
	`blocks` text NOT NULL,
	`reactions` text NOT NULL,
	`files` text NOT NULL,
	`reply_count` integer NOT NULL,
	`latest_reply_at` text,
	`is_own` integer NOT NULL,
	`is_system` integer NOT NULL,
	`also_in_channel` integer NOT NULL,
	`mentions_self` integer NOT NULL,
	FOREIGN KEY (`conversation_id`) REFERENCES `chat_conversations`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `chat_messages_id_unique` ON `chat_messages` (`id`);--> statement-breakpoint
CREATE INDEX `chat_messages_channel_idx` ON `chat_messages` (`conversation_id`,`in_channel`,`ts`);--> statement-breakpoint
CREATE INDEX `chat_messages_thread_idx` ON `chat_messages` (`conversation_id`,`root_ts`,`ts`);--> statement-breakpoint
CREATE INDEX `chat_messages_sent_idx` ON `chat_messages` (`sent_at_ts`);--> statement-breakpoint
CREATE TABLE `chat_sync_states` (
	`conversation_id` text PRIMARY KEY NOT NULL,
	`newest_ts` text,
	`oldest_ts` text,
	`history_complete` integer NOT NULL,
	`synced_at` text NOT NULL,
	FOREIGN KEY (`conversation_id`) REFERENCES `chat_conversations`(`id`) ON UPDATE no action ON DELETE cascade
);
