CREATE TABLE `app_settings` (
	`id` integer PRIMARY KEY NOT NULL,
	`color_scheme` text NOT NULL,
	CONSTRAINT "app_settings_single_row" CHECK("app_settings"."id" = 1),
	CONSTRAINT "app_settings_color_scheme" CHECK("app_settings"."color_scheme" IN ('auto', 'dark', 'light'))
);
