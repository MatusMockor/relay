CREATE TABLE "sync_retry" (
	"mailbox_id" text NOT NULL,
	"kind" text NOT NULL,
	"uid" bigint NOT NULL,
	"user_id" text NOT NULL,
	"account_id" text NOT NULL,
	"uid_validity" bigint NOT NULL,
	"message_id" text,
	"retries" integer NOT NULL,
	"passes" integer NOT NULL,
	"reason" text NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "sync_retry_mailbox_id_kind_uid_pk" PRIMARY KEY("mailbox_id","kind","uid")
);
--> statement-breakpoint
ALTER TABLE "sync_retry" ADD CONSTRAINT "sync_retry_mailbox_id_mailboxes_id_fk" FOREIGN KEY ("mailbox_id") REFERENCES "public"."mailboxes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sync_retry" ADD CONSTRAINT "sync_retry_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sync_retry" ADD CONSTRAINT "sync_retry_account_id_mail_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."mail_accounts"("id") ON DELETE cascade ON UPDATE no action;