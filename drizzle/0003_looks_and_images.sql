CREATE TABLE `image` (
	`id` text PRIMARY KEY NOT NULL,
	`board_id` text NOT NULL,
	`card_id` text,
	`data` blob NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`board_id`) REFERENCES `board`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`card_id`) REFERENCES `card`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `image_card_id_unique` ON `image` (`card_id`);--> statement-breakpoint
CREATE INDEX `image_board_idx` ON `image` (`board_id`);--> statement-breakpoint
ALTER TABLE `board` ADD `cover` text;--> statement-breakpoint
ALTER TABLE `board` ADD `icon` text;--> statement-breakpoint
ALTER TABLE `card` ADD `sticker` text;--> statement-breakpoint
ALTER TABLE `card` ADD `color` text;--> statement-breakpoint
ALTER TABLE `list` ADD `icon` text;