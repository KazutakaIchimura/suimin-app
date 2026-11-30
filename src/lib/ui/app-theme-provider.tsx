// expo-router の ThemeProvider に、配色から作ったナビゲーションの配色を渡すだけ（設計書 docs/features/04_visual-design.md の 3.2）。
// ヘッダー・画面の背景・戻るボタンの色がこれで決まる
import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import type { ReactNode } from 'react';

import { navigationThemeOf } from '@/lib/ui/app-theme';
import { useAppTheme } from '@/lib/ui/use-app-theme';

export function AppThemeProvider({ children }: { children: ReactNode }) {
  const theme = useAppTheme();
  return (
    <ThemeProvider value={navigationThemeOf(theme, theme.dark ? DarkTheme : DefaultTheme)}>
      {children}
    </ThemeProvider>
  );
}
