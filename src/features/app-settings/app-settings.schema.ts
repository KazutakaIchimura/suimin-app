// 配色の設定が所有するテーブル定義（設計書 docs/features/04_visual-design.md の 3.10.6）。
// 変更したら `npx drizzle-kit generate` でマイグレーションを作る
import { sql } from 'drizzle-orm';
import { check, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import type { ColorSchemePreference } from '@/features/app-settings/app-settings.types';

/** アプリの設定（1行だけ。行がなければ既定の値として扱う） */
export const appSettings = sqliteTable(
  'app_settings',
  {
    id: integer('id').primaryKey(),
    colorScheme: text('color_scheme').$type<ColorSchemePreference>().notNull(),
  },
  (t) => [
    check('app_settings_single_row', sql`${t.id} = 1`),
    // 値域は DB で守る（UI を通らない書き込みでも壊れてはいけない値。database.md）
    check('app_settings_color_scheme', sql`${t.colorScheme} IN ('auto', 'dark', 'light')`),
  ],
);
