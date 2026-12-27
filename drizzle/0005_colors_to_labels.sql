-- Written by hand: cards used to have one color. Each color used on a board becomes a label.
INSERT INTO `label` (`id`, `board_id`, `name`, `color`)
SELECT lower(hex(randomblob(16))), `board_id`,
	CASE `color` WHEN 'sky' THEN 'Sky blue' ELSE upper(substr(`color`, 1, 1)) || substr(`color`, 2) END,
	`color`
FROM (
	SELECT DISTINCT `list`.`board_id`, `card`.`color`
	FROM `card` JOIN `list` ON `list`.`id` = `card`.`list_id`
	WHERE `card`.`color` IS NOT NULL
);
--> statement-breakpoint
INSERT INTO `card_label` (`card_id`, `label_id`)
SELECT `card`.`id`, `label`.`id`
FROM `card`
JOIN `list` ON `list`.`id` = `card`.`list_id`
JOIN `label` ON `label`.`board_id` = `list`.`board_id` AND `label`.`color` = `card`.`color`;
--> statement-breakpoint
ALTER TABLE `card` DROP COLUMN `color`;
