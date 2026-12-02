// 配色の設定の読み込み・保存（設計書 docs/features/04_visual-design.md の 3.10.6）。
// DB の失敗は記録して投げ直す（logging.md のルール3）。成功はログに出さない（ルール5）
import { readColorScheme, writeColorScheme } from '@/features/app-settings/app-settings.repository';
import type { ColorSchemePreference } from '@/features/app-settings/app-settings.types';
import { logger } from '@/lib/logger';

/** 既定の値（行がないとき。既存の端末では最初は行がない） */
const DEFAULT_COLOR_SCHEME: ColorSchemePreference = 'auto';

function logFailure<T>(name: string, requestId: string, run: () => T): T {
  try {
    return run();
  } catch (err) {
    logger.error(name, { requestId, err });
    throw err;
  }
}

/** 保存してある画面の色の選び方（行がなければ `auto`） */
export function loadColorSchemePreference(input: { requestId: string }): ColorSchemePreference {
  return logFailure(
    'appSettings.loadColorScheme',
    input.requestId,
    () => readColorScheme() ?? DEFAULT_COLOR_SCHEME,
  );
}

/** 画面の色の選び方を保存する */
export function saveColorSchemePreference(input: {
  value: ColorSchemePreference;
  requestId: string;
}): void {
  logFailure('appSettings.saveColorScheme', input.requestId, () => writeColorScheme(input.value));
}
