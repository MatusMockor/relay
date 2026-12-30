CREATE VIRTUAL TABLE `chat_messages_fts` USING fts5(
  `author`,
  `body`,
  tokenize = 'unicode61 remove_diacritics 2'
);
--> statement-breakpoint
INSERT INTO `chat_messages_fts` (`rowid`, `author`, `body`)
SELECT `seq`, `author_name`, `text` FROM `chat_messages`;
--> statement-breakpoint
CREATE TRIGGER `chat_messages_fts_after_insert` AFTER INSERT ON `chat_messages` BEGIN
  INSERT INTO `chat_messages_fts` (`rowid`, `author`, `body`)
  VALUES (new.`seq`, new.`author_name`, new.`text`);
END;
--> statement-breakpoint
CREATE TRIGGER `chat_messages_fts_after_delete` AFTER DELETE ON `chat_messages` BEGIN
  DELETE FROM `chat_messages_fts` WHERE `rowid` = old.`seq`;
END;
--> statement-breakpoint
CREATE TRIGGER `chat_messages_fts_after_update` AFTER UPDATE OF `author_name`, `text` ON `chat_messages`
WHEN old.`author_name` IS NOT new.`author_name` OR old.`text` IS NOT new.`text` BEGIN
  DELETE FROM `chat_messages_fts` WHERE `rowid` = old.`seq`;
  INSERT INTO `chat_messages_fts` (`rowid`, `author`, `body`)
  VALUES (new.`seq`, new.`author_name`, new.`text`);
END;
