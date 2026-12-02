// 設定の画面用の状態（設計書 docs/features/04_visual-design.md の 3.10.6）。store の値と選ぶ操作を返すだけ
import { useShallow } from 'zustand/react/shallow';

import { useAppSettingsStore } from '@/features/app-settings/app-settings.store';

export function useAppSettings() {
  return useAppSettingsStore(
    useShallow((s) => ({
      colorScheme: s.colorScheme,
      loadFailed: s.loadFailed,
      saveFailed: s.saveFailed,
      select: s.select,
    })),
  );
}
