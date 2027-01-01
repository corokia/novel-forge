CREATE TABLE `app_settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `chapters` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`novel_id` integer NOT NULL,
	`volume_id` integer,
	`title` text NOT NULL,
	`content` text DEFAULT '' NOT NULL,
	`word_count` integer DEFAULT 0 NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`novel_id`) REFERENCES `novels`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`volume_id`) REFERENCES `volumes`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `idx_chapters_novel` ON `chapters` (`novel_id`);--> statement-breakpoint
CREATE INDEX `idx_chapters_volume` ON `chapters` (`volume_id`);--> statement-breakpoint
CREATE INDEX `idx_chapters_novel_sort` ON `chapters` (`novel_id`,`sort_order`);--> statement-breakpoint
CREATE TABLE `character_settings` (
	`character_id` integer NOT NULL,
	`setting_id` integer NOT NULL,
	`novel_id` integer NOT NULL,
	PRIMARY KEY(`character_id`, `setting_id`),
	FOREIGN KEY (`character_id`) REFERENCES `characters`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`setting_id`) REFERENCES `settings`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`novel_id`) REFERENCES `novels`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_character_settings_setting` ON `character_settings` (`setting_id`);--> statement-breakpoint
CREATE INDEX `idx_character_settings_novel` ON `character_settings` (`novel_id`);--> statement-breakpoint
CREATE TABLE `characters` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`novel_id` integer NOT NULL,
	`name` text NOT NULL,
	`aliases` text DEFAULT '' NOT NULL,
	`gender` text DEFAULT '' NOT NULL,
	`age` text DEFAULT '' NOT NULL,
	`identity` text DEFAULT '' NOT NULL,
	`faction` text DEFAULT '' NOT NULL,
	`appearance` text DEFAULT '' NOT NULL,
	`personality` text DEFAULT '' NOT NULL,
	`background` text DEFAULT '' NOT NULL,
	`abilities` text DEFAULT '' NOT NULL,
	`possessions` text DEFAULT '' NOT NULL,
	`current_state` text DEFAULT '正常' NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`novel_id`) REFERENCES `novels`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_characters_novel` ON `characters` (`novel_id`);--> statement-breakpoint
CREATE INDEX `idx_characters_novel_state` ON `characters` (`novel_id`,`current_state`);--> statement-breakpoint
CREATE TABLE `entity_tags` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`novel_id` integer NOT NULL,
	`tag_id` integer NOT NULL,
	`entity_type` text NOT NULL,
	`entity_id` integer NOT NULL,
	FOREIGN KEY (`novel_id`) REFERENCES `novels`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`tag_id`) REFERENCES `tags`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_entity_tags_unique` ON `entity_tags` (`tag_id`,`entity_type`,`entity_id`);--> statement-breakpoint
CREATE INDEX `idx_entity_tags_entity` ON `entity_tags` (`entity_type`,`entity_id`);--> statement-breakpoint
CREATE INDEX `idx_entity_tags_novel` ON `entity_tags` (`novel_id`);--> statement-breakpoint
CREATE TABLE `event_chapters` (
	`event_id` integer NOT NULL,
	`chapter_id` integer NOT NULL,
	`novel_id` integer NOT NULL,
	PRIMARY KEY(`event_id`, `chapter_id`),
	FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`chapter_id`) REFERENCES `chapters`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`novel_id`) REFERENCES `novels`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_event_chapters_chapter` ON `event_chapters` (`chapter_id`);--> statement-breakpoint
CREATE INDEX `idx_event_chapters_novel` ON `event_chapters` (`novel_id`);--> statement-breakpoint
CREATE TABLE `event_characters` (
	`event_id` integer NOT NULL,
	`character_id` integer NOT NULL,
	`novel_id` integer NOT NULL,
	PRIMARY KEY(`event_id`, `character_id`),
	FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`character_id`) REFERENCES `characters`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`novel_id`) REFERENCES `novels`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_event_characters_character` ON `event_characters` (`character_id`);--> statement-breakpoint
CREATE INDEX `idx_event_characters_novel` ON `event_characters` (`novel_id`);--> statement-breakpoint
CREATE TABLE `event_settings` (
	`event_id` integer NOT NULL,
	`setting_id` integer NOT NULL,
	`novel_id` integer NOT NULL,
	PRIMARY KEY(`event_id`, `setting_id`),
	FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`setting_id`) REFERENCES `settings`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`novel_id`) REFERENCES `novels`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_event_settings_setting` ON `event_settings` (`setting_id`);--> statement-breakpoint
CREATE INDEX `idx_event_settings_novel` ON `event_settings` (`novel_id`);--> statement-breakpoint
CREATE TABLE `events` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`novel_id` integer NOT NULL,
	`name` text NOT NULL,
	`story_time` text DEFAULT '' NOT NULL,
	`time_order` integer DEFAULT 0 NOT NULL,
	`location` text DEFAULT '' NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`novel_id`) REFERENCES `novels`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_events_novel` ON `events` (`novel_id`);--> statement-breakpoint
CREATE INDEX `idx_events_novel_order` ON `events` (`novel_id`,`time_order`);--> statement-breakpoint
CREATE TABLE `novels` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`title` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`genre` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'planning' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `relationships` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`novel_id` integer NOT NULL,
	`source_id` integer NOT NULL,
	`target_id` integer NOT NULL,
	`type` text DEFAULT '其他' NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`novel_id`) REFERENCES `novels`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`source_id`) REFERENCES `characters`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`target_id`) REFERENCES `characters`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_relationships_novel` ON `relationships` (`novel_id`);--> statement-breakpoint
CREATE INDEX `idx_relationships_source` ON `relationships` (`source_id`);--> statement-breakpoint
CREATE INDEX `idx_relationships_target` ON `relationships` (`target_id`);--> statement-breakpoint
CREATE TABLE `revisions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`novel_id` integer NOT NULL,
	`entity_type` text NOT NULL,
	`entity_id` integer NOT NULL,
	`content` text DEFAULT '' NOT NULL,
	`word_count` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`novel_id`) REFERENCES `novels`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_revisions_entity` ON `revisions` (`entity_type`,`entity_id`);--> statement-breakpoint
CREATE INDEX `idx_revisions_novel` ON `revisions` (`novel_id`);--> statement-breakpoint
CREATE TABLE `settings` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`novel_id` integer NOT NULL,
	`category` text DEFAULT '其他' NOT NULL,
	`name` text NOT NULL,
	`summary` text DEFAULT '' NOT NULL,
	`content` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`novel_id`) REFERENCES `novels`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_settings_novel` ON `settings` (`novel_id`);--> statement-breakpoint
CREATE INDEX `idx_settings_novel_category` ON `settings` (`novel_id`,`category`);--> statement-breakpoint
CREATE TABLE `tags` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`novel_id` integer NOT NULL,
	`name` text NOT NULL,
	FOREIGN KEY (`novel_id`) REFERENCES `novels`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_tags_novel_name` ON `tags` (`novel_id`,`name`);--> statement-breakpoint
CREATE TABLE `volumes` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`novel_id` integer NOT NULL,
	`title` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`novel_id`) REFERENCES `novels`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_volumes_novel` ON `volumes` (`novel_id`);