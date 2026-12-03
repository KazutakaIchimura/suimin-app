// 起動時に保存してある画面の色の選び方を読み、アプリの配色に適用する部品（設計書 docs/features/04_visual-design.md の 3.10.6）。
// `Appearance.setColorScheme` を呼ぶのはこのファイルだけ。最初に適用するまで子を描かない（OS の配色の画面が一瞬出ないように）。
// そのため子（一覧・同期など）の描画と effect は、必ず最初の適用のあとに始まる
import { type ReactNode, useEffect, useRef } from 'react';
import { Appearance } from 'react-native';

import { useAppSettingsStore } from '@/features/app-settings/app-settings.store';
import type { ColorSchemePreference } from '@/features/app-settings/app-settings.types';

export function AppSettingsColorSchemeProvider({ children }: { children: ReactNode }) {
  const colorScheme = useAppSettingsStore((s) => s.colorScheme);
  const loaded = useAppSettingsStore((s) => s.loaded);
  /** 最後に適用した値。まだ適用していなければ `null` */
  const applied = useRef<ColorSchemePreference | null>(null);

  // 起動時に1回：読み込み（DB の読み取りは同期関数）に続けて、同じ effect の中で適用する。
  // 読み込みで `loaded` が立って子を描くのはこの effect のあとの描画なので、子より先に適用が終わる
  useEffect(() => {
    useAppSettingsStore.getState().load();
    const value = useAppSettingsStore.getState().colorScheme;
    Appearance.setColorScheme(value);
    applied.current = value;
  }, []);

  // 設定の画面で選び直したら（store の値が変わるたび）適用する。
  // 最初の描画の値は読み込み前のものなので、store の今の値と比べる（起動時の effect のすぐあとに走っても、適用し直さない）
  useEffect(() => {
    const value = useAppSettingsStore.getState().colorScheme;
    if (applied.current === null || applied.current === value) return;
    Appearance.setColorScheme(value);
    applied.current = value;
  }, [colorScheme]);

  return loaded ? children : null;
}
