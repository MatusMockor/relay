UPDATE `launch_records` SET `choice` = json_set(`choice`, '$.folderPath', NULL) WHERE json_type(`choice`, '$.folderPath') IS NULL;--> statement-breakpoint
UPDATE `container_preferences` SET `choice` = json_set(`choice`, '$.folderPath', NULL) WHERE json_type(`choice`, '$.folderPath') IS NULL;--> statement-breakpoint
UPDATE `last_used_choice` SET `choice` = json_set(`choice`, '$.folderPath', NULL) WHERE json_type(`choice`, '$.folderPath') IS NULL;
