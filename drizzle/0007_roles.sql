CREATE TABLE `board_change` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`board_id` text NOT NULL,
	`user_id` text NOT NULL,
	`text` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`board_id`) REFERENCES `board`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `board_change_board_idx` ON `board_change` (`board_id`,`id`);--> statement-breakpoint
CREATE INDEX `board_change_date_idx` ON `board_change` (`created_at`);--> statement-breakpoint
ALTER TABLE `access_request` ADD `role` text DEFAULT 'viewer' NOT NULL;--> statement-breakpoint
ALTER TABLE `board` ADD `editors_delete_cards` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `board` ADD `editors_manage_lists` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `board` ADD `editors_manage_labels` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `board` ADD `editors_change_look` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `board_viewer` ADD `role` text DEFAULT 'viewer' NOT NULL;--> statement-breakpoint
ALTER TABLE `card` ADD `version` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `card` ADD `changed_by` text REFERENCES user(id) ON DELETE set null;--> statement-breakpoint
ALTER TABLE `card` ADD `changed_at` integer;