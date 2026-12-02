// 配色の設定の DB の読み書き（設計書 docs/features/04_visual-design.md の 3.10.6）。1行だけのテーブル
import { eq } from 'drizzle-orm';

import { appSettings } from '@/features/app-settings/app-settings.schema';
import type { ColorSchemePreference } from '@/features/app-settings/app-settings.types';
import { getDb } from '@/lib/db';

/** 設定の行の id（1行だけ） */
const SETTINGS_ID = 1;

/** 保存してある画面の色の選び方。行がなければ `null` */
export function readColorScheme(): ColorSchemePreference | null {
  const row = getDb()
    .select({ colorScheme: appSettings.colorScheme })
    .from(appSettings)
    .where(eq(appSettings.id, SETTINGS_ID))
    .get();
  return row?.colorScheme ?? null;
}

/** 画面の色の選び方を書く（行がなければ作り、あれば上書きする） */
export function writeColorScheme(value: ColorSchemePreference): void {
  getDb()
    .insert(appSettings)
    .values({ id: SETTINGS_ID, colorScheme: value })
    .onConflictDoUpdate({ target: appSettings.id, set: { colorScheme: value } })
    .run();
}
