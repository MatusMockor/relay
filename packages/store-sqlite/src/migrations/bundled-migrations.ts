import type { BundledMigrations } from '../database/bundled-migrations-format';

export const bundledMigrations: BundledMigrations = {
  journal: {
    entries: [
      { idx: 0, tag: '0000_init', version: '6', when: 1794707218464, breakpoints: true },
      { idx: 1, tag: '0001_fts', version: '6', when: 1794707218783, breakpoints: true },
      {
        idx: 2,
        tag: '0002_ai_queue_and_subjects',
        version: '6',
        when: 1794711159661,
        breakpoints: true,
      },
      { idx: 3, tag: '0003_jira_actor', version: '6', when: 1794715608876, breakpoints: true },
      { idx: 4, tag: '0004_ai_job_sources', version: '6', when: 1794720325535, breakpoints: true },
      {
        idx: 5,
        tag: '0005_scheduled_send_lease',
        version: '6',
        when: 1794726753923,
        breakpoints: true,
      },
      { idx: 6, tag: '0006_pending_work', version: '6', when: 1794728540272, breakpoints: true },
      {
        idx: 7,
        tag: '0007_draft_send_claim',
        version: '6',
        when: 1794737752002,
        breakpoints: true,
      },
      {
        idx: 8,
        tag: '0008_send_lease_renewal',
        version: '6',
        when: 1794781056819,
        breakpoints: true,
      },
      { idx: 9, tag: '0009_calendar', version: '6', when: 1794781658464, breakpoints: true },
      {
        idx: 10,
        tag: '0010_calendar_loose_links',
        version: '6',
        when: 1794782225002,
        breakpoints: true,
      },
      {
        idx: 11,
        tag: '0011_calendar_invite_backfill',
        version: '6',
        when: 1794784429196,
        breakpoints: true,
      },
      {
        idx: 12,
        tag: '0012_google_calendar',
        version: '6',
        when: 1794785304036,
        breakpoints: true,
      },
      {
        idx: 13,
        tag: '0013_calendar_event_revision',
        version: '6',
        when: 1794788885104,
        breakpoints: true,
      },
      {
        idx: 14,
        tag: '0014_account_sender_name',
        version: '6',
        when: 1794790198657,
        breakpoints: true,
      },
      {
        idx: 15,
        tag: '0015_calendar_this_and_future',
        version: '6',
        when: 1794837129306,
        breakpoints: true,
      },
      {
        idx: 16,
        tag: '0016_calendar_range_records',
        version: '6',
        when: 1794845142352,
        breakpoints: true,
      },
      {
        idx: 17,
        tag: '0017_calendar_cut_records',
        version: '6',
        when: 1794848334252,
        breakpoints: true,
      },
      {
        idx: 18,
        tag: '0018_calendar_cut_start_masters',
        version: '6',
        when: 1794851017892,
        breakpoints: true,
      },
      {
        idx: 19,
        tag: '0019_calendar_invite_rebuild',
        version: '6',
        when: 1794852389950,
        breakpoints: true,
      },
      {
        idx: 20,
        tag: '0020_sync_state_initial_window',
        version: '6',
        when: 1794946540289,
        breakpoints: true,
      },
      { idx: 21, tag: '0021_automations', version: '6', when: 1794948889515, breakpoints: true },
      {
        idx: 22,
        tag: '0022_split_hide_tasks',
        version: '6',
        when: 1794997827192,
        breakpoints: true,
      },
      { idx: 23, tag: '0023_custom_folders', version: '6', when: 1795017314652, breakpoints: true },
      {
        idx: 24,
        tag: '0024_automation_action_objects',
        version: '6',
        when: 1795027232875,
        breakpoints: true,
      },
      { idx: 25, tag: '0025_label_name_key', version: '6', when: 1795029469433, breakpoints: true },
      {
        idx: 26,
        tag: '0026_removed_automation_presets',
        version: '6',
        when: 1795036507542,
        breakpoints: true,
      },
      {
        idx: 27,
        tag: '0027_message_body_repair',
        version: '6',
        when: 1795119308335,
        breakpoints: true,
      },
      {
        idx: 28,
        tag: '0028_list_order_indexes',
        version: '6',
        when: 1795131862390,
        breakpoints: true,
      },
      {
        idx: 29,
        tag: '0029_history_backfill',
        version: '6',
        when: 1795134576463,
        breakpoints: true,
      },
      {
        idx: 30,
        tag: '0030_history_flag_scan_offset',
        version: '6',
        when: 1795140577152,
        breakpoints: true,
      },
      { idx: 31, tag: '0031_marked_done', version: '6', when: 1795171468341, breakpoints: true },
      {
        idx: 32,
        tag: '0032_automation_match_mode',
        version: '6',
        when: 1795187067920,
        breakpoints: true,
      },
      {
        idx: 33,
        tag: '0033_automation_activity',
        version: '6',
        when: 1795191979813,
        breakpoints: true,
      },
      {
        idx: 34,
        tag: '0034_split_match_mode',
        version: '6',
        when: 1795206638945,
        breakpoints: true,
      },
      { idx: 35, tag: '0035_task_priority', version: '6', when: 1795515163578, breakpoints: true },
      {
        idx: 36,
        tag: '0036_task_system_connections',
        version: '6',
        when: 1795518429933,
        breakpoints: true,
      },
      {
        idx: 37,
        tag: '0037_message_placements',
        version: '6',
        when: 1795530069846,
        breakpoints: true,
      },
      {
        idx: 38,
        tag: '0038_message_effect_gates',
        version: '6',
        when: 1795535468807,
        breakpoints: true,
      },
      { idx: 39, tag: '0039_copy_merge', version: '6', when: 1795557039700, breakpoints: true },
      {
        idx: 40,
        tag: '0040_account_sort_order',
        version: '6',
        when: 1795645105503,
        breakpoints: true,
      },
      {
        idx: 41,
        tag: '0041_thread_last_sender',
        version: '6',
        when: 1796338102676,
        breakpoints: true,
      },
      { idx: 42, tag: '0042_sync_retry', version: '6', when: 1796511918912, breakpoints: true },
      {
        idx: 43,
        tag: '0043_message_attachments_index',
        version: '6',
        when: 1797539081330,
        breakpoints: true,
      },
      { idx: 44, tag: '0044_chat', version: '6', when: 1798553894098, breakpoints: true },
      { idx: 45, tag: '0045_chat_fts', version: '6', when: 1798553894849, breakpoints: true },
      {
        idx: 46,
        tag: '0046_chat_awaiting_replies',
        version: '6',
        when: 1798667597103,
        breakpoints: true,
      },
      {
        idx: 47,
        tag: '0047_chat_thread_reads',
        version: '6',
        when: 1798668628221,
        breakpoints: true,
      },
    ],
    version: '7',
    dialect: 'sqlite',
  },
  migrations: {
    m0000:
      'CREATE TABLE `accounts` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`user_id` text NOT NULL,\n\t`provider` text NOT NULL,\n\t`display_name` text NOT NULL,\n\t`email` text NOT NULL,\n\t`color` text NOT NULL,\n\t`is_primary` integer NOT NULL,\n\t`sync_interval_seconds` integer NOT NULL,\n\t`settings` text NOT NULL,\n\t`status` text NOT NULL,\n\t`last_error` text,\n\t`last_synced_at` text,\n\t`created_at` text NOT NULL\n);\n--> statement-breakpoint\nCREATE INDEX `accounts_user_idx` ON `accounts` (`user_id`,`created_at`);--> statement-breakpoint\nCREATE UNIQUE INDEX `accounts_user_email_unique` ON `accounts` (`user_id`,lower("email"));--> statement-breakpoint\nCREATE TABLE `ai_jobs` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`user_id` text NOT NULL,\n\t`kind` text NOT NULL,\n\t`status` text NOT NULL,\n\t`runner_location` text NOT NULL,\n\t`runner` text NOT NULL,\n\t`input` text NOT NULL,\n\t`output` text,\n\t`error` text,\n\t`created_at` text NOT NULL,\n\t`updated_at` text NOT NULL\n);\n--> statement-breakpoint\nCREATE INDEX `ai_jobs_user_idx` ON `ai_jobs` (`user_id`,`created_at`);--> statement-breakpoint\nCREATE TABLE `ai_results` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`user_id` text NOT NULL,\n\t`thread_id` text,\n\t`kind` text NOT NULL,\n\t`runner` text NOT NULL,\n\t`output` text NOT NULL,\n\t`created_at` text NOT NULL,\n\t`created_ts` integer NOT NULL\n);\n--> statement-breakpoint\nCREATE INDEX `ai_results_latest_idx` ON `ai_results` (`user_id`,`thread_id`,`kind`,`created_ts`);--> statement-breakpoint\nCREATE INDEX `ai_results_thread_idx` ON `ai_results` (`thread_id`);--> statement-breakpoint\nCREATE TABLE `draft_attachments` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`draft_id` text NOT NULL,\n\t`filename` text NOT NULL,\n\t`content_type` text NOT NULL,\n\t`size` integer NOT NULL,\n\t`position` integer NOT NULL,\n\tFOREIGN KEY (`draft_id`) REFERENCES `drafts`(`id`) ON UPDATE no action ON DELETE cascade\n);\n--> statement-breakpoint\nCREATE INDEX `draft_attachments_draft_idx` ON `draft_attachments` (`draft_id`,`position`);--> statement-breakpoint\nCREATE TABLE `drafts` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`user_id` text NOT NULL,\n\t`account_id` text NOT NULL,\n\t`to` text NOT NULL,\n\t`cc` text NOT NULL,\n\t`bcc` text NOT NULL,\n\t`subject` text NOT NULL,\n\t`body` text NOT NULL,\n\t`in_reply_to_thread_id` text,\n\t`in_reply_to_message_id` text,\n\t`created_at` text NOT NULL,\n\t`updated_at` text NOT NULL,\n\t`updated_ts` integer NOT NULL,\n\tFOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade\n);\n--> statement-breakpoint\nCREATE INDEX `drafts_user_order_idx` ON `drafts` (`user_id`,`updated_ts`);--> statement-breakpoint\nCREATE INDEX `drafts_thread_idx` ON `drafts` (`in_reply_to_thread_id`);--> statement-breakpoint\nCREATE TABLE `labels` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`account_id` text NOT NULL,\n\t`name` text NOT NULL,\n\t`color` text,\n\tFOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade\n);\n--> statement-breakpoint\nCREATE UNIQUE INDEX `labels_account_name_unique` ON `labels` (`account_id`,`name`);--> statement-breakpoint\nCREATE TABLE `mailboxes` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`account_id` text NOT NULL,\n\t`name` text NOT NULL,\n\t`path` text NOT NULL,\n\t`delimiter` text,\n\t`role` text NOT NULL,\n\t`unread_count` integer NOT NULL,\n\t`total_count` integer NOT NULL,\n\tFOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade\n);\n--> statement-breakpoint\nCREATE UNIQUE INDEX `mailboxes_account_path_unique` ON `mailboxes` (`account_id`,`path`);--> statement-breakpoint\nCREATE INDEX `mailboxes_account_role_idx` ON `mailboxes` (`account_id`,`role`);--> statement-breakpoint\nCREATE TABLE `message_labels` (\n\t`message_id` text NOT NULL,\n\t`label_id` text NOT NULL,\n\tPRIMARY KEY(`message_id`, `label_id`),\n\tFOREIGN KEY (`message_id`) REFERENCES `messages`(`id`) ON UPDATE no action ON DELETE cascade,\n\tFOREIGN KEY (`label_id`) REFERENCES `labels`(`id`) ON UPDATE no action ON DELETE cascade\n);\n--> statement-breakpoint\nCREATE INDEX `message_labels_label_idx` ON `message_labels` (`label_id`);--> statement-breakpoint\nCREATE TABLE `messages` (\n\t`seq` integer PRIMARY KEY NOT NULL,\n\t`id` text NOT NULL,\n\t`user_id` text NOT NULL,\n\t`thread_id` text NOT NULL,\n\t`account_id` text NOT NULL,\n\t`mailbox_id` text NOT NULL,\n\t`uid` integer NOT NULL,\n\t`message_id_header` text,\n\t`in_reply_to` text,\n\t`references` text NOT NULL,\n\t`from_name` text,\n\t`from_email` text,\n\t`to` text NOT NULL,\n\t`cc` text NOT NULL,\n\t`bcc` text NOT NULL,\n\t`reply_to` text NOT NULL,\n\t`subject` text NOT NULL,\n\t`date` text NOT NULL,\n\t`date_ts` integer NOT NULL,\n\t`snippet` text NOT NULL,\n\t`text_body` text,\n\t`html_body` text,\n\t`seen` integer NOT NULL,\n\t`flagged` integer NOT NULL,\n\t`answered` integer NOT NULL,\n\t`attachments` text NOT NULL,\n\t`headers` text NOT NULL,\n\tFOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade,\n\tFOREIGN KEY (`mailbox_id`) REFERENCES `mailboxes`(`id`) ON UPDATE no action ON DELETE cascade\n);\n--> statement-breakpoint\nCREATE UNIQUE INDEX `messages_id_unique` ON `messages` (`id`);--> statement-breakpoint\nCREATE UNIQUE INDEX `messages_mailbox_uid_unique` ON `messages` (`mailbox_id`,`uid`);--> statement-breakpoint\nCREATE INDEX `messages_thread_date_idx` ON `messages` (`thread_id`,`date_ts`);--> statement-breakpoint\nCREATE INDEX `messages_account_header_idx` ON `messages` (`account_id`,`message_id_header`);--> statement-breakpoint\nCREATE INDEX `messages_user_idx` ON `messages` (`user_id`);--> statement-breakpoint\nCREATE TABLE `reminders` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`user_id` text NOT NULL,\n\t`thread_id` text NOT NULL,\n\t`remind_at` text NOT NULL,\n\t`remind_ts` integer NOT NULL,\n\t`fired_at` text,\n\t`created_at` text NOT NULL,\n\tFOREIGN KEY (`thread_id`) REFERENCES `threads`(`id`) ON UPDATE no action ON DELETE cascade\n);\n--> statement-breakpoint\nCREATE INDEX `reminders_due_idx` ON `reminders` (`fired_at`,`remind_ts`);--> statement-breakpoint\nCREATE INDEX `reminders_thread_idx` ON `reminders` (`thread_id`);--> statement-breakpoint\nCREATE TABLE `scheduled_sends` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`user_id` text NOT NULL,\n\t`account_id` text NOT NULL,\n\t`draft_id` text NOT NULL,\n\t`scheduled_at` text NOT NULL,\n\t`scheduled_ts` integer NOT NULL,\n\t`status` text NOT NULL,\n\t`error` text,\n\t`sent_at` text,\n\t`created_at` text NOT NULL,\n\tFOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade\n);\n--> statement-breakpoint\nCREATE INDEX `scheduled_sends_status_due_idx` ON `scheduled_sends` (`status`,`scheduled_ts`);--> statement-breakpoint\nCREATE INDEX `scheduled_sends_user_idx` ON `scheduled_sends` (`user_id`,`status`,`scheduled_ts`);--> statement-breakpoint\nCREATE INDEX `scheduled_sends_draft_idx` ON `scheduled_sends` (`draft_id`);--> statement-breakpoint\nCREATE TABLE `settings` (\n\t`user_id` text PRIMARY KEY NOT NULL,\n\t`value` text NOT NULL\n);\n--> statement-breakpoint\nCREATE TABLE `splits` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`user_id` text NOT NULL,\n\t`account_id` text,\n\t`name` text NOT NULL,\n\t`position` integer NOT NULL,\n\t`rules` text NOT NULL,\n\t`exclusive` integer NOT NULL,\n\tFOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade\n);\n--> statement-breakpoint\nCREATE INDEX `splits_user_position_idx` ON `splits` (`user_id`,`position`);--> statement-breakpoint\nCREATE TABLE `sync_state` (\n\t`mailbox_id` text PRIMARY KEY NOT NULL,\n\t`account_id` text NOT NULL,\n\t`uid_validity` integer NOT NULL,\n\t`last_uid` integer NOT NULL,\n\t`highest_modseq` text,\n\t`synced_at` text NOT NULL,\n\tFOREIGN KEY (`mailbox_id`) REFERENCES `mailboxes`(`id`) ON UPDATE no action ON DELETE cascade,\n\tFOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade\n);\n--> statement-breakpoint\nCREATE INDEX `sync_state_account_idx` ON `sync_state` (`account_id`);--> statement-breakpoint\nCREATE TABLE `tasks` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`user_id` text NOT NULL,\n\t`thread_id` text,\n\t`jira_key` text,\n\t`title` text NOT NULL,\n\t`ai_what` text,\n\t`state` text NOT NULL,\n\t`source` text NOT NULL,\n\t`created_at` text NOT NULL,\n\t`updated_at` text NOT NULL,\n\t`updated_ts` integer NOT NULL,\n\tFOREIGN KEY (`thread_id`) REFERENCES `threads`(`id`) ON UPDATE no action ON DELETE set null\n);\n--> statement-breakpoint\nCREATE INDEX `tasks_user_order_idx` ON `tasks` (`user_id`,`updated_ts`,`id`);--> statement-breakpoint\nCREATE INDEX `tasks_thread_idx` ON `tasks` (`thread_id`);--> statement-breakpoint\nCREATE UNIQUE INDEX `tasks_user_jira_unique` ON `tasks` (`user_id`,`jira_key`) WHERE "tasks"."jira_key" is not null;--> statement-breakpoint\nCREATE TABLE `thread_splits` (\n\t`thread_id` text NOT NULL,\n\t`split_id` text NOT NULL,\n\tPRIMARY KEY(`thread_id`, `split_id`),\n\tFOREIGN KEY (`thread_id`) REFERENCES `threads`(`id`) ON UPDATE no action ON DELETE cascade\n);\n--> statement-breakpoint\nCREATE INDEX `thread_splits_split_idx` ON `thread_splits` (`split_id`,`thread_id`);--> statement-breakpoint\nCREATE TABLE `threads` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`user_id` text NOT NULL,\n\t`account_id` text NOT NULL,\n\t`subject` text NOT NULL,\n\t`participants` text NOT NULL,\n\t`last_message_at` text NOT NULL,\n\t`last_message_ts` integer NOT NULL,\n\t`message_count` integer NOT NULL,\n\t`unread` integer NOT NULL,\n\t`snippet` text NOT NULL,\n\t`ai_one_liner` text,\n\t`jira_key` text,\n\t`label_ids` text NOT NULL,\n\t`state` text NOT NULL,\n\t`remind_at` text,\n\t`has_draft` integer NOT NULL,\n\tFOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade\n);\n--> statement-breakpoint\nCREATE INDEX `threads_user_state_order_idx` ON `threads` (`user_id`,`state`,`last_message_ts`,`id`);--> statement-breakpoint\nCREATE INDEX `threads_account_state_order_idx` ON `threads` (`account_id`,`state`,`last_message_ts`,`id`);',
    m0001:
      "CREATE VIRTUAL TABLE `messages_fts` USING fts5(\n  `subject`,\n  `sender`,\n  `snippet`,\n  `body`,\n  tokenize = 'unicode61 remove_diacritics 2'\n);\n--> statement-breakpoint\nCREATE TRIGGER `messages_fts_after_insert` AFTER INSERT ON `messages` BEGIN\n  INSERT INTO `messages_fts` (`rowid`, `subject`, `sender`, `snippet`, `body`)\n  VALUES (\n    new.`seq`,\n    new.`subject`,\n    coalesce(new.`from_name`, '') || ' ' || coalesce(new.`from_email`, ''),\n    new.`snippet`,\n    coalesce(new.`text_body`, '')\n  );\nEND;\n--> statement-breakpoint\nCREATE TRIGGER `messages_fts_after_delete` AFTER DELETE ON `messages` BEGIN\n  DELETE FROM `messages_fts` WHERE `rowid` = old.`seq`;\nEND;\n--> statement-breakpoint\nCREATE TRIGGER `messages_fts_after_update` AFTER UPDATE OF `subject`, `from_name`, `from_email`, `snippet`, `text_body` ON `messages` BEGIN\n  DELETE FROM `messages_fts` WHERE `rowid` = old.`seq`;\n  INSERT INTO `messages_fts` (`rowid`, `subject`, `sender`, `snippet`, `body`)\n  VALUES (\n    new.`seq`,\n    new.`subject`,\n    coalesce(new.`from_name`, '') || ' ' || coalesce(new.`from_email`, ''),\n    new.`snippet`,\n    coalesce(new.`text_body`, '')\n  );\nEND;\n",
    m0002:
      "ALTER TABLE `ai_jobs` ADD `created_ts` integer DEFAULT 0 NOT NULL;--> statement-breakpoint\nALTER TABLE `ai_jobs` ADD `thread_id` text;--> statement-breakpoint\nALTER TABLE `ai_jobs` ADD `claimed_by` text;--> statement-breakpoint\nALTER TABLE `ai_jobs` ADD `lease_until_ts` integer;--> statement-breakpoint\nCREATE INDEX `ai_jobs_queue_idx` ON `ai_jobs` (`runner_location`,`status`,`created_ts`);--> statement-breakpoint\nCREATE INDEX `ai_jobs_pending_idx` ON `ai_jobs` (`user_id`,`kind`,`thread_id`,`status`);--> statement-breakpoint\nALTER TABLE `messages` ADD `normalized_subject` text;--> statement-breakpoint\nCREATE INDEX `messages_account_subject_idx` ON `messages` (`account_id`,`normalized_subject`,`date_ts`);--> statement-breakpoint\nUPDATE `ai_jobs` SET `created_ts` = CAST(ROUND((julianday(`created_at`) - 2440587.5) * 86400000) AS INTEGER), `thread_id` = json_extract(`input`, '$.threadId');\n--> statement-breakpoint\nUPDATE `ai_jobs` SET `lease_until_ts` = 0 WHERE `status` = 'running';\n",
    m0003: 'ALTER TABLE `threads` ADD `jira_actor` text;',
    m0004:
      "DROP INDEX `ai_jobs_pending_idx`;--> statement-breakpoint\nALTER TABLE `ai_jobs` ADD `source_message_id` text;--> statement-breakpoint\nCREATE UNIQUE INDEX `ai_jobs_active_source_idx` ON `ai_jobs` (`user_id`,`thread_id`,`kind`,`source_message_id`) WHERE status in ('queued', 'running') and source_message_id is not null;--> statement-breakpoint\nALTER TABLE `ai_results` ADD `source_message_id` text;",
    m0005:
      "ALTER TABLE `scheduled_sends` ADD `claimed_ts` integer;--> statement-breakpoint\nUPDATE `scheduled_sends` SET `status` = 'cancelled' WHERE `status` IN ('pending', 'sending') AND EXISTS (SELECT 1 FROM `scheduled_sends` AS `kept` WHERE `kept`.`draft_id` = `scheduled_sends`.`draft_id` AND `kept`.`status` IN ('pending', 'sending') AND (`kept`.`created_at` < `scheduled_sends`.`created_at` OR (`kept`.`created_at` = `scheduled_sends`.`created_at` AND `kept`.`id` < `scheduled_sends`.`id`)));--> statement-breakpoint\nCREATE UNIQUE INDEX `scheduled_sends_active_draft_idx` ON `scheduled_sends` (`draft_id`) WHERE status in ('pending', 'sending');\n",
    m0006:
      'CREATE TABLE `pending_work` (\n\t`account_id` text NOT NULL,\n\t`kind` text NOT NULL,\n\t`ref` text NOT NULL,\n\t`payload` text NOT NULL,\n\t`revision` text NOT NULL,\n\t`created_at` text NOT NULL,\n\tPRIMARY KEY(`account_id`, `kind`, `ref`),\n\tFOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade\n);\n--> statement-breakpoint\nCREATE INDEX `pending_work_order_idx` ON `pending_work` (`account_id`,`kind`,`created_at`);',
    m0007: 'ALTER TABLE `drafts` ADD `send_claimed_ts` integer;',
    m0008:
      'ALTER TABLE `drafts` ADD `send_renewed_ts` integer;--> statement-breakpoint\nALTER TABLE `scheduled_sends` ADD `renewed_ts` integer;',
    m0009:
      'CREATE TABLE `calendar_events` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`user_id` text NOT NULL,\n\t`account_id` text,\n\t`subscription_id` text,\n\t`series_key` text NOT NULL,\n\t`uid` text NOT NULL,\n\t`recurrence_key` text NOT NULL,\n\t`recurrence_id` text,\n\t`sequence` integer NOT NULL,\n\t`dtstamp` text,\n\t`method` text,\n\t`status` text NOT NULL,\n\t`summary` text NOT NULL,\n\t`location` text,\n\t`description` text,\n\t`organizer` text,\n\t`attendees` text NOT NULL,\n\t`my_partstat` text,\n\t`my_email` text,\n\t`all_day` integer NOT NULL,\n\t`starts_at` text NOT NULL,\n\t`starts_ts` integer NOT NULL,\n\t`ends_at` text NOT NULL,\n\t`recurring` integer NOT NULL,\n\t`range_ends_at` text,\n\t`range_ends_ts` integer,\n\t`ics` text NOT NULL,\n\t`message_id` text,\n\t`thread_id` text,\n\t`created_at` text NOT NULL,\n\t`updated_at` text NOT NULL,\n\tFOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade,\n\tFOREIGN KEY (`subscription_id`) REFERENCES `calendar_subscriptions`(`id`) ON UPDATE no action ON DELETE cascade,\n\tFOREIGN KEY (`message_id`) REFERENCES `messages`(`id`) ON UPDATE no action ON DELETE set null,\n\tFOREIGN KEY (`thread_id`) REFERENCES `threads`(`id`) ON UPDATE no action ON DELETE set null\n);\n--> statement-breakpoint\nCREATE UNIQUE INDEX `calendar_events_series_recurrence_unique` ON `calendar_events` (`series_key`,`recurrence_key`);--> statement-breakpoint\nCREATE INDEX `calendar_events_user_start_idx` ON `calendar_events` (`user_id`,`starts_ts`);--> statement-breakpoint\nCREATE INDEX `calendar_events_user_thread_idx` ON `calendar_events` (`user_id`,`thread_id`);--> statement-breakpoint\nCREATE INDEX `calendar_events_subscription_idx` ON `calendar_events` (`subscription_id`);--> statement-breakpoint\nCREATE TABLE `calendar_subscriptions` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`user_id` text NOT NULL,\n\t`name` text NOT NULL,\n\t`color` text NOT NULL,\n\t`host` text NOT NULL,\n\t`status` text NOT NULL,\n\t`last_error` text,\n\t`last_synced_at` text,\n\t`event_count` integer NOT NULL,\n\t`etag` text,\n\t`last_modified` text,\n\t`last_attempt_at` text,\n\t`last_attempt_ts` integer,\n\t`created_at` text NOT NULL,\n\t`updated_at` text NOT NULL\n);\n--> statement-breakpoint\nCREATE INDEX `calendar_subscriptions_user_idx` ON `calendar_subscriptions` (`user_id`,`created_at`);--> statement-breakpoint\nCREATE INDEX `calendar_subscriptions_attempt_idx` ON `calendar_subscriptions` (`last_attempt_ts`);',
    m0010:
      'PRAGMA foreign_keys=OFF;--> statement-breakpoint\nCREATE TABLE `__new_calendar_events` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`user_id` text NOT NULL,\n\t`account_id` text,\n\t`subscription_id` text,\n\t`series_key` text NOT NULL,\n\t`uid` text NOT NULL,\n\t`recurrence_key` text NOT NULL,\n\t`recurrence_id` text,\n\t`sequence` integer NOT NULL,\n\t`dtstamp` text,\n\t`method` text,\n\t`status` text NOT NULL,\n\t`summary` text NOT NULL,\n\t`location` text,\n\t`description` text,\n\t`organizer` text,\n\t`attendees` text NOT NULL,\n\t`my_partstat` text,\n\t`my_email` text,\n\t`all_day` integer NOT NULL,\n\t`starts_at` text NOT NULL,\n\t`starts_ts` integer NOT NULL,\n\t`ends_at` text NOT NULL,\n\t`recurring` integer NOT NULL,\n\t`range_ends_at` text,\n\t`range_ends_ts` integer,\n\t`ics` text NOT NULL,\n\t`message_id` text,\n\t`thread_id` text,\n\t`created_at` text NOT NULL,\n\t`updated_at` text NOT NULL,\n\tFOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade,\n\tFOREIGN KEY (`subscription_id`) REFERENCES `calendar_subscriptions`(`id`) ON UPDATE no action ON DELETE cascade\n);\n--> statement-breakpoint\nINSERT INTO `__new_calendar_events`("id", "user_id", "account_id", "subscription_id", "series_key", "uid", "recurrence_key", "recurrence_id", "sequence", "dtstamp", "method", "status", "summary", "location", "description", "organizer", "attendees", "my_partstat", "my_email", "all_day", "starts_at", "starts_ts", "ends_at", "recurring", "range_ends_at", "range_ends_ts", "ics", "message_id", "thread_id", "created_at", "updated_at") SELECT "id", "user_id", "account_id", "subscription_id", "series_key", "uid", "recurrence_key", "recurrence_id", "sequence", "dtstamp", "method", "status", "summary", "location", "description", "organizer", "attendees", "my_partstat", "my_email", "all_day", "starts_at", "starts_ts", "ends_at", "recurring", "range_ends_at", "range_ends_ts", "ics", "message_id", "thread_id", "created_at", "updated_at" FROM `calendar_events`;--> statement-breakpoint\nDROP TABLE `calendar_events`;--> statement-breakpoint\nALTER TABLE `__new_calendar_events` RENAME TO `calendar_events`;--> statement-breakpoint\nPRAGMA foreign_keys=ON;--> statement-breakpoint\nCREATE UNIQUE INDEX `calendar_events_series_recurrence_unique` ON `calendar_events` (`series_key`,`recurrence_key`);--> statement-breakpoint\nCREATE INDEX `calendar_events_user_start_idx` ON `calendar_events` (`user_id`,`starts_ts`);--> statement-breakpoint\nCREATE INDEX `calendar_events_user_thread_idx` ON `calendar_events` (`user_id`,`thread_id`);--> statement-breakpoint\nCREATE INDEX `calendar_events_subscription_idx` ON `calendar_events` (`subscription_id`);',
    m0011:
      "INSERT INTO `pending_work` (`account_id`, `kind`, `ref`, `payload`, `revision`, `created_at`)\nSELECT\n  `account_id`,\n  'calendar-backfill',\n  `id`,\n  json_object('mailboxId', `id`, 'afterUid', 0),\n  lower(hex(randomblob(16))),\n  strftime('%Y-%m-%dT%H:%M:%fZ', 'now')\nFROM `mailboxes`\nWHERE `role` NOT IN ('drafts', 'spam')\nON CONFLICT DO NOTHING;\n",
    m0012:
      'CREATE TABLE `google_calendar_connections` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`user_id` text NOT NULL,\n\t`email` text NOT NULL,\n\t`account_id` text,\n\t`status` text NOT NULL,\n\t`last_error` text,\n\t`last_synced_at` text,\n\t`last_attempt_at` text,\n\t`last_attempt_ts` integer,\n\t`created_at` text NOT NULL,\n\t`updated_at` text NOT NULL\n);\n--> statement-breakpoint\nCREATE UNIQUE INDEX `google_calendar_connections_user_email_unique` ON `google_calendar_connections` (`user_id`,`email`);--> statement-breakpoint\nCREATE INDEX `google_calendar_connections_attempt_idx` ON `google_calendar_connections` (`last_attempt_ts`);--> statement-breakpoint\nCREATE TABLE `google_calendars` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`user_id` text NOT NULL,\n\t`connection_id` text NOT NULL,\n\t`remote_id` text NOT NULL,\n\t`name` text NOT NULL,\n\t`color` text NOT NULL,\n\t`enabled` integer NOT NULL,\n\t`is_primary` integer NOT NULL,\n\t`access_role` text NOT NULL,\n\t`time_zone` text,\n\t`status` text NOT NULL,\n\t`last_error` text,\n\t`last_synced_at` text,\n\t`sync_token` text,\n\t`created_at` text NOT NULL,\n\t`updated_at` text NOT NULL,\n\tFOREIGN KEY (`connection_id`) REFERENCES `google_calendar_connections`(`id`) ON UPDATE no action ON DELETE cascade\n);\n--> statement-breakpoint\nCREATE UNIQUE INDEX `google_calendars_connection_remote_unique` ON `google_calendars` (`connection_id`,`remote_id`);--> statement-breakpoint\nCREATE INDEX `google_calendars_user_idx` ON `google_calendars` (`user_id`);--> statement-breakpoint\nALTER TABLE `calendar_events` ADD `google_calendar_id` text REFERENCES google_calendars(id) ON DELETE cascade;--> statement-breakpoint\nALTER TABLE `calendar_events` ADD `remote_id` text;--> statement-breakpoint\nALTER TABLE `calendar_events` ADD `remote_etag` text;--> statement-breakpoint\nCREATE INDEX `calendar_events_google_remote_idx` ON `calendar_events` (`google_calendar_id`,`remote_id`);',
    m0013: 'ALTER TABLE `calendar_events` ADD `revision` integer DEFAULT 1 NOT NULL;',
    m0014:
      'ALTER TABLE `accounts` ADD `sender_name` text;--> statement-breakpoint\nUPDATE `accounts` SET `sender_name` = `display_name`;\n',
    m0015:
      'ALTER TABLE `calendar_events` ADD `this_and_future` integer DEFAULT false NOT NULL;--> statement-breakpoint\nALTER TABLE `calendar_events` ADD `ends_series` integer DEFAULT false NOT NULL;--> statement-breakpoint\nALTER TABLE `calendar_events` ADD `range_sequence` integer;--> statement-breakpoint\nALTER TABLE `calendar_events` ADD `range_dtstamp` text;',
    m0016:
      "UPDATE `calendar_events` SET `recurrence_key` = `recurrence_id` || ';RANGE=THISANDFUTURE' WHERE `this_and_future` = 1 AND `recurrence_id` IS NOT NULL;--> statement-breakpoint\nINSERT INTO `calendar_events` (`id`, `user_id`, `account_id`, `subscription_id`, `google_calendar_id`, `remote_id`, `remote_etag`, `series_key`, `uid`, `recurrence_key`, `recurrence_id`, `this_and_future`, `ends_series`, `sequence`, `dtstamp`, `method`, `status`, `summary`, `location`, `description`, `organizer`, `attendees`, `my_partstat`, `my_email`, `all_day`, `starts_at`, `starts_ts`, `ends_at`, `recurring`, `range_ends_at`, `range_ends_ts`, `ics`, `message_id`, `thread_id`, `created_at`, `updated_at`, `revision`)\nSELECT 'cev_' || lower(hex(randomblob(16))), `source`.`user_id`, `source`.`account_id`, `source`.`subscription_id`, `source`.`google_calendar_id`, NULL, NULL, `source`.`series_key`, `source`.`uid`, `source`.`recurrence_id`, `source`.`recurrence_id`, 0, 0, `source`.`sequence`, `source`.`dtstamp`, `source`.`method`, 'cancelled', `source`.`summary`, `source`.`location`, `source`.`description`, `source`.`organizer`, `source`.`attendees`, `source`.`my_partstat`, `source`.`my_email`, `source`.`all_day`, `source`.`starts_at`, `source`.`starts_ts`, `source`.`ends_at`, 0, CASE WHEN `source`.`all_day` = 1 THEN strftime('%Y-%m-%dT%H:%M:%fZ', `source`.`ends_at`, '+1 day') ELSE `source`.`ends_at` END, (CAST(strftime('%s', `source`.`ends_at`) AS INTEGER) + CASE WHEN `source`.`all_day` = 1 THEN 86400 ELSE 0 END) * 1000, `source`.`ics`, `source`.`message_id`, `source`.`thread_id`, `source`.`created_at`, `source`.`updated_at`, 1\nFROM `calendar_events` AS `source`\nWHERE `source`.`this_and_future` = 1 AND `source`.`recurrence_id` IS NOT NULL AND (\n  (`source`.`ends_series` = 0 AND `source`.`status` = 'cancelled' AND NOT EXISTS (SELECT 1 FROM `calendar_events` AS `master` WHERE `master`.`series_key` = `source`.`series_key` AND `master`.`recurrence_key` = '' AND `master`.`status` = 'cancelled'))\n  OR (`source`.`ends_series` = 1 AND `source`.`range_sequence` IS NOT NULL AND (`source`.`range_sequence` <> `source`.`sequence` OR coalesce(`source`.`range_dtstamp`, '') <> coalesce(`source`.`dtstamp`, '')))\n);--> statement-breakpoint\nUPDATE `calendar_events` SET `status` = CASE WHEN upper(`ics`) LIKE '%' || char(10) || 'STATUS:TENTATIVE%' THEN 'tentative' ELSE 'confirmed' END, `method` = 'REQUEST', `sequence` = coalesce(`range_sequence`, `sequence`), `dtstamp` = CASE WHEN `range_sequence` IS NULL THEN `dtstamp` ELSE `range_dtstamp` END, `revision` = `revision` + 1\nWHERE `this_and_future` = 1 AND `ends_series` = 0 AND `status` = 'cancelled' AND `recurrence_id` IS NOT NULL AND NOT EXISTS (SELECT 1 FROM `calendar_events` AS `master` WHERE `master`.`series_key` = `calendar_events`.`series_key` AND `master`.`recurrence_key` = '' AND `master`.`status` = 'cancelled');--> statement-breakpoint\nUPDATE `calendar_events` SET `sequence` = `range_sequence`, `dtstamp` = `range_dtstamp`, `revision` = `revision` + 1\nWHERE `this_and_future` = 1 AND `ends_series` = 1 AND `range_sequence` IS NOT NULL AND (`range_sequence` <> `sequence` OR coalesce(`range_dtstamp`, '') <> coalesce(`dtstamp`, ''));--> statement-breakpoint\nALTER TABLE `calendar_events` DROP COLUMN `range_sequence`;--> statement-breakpoint\nALTER TABLE `calendar_events` DROP COLUMN `range_dtstamp`;\n",
    m0017:
      "UPDATE `calendar_events` SET `recurrence_key` = `recurrence_id` || ';RANGE=THISANDFUTURE;CUT' WHERE `this_and_future` = 1 AND `ends_series` = 1 AND `recurrence_id` IS NOT NULL;",
    m0018:
      "UPDATE `calendar_events` SET\n  `status` = CASE WHEN upper(`ics`) LIKE '%' || char(10) || 'STATUS:TENTATIVE%' THEN 'tentative' ELSE 'confirmed' END,\n  `method` = 'REQUEST',\n  `sequence` = CASE WHEN instr(upper(`ics`), char(10) || 'SEQUENCE:') = 0 THEN 0 ELSE CAST(rtrim(substr(substr(`ics`, instr(upper(`ics`), char(10) || 'SEQUENCE:') + 10), 1, instr(substr(`ics`, instr(upper(`ics`), char(10) || 'SEQUENCE:') + 10) || char(10), char(10)) - 1), char(13)) AS INTEGER) END,\n  `dtstamp` = CASE WHEN instr(upper(`ics`), char(10) || 'DTSTAMP:') > 0 AND upper(substr(`ics`, instr(upper(`ics`), char(10) || 'DTSTAMP:') + 9, 16)) GLOB '[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]T[0-9][0-9][0-9][0-9][0-9][0-9]Z' THEN\n    substr(`ics`, instr(upper(`ics`), char(10) || 'DTSTAMP:') + 9, 4) || '-' || substr(`ics`, instr(upper(`ics`), char(10) || 'DTSTAMP:') + 13, 2) || '-' || substr(`ics`, instr(upper(`ics`), char(10) || 'DTSTAMP:') + 15, 2) || 'T' || substr(`ics`, instr(upper(`ics`), char(10) || 'DTSTAMP:') + 18, 2) || ':' || substr(`ics`, instr(upper(`ics`), char(10) || 'DTSTAMP:') + 20, 2) || ':' || substr(`ics`, instr(upper(`ics`), char(10) || 'DTSTAMP:') + 22, 2) || '.000Z'\n    ELSE NULL END,\n  `revision` = `revision` + 1\nWHERE `recurrence_key` = '' AND `account_id` IS NOT NULL AND `status` = 'cancelled' AND `method` = 'CANCEL' AND `message_id` IS NOT NULL\n  AND EXISTS (SELECT 1 FROM `calendar_events` AS `cut` WHERE `cut`.`series_key` = `calendar_events`.`series_key` AND `cut`.`this_and_future` = 1 AND `cut`.`ends_series` = 1 AND `cut`.`message_id` = `calendar_events`.`message_id` AND `cut`.`recurrence_id` <= `calendar_events`.`starts_at`);\n",
    m0019:
      "DELETE FROM `pending_work` WHERE `kind` = 'calendar-reply';--> statement-breakpoint\nINSERT INTO `pending_work` (`account_id`, `kind`, `ref`, `payload`, `revision`, `created_at`)\nSELECT\n  `account_id`,\n  'calendar-rebuild',\n  `id`,\n  json_object('mailboxId', `id`, 'afterUid', 0),\n  lower(hex(randomblob(16))),\n  strftime('%Y-%m-%dT%H:%M:%fZ', 'now')\nFROM `mailboxes`\nWHERE `role` NOT IN ('drafts', 'spam')\nON CONFLICT DO NOTHING;\n",
    m0020:
      'ALTER TABLE `sync_state` ADD `initial_floor_uid` integer;--> statement-breakpoint\nALTER TABLE `sync_state` ADD `initial_cutoff` text;',
    m0021:
      'CREATE TABLE `automation_runs` (\n\t`automation_id` text NOT NULL,\n\t`message_id` text NOT NULL,\n\t`user_id` text NOT NULL,\n\t`created_at` text NOT NULL,\n\tPRIMARY KEY(`automation_id`, `message_id`),\n\tFOREIGN KEY (`automation_id`) REFERENCES `automations`(`id`) ON UPDATE no action ON DELETE cascade\n);\n--> statement-breakpoint\nCREATE TABLE `automations` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`user_id` text NOT NULL,\n\t`account_id` text,\n\t`name` text NOT NULL,\n\t`enabled` integer NOT NULL,\n\t`position` integer NOT NULL,\n\t`preset` text,\n\t`conditions` text NOT NULL,\n\t`ai` text NOT NULL,\n\t`actions` text NOT NULL,\n\tFOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade\n);\n--> statement-breakpoint\nCREATE INDEX `automations_user_position_idx` ON `automations` (`user_id`,`position`);--> statement-breakpoint\nCREATE UNIQUE INDEX `automations_user_preset_idx` ON `automations` (`user_id`,`preset`) WHERE preset is not null;--> statement-breakpoint\nALTER TABLE `ai_jobs` ADD `model` text;--> statement-breakpoint\nALTER TABLE `ai_jobs` ADD `effort` text;',
    m0022: 'ALTER TABLE `splits` ADD `hide_tasks` integer DEFAULT false NOT NULL;',
    m0023:
      "ALTER TABLE `labels` ADD `kind` text DEFAULT 'keyword' NOT NULL;--> statement-breakpoint\nALTER TABLE `labels` ADD `remote_name` text DEFAULT '' NOT NULL;--> statement-breakpoint\nUPDATE `labels` SET `remote_name` = `name`;--> statement-breakpoint\nCREATE UNIQUE INDEX `labels_account_kind_remote_unique` ON `labels` (`account_id`,`kind`,`remote_name`);--> statement-breakpoint\nALTER TABLE `mailboxes` ADD `subscribed` integer DEFAULT true NOT NULL;--> statement-breakpoint\nALTER TABLE `mailboxes` ADD `uid_validity` integer;--> statement-breakpoint\nALTER TABLE `messages` ADD `email_id` text;--> statement-breakpoint\nCREATE INDEX `messages_account_email_idx` ON `messages` (`account_id`,`email_id`);--> statement-breakpoint\nALTER TABLE `sync_state` ADD `uid_next` integer;--> statement-breakpoint\nALTER TABLE `sync_state` ADD `message_count` integer;",
    m0024:
      "UPDATE `automations` SET `actions` = (\n  SELECT json_group_array(json_object('type', `ordered`.`value`))\n  FROM (SELECT `value` FROM json_each(`automations`.`actions`) ORDER BY `key`) AS `ordered`\n) WHERE json_type(`actions`, '$[0]') = 'text';\n",
    m0025:
      "DROP INDEX `labels_account_name_unique`;--> statement-breakpoint\nALTER TABLE `labels` ADD `name_key` text DEFAULT '' NOT NULL;--> statement-breakpoint\nUPDATE `labels` SET `name_key` = lower(`name`);--> statement-breakpoint\nUPDATE `labels` SET `name_key` = `name_key` || char(1) || `id` WHERE EXISTS (SELECT 1 FROM `labels` AS `other` WHERE `other`.`account_id` = `labels`.`account_id` AND `other`.`name_key` = `labels`.`name_key` AND `other`.`id` < `labels`.`id`);--> statement-breakpoint\nCREATE UNIQUE INDEX `labels_account_name_key_unique` ON `labels` (`account_id`,`name_key`);",
    m0026:
      'CREATE TABLE `removed_automation_presets` (\n\t`user_id` text NOT NULL,\n\t`preset` text NOT NULL,\n\tPRIMARY KEY(`user_id`, `preset`)\n);\n',
    m0027:
      "INSERT INTO `pending_work` (`account_id`, `kind`, `ref`, `payload`, `revision`, `created_at`)\nSELECT\n  `account_id`,\n  'body-repair',\n  `id`,\n  json_object('mailboxId', `id`, 'afterUid', 0),\n  lower(hex(randomblob(16))),\n  strftime('%Y-%m-%dT%H:%M:%fZ', 'now')\nFROM `mailboxes`\nWHERE EXISTS (\n  SELECT 1 FROM `messages`\n  WHERE `messages`.`mailbox_id` = `mailboxes`.`id`\n    AND (\n      instr(`messages`.`text_body`, char(65533)) > 0\n      OR instr(`messages`.`html_body`, char(65533)) > 0\n      OR instr(`messages`.`snippet`, char(65533)) > 0\n    )\n)\nON CONFLICT DO NOTHING;\n",
    m0028:
      'CREATE INDEX `messages_mailbox_thread_idx` ON `messages` (`mailbox_id`,`thread_id`);--> statement-breakpoint\nCREATE INDEX `threads_user_order_idx` ON `threads` (`user_id`,`last_message_ts`,`id`);--> statement-breakpoint\nCREATE INDEX `threads_account_order_idx` ON `threads` (`account_id`,`last_message_ts`,`id`);',
    m0029:
      "CREATE TABLE `history_backfill` (\n\t`mailbox_id` text PRIMARY KEY NOT NULL,\n\t`account_id` text NOT NULL,\n\t`uid_validity` integer NOT NULL,\n\t`below_uid` integer NOT NULL,\n\t`done_at` text,\n\t`updated_at` text NOT NULL,\n\tFOREIGN KEY (`mailbox_id`) REFERENCES `mailboxes`(`id`) ON UPDATE no action ON DELETE cascade,\n\tFOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade\n);\n--> statement-breakpoint\nCREATE INDEX `history_backfill_account_idx` ON `history_backfill` (`account_id`);--> statement-breakpoint\nALTER TABLE `messages` ADD `body_state` text DEFAULT 'local' NOT NULL;--> statement-breakpoint\nCREATE INDEX `messages_account_reply_idx` ON `messages` (`account_id`,`in_reply_to`);--> statement-breakpoint\nCREATE INDEX `messages_account_body_date_idx` ON `messages` (`account_id`,`body_state`,`date_ts`);",
    m0030: 'ALTER TABLE `history_backfill` ADD `flag_scan_offset` integer DEFAULT 0 NOT NULL;',
    m0031: 'ALTER TABLE `threads` ADD `marked_done` integer DEFAULT false NOT NULL;',
    m0032:
      "ALTER TABLE `automations` ADD `match` text DEFAULT 'all' NOT NULL;--> statement-breakpoint\nALTER TABLE `automations` ADD `exceptions` text DEFAULT '[]' NOT NULL;",
    m0033:
      'CREATE TABLE `automation_activity` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`user_id` text NOT NULL,\n\t`automation_id` text NOT NULL,\n\t`account_id` text NOT NULL,\n\t`thread_id` text NOT NULL,\n\t`message_id` text NOT NULL,\n\t`source` text NOT NULL,\n\t`sender` text,\n\t`subject` text NOT NULL,\n\t`actions` text NOT NULL,\n\t`failed_count` integer NOT NULL,\n\t`created_at` text NOT NULL,\n\t`created_ts` integer NOT NULL,\n\t`undone_at` text,\n\tFOREIGN KEY (`automation_id`) REFERENCES `automations`(`id`) ON UPDATE no action ON DELETE cascade,\n\tFOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade\n);\n--> statement-breakpoint\nCREATE INDEX `automation_activity_user_automation_created_idx` ON `automation_activity` (`user_id`,`automation_id`,`created_ts`);',
    m0034:
      "ALTER TABLE `splits` ADD `match` text DEFAULT 'any' NOT NULL;--> statement-breakpoint\nALTER TABLE `splits` ADD `exceptions` text DEFAULT '[]' NOT NULL;",
    m0035: "ALTER TABLE `tasks` ADD `priority` text DEFAULT 'none' NOT NULL;",
    m0036:
      'CREATE TABLE `task_system_connections` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`user_id` text NOT NULL,\n\t`provider` text NOT NULL,\n\t`label` text NOT NULL,\n\t`site_url` text NOT NULL,\n\t`account_name` text NOT NULL,\n\t`external_account_id` text NOT NULL,\n\t`status` text NOT NULL,\n\t`last_error` text,\n\t`created_at` text NOT NULL,\n\t`updated_at` text NOT NULL\n);\n--> statement-breakpoint\nCREATE UNIQUE INDEX `task_system_connections_account_unique` ON `task_system_connections` (`user_id`,`provider`,`site_url`,`external_account_id`);',
    m0037:
      'CREATE TABLE `message_aliases` (\n\t`alias_id` text PRIMARY KEY NOT NULL,\n\t`message_id` text NOT NULL,\n\tFOREIGN KEY (`message_id`) REFERENCES `messages`(`id`) ON UPDATE no action ON DELETE cascade\n);\n--> statement-breakpoint\nCREATE TABLE `message_placements` (\n\t`message_id` text NOT NULL,\n\t`mailbox_id` text NOT NULL,\n\t`uid` integer NOT NULL,\n\tPRIMARY KEY(`message_id`, `mailbox_id`),\n\tFOREIGN KEY (`message_id`) REFERENCES `messages`(`id`) ON UPDATE no action ON DELETE cascade,\n\tFOREIGN KEY (`mailbox_id`) REFERENCES `mailboxes`(`id`) ON UPDATE no action ON DELETE cascade\n);\n--> statement-breakpoint\nCREATE UNIQUE INDEX `message_placements_mailbox_uid_unique` ON `message_placements` (`mailbox_id`,`uid`) WHERE uid > 0;--> statement-breakpoint\nCREATE INDEX `message_placements_mailbox_uid_idx` ON `message_placements` (`mailbox_id`,`uid`,`message_id`);--> statement-breakpoint\nINSERT INTO `message_placements` (`message_id`, `mailbox_id`, `uid`)\nSELECT `id`, `mailbox_id`, `uid` FROM `messages`;\n',
    m0038:
      "ALTER TABLE `messages` ADD `jira_effects_at` text;--> statement-breakpoint\nALTER TABLE `messages` ADD `invite_effects_at` text;--> statement-breakpoint\nDROP INDEX `messages_mailbox_uid_unique`;--> statement-breakpoint\nCREATE UNIQUE INDEX `messages_mailbox_uid_unique` ON `messages` (`mailbox_id`,`uid`) WHERE uid > 0;--> statement-breakpoint\nUPDATE `messages` SET\n  `jira_effects_at` = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),\n  `invite_effects_at` = CASE WHEN EXISTS (\n    SELECT 1 FROM `message_placements` mp\n    INNER JOIN `mailboxes` mb ON mb.`id` = mp.`mailbox_id`\n    WHERE mp.`message_id` = `messages`.`id` AND mb.`role` NOT IN ('drafts', 'spam', 'custom')\n  ) THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now') END\nWHERE EXISTS (\n  SELECT 1 FROM `message_placements` mp\n  INNER JOIN `mailboxes` mb ON mb.`id` = mp.`mailbox_id`\n  WHERE mp.`message_id` = `messages`.`id` AND mb.`role` NOT IN ('spam', 'custom')\n);\n",
    m0039:
      "CREATE INDEX `message_aliases_message_idx` ON `message_aliases` (`message_id`);--> statement-breakpoint\nINSERT INTO `pending_work` (`account_id`, `kind`, `ref`, `payload`, `revision`, `created_at`)\nSELECT `id`, 'copy-merge', 'account', json_object(), lower(hex(randomblob(16))), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')\nFROM `accounts` WHERE true\nON CONFLICT (`account_id`, `kind`, `ref`) DO NOTHING;\n",
    m0040:
      'ALTER TABLE `accounts` ADD `sort_order` integer DEFAULT 0 NOT NULL;--> statement-breakpoint\nUPDATE `accounts` SET `sort_order` = (\n  SELECT count(*) FROM `accounts` AS `earlier`\n  WHERE `earlier`.`user_id` = `accounts`.`user_id`\n    AND (\n      `earlier`.`created_at` < `accounts`.`created_at`\n      OR (`earlier`.`created_at` = `accounts`.`created_at` AND `earlier`.`id` < `accounts`.`id`)\n    )\n);\n',
    m0041: 'ALTER TABLE `threads` ADD `last_sender` text;',
    m0042:
      'CREATE TABLE `sync_retry` (\n\t`mailbox_id` text NOT NULL,\n\t`kind` text NOT NULL,\n\t`uid` integer NOT NULL,\n\t`account_id` text NOT NULL,\n\t`uid_validity` integer NOT NULL,\n\t`message_id` text,\n\t`retries` integer NOT NULL,\n\t`passes` integer NOT NULL,\n\t`reason` text NOT NULL,\n\t`updated_at` text NOT NULL,\n\tPRIMARY KEY(`mailbox_id`, `kind`, `uid`),\n\tFOREIGN KEY (`mailbox_id`) REFERENCES `mailboxes`(`id`) ON UPDATE no action ON DELETE cascade,\n\tFOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade\n);\n',
    m0043:
      "CREATE INDEX `messages_user_attachments_idx` ON `messages` (`user_id`,`attachments`) WHERE attachments != '[]';",
    m0044:
      'CREATE TABLE `chat_connections` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`provider` text NOT NULL,\n\t`external_workspace_id` text NOT NULL,\n\t`workspace_name` text NOT NULL,\n\t`workspace_url` text NOT NULL,\n\t`workspace_icon_url` text,\n\t`self_member_id` text NOT NULL,\n\t`self_name` text NOT NULL,\n\t`status` text NOT NULL,\n\t`last_error` text,\n\t`can_write` integer NOT NULL,\n\t`agent_access` integer DEFAULT false NOT NULL,\n\t`show_all` integer NOT NULL,\n\t`created_at` text NOT NULL,\n\t`updated_at` text NOT NULL\n);\n--> statement-breakpoint\nCREATE TABLE `chat_conversations` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`connection_id` text NOT NULL,\n\t`kind` text NOT NULL,\n\t`name` text NOT NULL,\n\t`topic` text,\n\t`member_id` text,\n\t`muted` integer NOT NULL,\n\t`archived` integer NOT NULL,\n\t`visible` integer DEFAULT false NOT NULL,\n\t`last_read_ts` text,\n\t`latest_ts` text,\n\t`latest_sent_at` text,\n\t`latest_sent_at_ts` integer,\n\t`latest_author_name` text,\n\t`latest_text` text,\n\t`unread_count` integer DEFAULT 0 NOT NULL,\n\t`mention_count` integer DEFAULT 0 NOT NULL,\n\tFOREIGN KEY (`connection_id`) REFERENCES `chat_connections`(`id`) ON UPDATE no action ON DELETE cascade\n);\n--> statement-breakpoint\nCREATE INDEX `chat_conversations_order_idx` ON `chat_conversations` (`latest_ts`,`id`);--> statement-breakpoint\nCREATE INDEX `chat_conversations_connection_order_idx` ON `chat_conversations` (`connection_id`,`latest_ts`,`id`);--> statement-breakpoint\nCREATE TABLE `chat_emoji` (\n\t`connection_id` text NOT NULL,\n\t`name` text NOT NULL,\n\t`url` text NOT NULL,\n\tPRIMARY KEY(`connection_id`, `name`),\n\tFOREIGN KEY (`connection_id`) REFERENCES `chat_connections`(`id`) ON UPDATE no action ON DELETE cascade\n);\n--> statement-breakpoint\nCREATE TABLE `chat_members` (\n\t`connection_id` text NOT NULL,\n\t`id` text NOT NULL,\n\t`display_name` text NOT NULL,\n\t`avatar_url` text,\n\t`is_bot` integer NOT NULL,\n\t`is_self` integer NOT NULL,\n\tPRIMARY KEY(`connection_id`, `id`),\n\tFOREIGN KEY (`connection_id`) REFERENCES `chat_connections`(`id`) ON UPDATE no action ON DELETE cascade\n);\n--> statement-breakpoint\nCREATE TABLE `chat_messages` (\n\t`seq` integer PRIMARY KEY NOT NULL,\n\t`id` text NOT NULL,\n\t`conversation_id` text NOT NULL,\n\t`ts` text NOT NULL,\n\t`thread_ts` text,\n\t`root_ts` text NOT NULL,\n\t`in_channel` integer NOT NULL,\n\t`author_id` text,\n\t`author_name` text NOT NULL,\n\t`author_avatar_url` text,\n\t`sent_at` text NOT NULL,\n\t`sent_at_ts` integer NOT NULL,\n\t`edited_at` text,\n\t`text` text NOT NULL,\n\t`blocks` text NOT NULL,\n\t`reactions` text NOT NULL,\n\t`files` text NOT NULL,\n\t`reply_count` integer NOT NULL,\n\t`latest_reply_at` text,\n\t`is_own` integer NOT NULL,\n\t`is_system` integer NOT NULL,\n\t`also_in_channel` integer NOT NULL,\n\t`mentions_self` integer NOT NULL,\n\tFOREIGN KEY (`conversation_id`) REFERENCES `chat_conversations`(`id`) ON UPDATE no action ON DELETE cascade\n);\n--> statement-breakpoint\nCREATE UNIQUE INDEX `chat_messages_id_unique` ON `chat_messages` (`id`);--> statement-breakpoint\nCREATE INDEX `chat_messages_channel_idx` ON `chat_messages` (`conversation_id`,`in_channel`,`ts`);--> statement-breakpoint\nCREATE INDEX `chat_messages_thread_idx` ON `chat_messages` (`conversation_id`,`root_ts`,`ts`);--> statement-breakpoint\nCREATE INDEX `chat_messages_sent_idx` ON `chat_messages` (`sent_at_ts`);--> statement-breakpoint\nCREATE TABLE `chat_sync_states` (\n\t`conversation_id` text PRIMARY KEY NOT NULL,\n\t`newest_ts` text,\n\t`oldest_ts` text,\n\t`history_complete` integer NOT NULL,\n\t`synced_at` text NOT NULL,\n\tFOREIGN KEY (`conversation_id`) REFERENCES `chat_conversations`(`id`) ON UPDATE no action ON DELETE cascade\n);\n',
    m0045:
      "CREATE VIRTUAL TABLE `chat_messages_fts` USING fts5(\n  `author`,\n  `body`,\n  tokenize = 'unicode61 remove_diacritics 2'\n);\n--> statement-breakpoint\nINSERT INTO `chat_messages_fts` (`rowid`, `author`, `body`)\nSELECT `seq`, `author_name`, `text` FROM `chat_messages`;\n--> statement-breakpoint\nCREATE TRIGGER `chat_messages_fts_after_insert` AFTER INSERT ON `chat_messages` BEGIN\n  INSERT INTO `chat_messages_fts` (`rowid`, `author`, `body`)\n  VALUES (new.`seq`, new.`author_name`, new.`text`);\nEND;\n--> statement-breakpoint\nCREATE TRIGGER `chat_messages_fts_after_delete` AFTER DELETE ON `chat_messages` BEGIN\n  DELETE FROM `chat_messages_fts` WHERE `rowid` = old.`seq`;\nEND;\n--> statement-breakpoint\nCREATE TRIGGER `chat_messages_fts_after_update` AFTER UPDATE OF `author_name`, `text` ON `chat_messages`\nWHEN old.`author_name` IS NOT new.`author_name` OR old.`text` IS NOT new.`text` BEGIN\n  DELETE FROM `chat_messages_fts` WHERE `rowid` = old.`seq`;\n  INSERT INTO `chat_messages_fts` (`rowid`, `author`, `body`)\n  VALUES (new.`seq`, new.`author_name`, new.`text`);\nEND;\n",
    m0046:
      'ALTER TABLE `chat_messages` ADD `awaits_owner` integer DEFAULT false NOT NULL;--> statement-breakpoint\nCREATE INDEX `chat_messages_awaiting_idx` ON `chat_messages` (`awaits_owner`,`ts`);',
    m0047:
      "CREATE TABLE `chat_thread_reads` (\n\t`conversation_id` text NOT NULL,\n\t`root_ts` text NOT NULL,\n\t`last_read_ts` text NOT NULL,\n\tPRIMARY KEY(`conversation_id`, `root_ts`),\n\tFOREIGN KEY (`conversation_id`) REFERENCES `chat_conversations`(`id`) ON UPDATE no action ON DELETE cascade\n);\n--> statement-breakpoint\nCREATE INDEX `chat_thread_reads_position_idx` ON `chat_thread_reads` (`last_read_ts`);--> statement-breakpoint\nALTER TABLE `chat_connections` ADD `replies_since` text;--> statement-breakpoint\nUPDATE `chat_connections` SET `replies_since` = strftime('%Y-%m-%dT%H:%M:%fZ', 'now');\n",
  },
};
