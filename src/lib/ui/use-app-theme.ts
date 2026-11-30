// OS のライト・ダークの設定から配色を返すフック（設計書 docs/features/04_visual-design.md の 3.2）。
// OS の設定を読む以外の処理は持たない（architecture.md の `src/lib/ui/` の例外）
import { useColorScheme } from 'react-native';

import { themeOf, type AppTheme } from '@/lib/ui/app-theme';

export function useAppTheme(): AppTheme {
  return themeOf(useColorScheme());
}
