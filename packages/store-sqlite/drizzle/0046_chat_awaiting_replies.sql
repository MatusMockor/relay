ALTER TABLE `chat_messages` ADD `awaits_owner` integer DEFAULT false NOT NULL;--> statement-breakpoint
CREATE INDEX `chat_messages_awaiting_idx` ON `chat_messages` (`awaits_owner`,`ts`);