// アイコン（設計書 docs/features/04_visual-design.md の 3.3）。expo-symbols の SymbolView に、
// iOS（SF Symbols）と Android（Material Symbols）の名前・配色の役割の色・大きさを渡すだけ。読み上げの対象にしない
import { SymbolView, type SymbolViewProps } from 'expo-symbols';

import type { AppColors } from '@/lib/ui/app-theme';
import { useAppTheme } from '@/lib/ui/use-app-theme';

/** iOS と Android のアイコンの名前 */
export type IconName = Extract<SymbolViewProps['name'], object> & {
  ios: NonNullable<Extract<SymbolViewProps['name'], object>['ios']>;
  android: NonNullable<Extract<SymbolViewProps['name'], object>['android']>;
};

type Props = {
  name: IconName;
  /** 配色の役割の名前（既定は `textMuted`） */
  color?: keyof AppColors;
  /** 大きさ（既定は 20） */
  size?: number;
};

export function AppIcon({ name, color = 'textMuted', size = 20 }: Props) {
  const { colors } = useAppTheme();
  return (
    <SymbolView
      name={name}
      tintColor={colors[color]}
      size={size}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    />
  );
}
