// 画面の色の設定の状態（設計書 docs/features/04_visual-design.md の 3.10.6）。
// 設定の画面と、起動時に配色を適用する部品の両方が使うので store にする
import { create } from 'zustand';

import {
  loadColorSchemePreference,
  saveColorSchemePreference,
} from '@/features/app-settings/app-settings.service';
import type { ColorSchemePreference } from '@/features/app-settings/app-settings.types';
import { createRequestId } from '@/lib/request-id';

type AppSettingsState = {
  /** 今の画面の色の選び方 */
  colorScheme: ColorSchemePreference;
  /** 起動時の読み込みを終えた（失敗も含む）。終えるまで配色を適用する部品は子を描かない */
  loaded: boolean;
  /** 起動時の読み込みに失敗した（端末の設定に合わせている）。保存に成功したら消す */
  loadFailed: boolean;
  /** 最後の保存に失敗した。次の保存に成功したら消す */
  saveFailed: boolean;
  /** 起動時に1回、保存してある値を読む（失敗したら `auto` のまま `loadFailed`） */
  load: () => void;
  /**
   * 選んだ値を保存し、成功したら今の値にする。今と同じ値でも保存し直す（保存に失敗したあと、同じ項目を押してもう一度試せるように）。
   * 失敗したら今の値は変えない
   */
  select: (value: ColorSchemePreference) => void;
};

export const useAppSettingsStore = create<AppSettingsState>((set) => ({
  colorScheme: 'auto',
  loaded: false,
  loadFailed: false,
  saveFailed: false,
  load: () => {
    try {
      set({
        colorScheme: loadColorSchemePreference({ requestId: createRequestId() }),
        loaded: true,
      });
    } catch {
      set({ colorScheme: 'auto', loaded: true, loadFailed: true });
    }
  },
  select: (value) => {
    try {
      saveColorSchemePreference({ value, requestId: createRequestId() });
    } catch {
      set({ saveFailed: true });
      return;
    }
    // 保存できた値が今の設定なので、読み込みの失敗の案内も消す
    set({ colorScheme: value, saveFailed: false, loadFailed: false });
  },
}));
