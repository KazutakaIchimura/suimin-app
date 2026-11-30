// 下のタブ（設計書 docs/features/04_visual-design.md の 3.1・3.2）。ネイティブのタブ（expo-router/native-tabs）に、
// 受け取ったタブの名前・ラベル・アイコンの名前を並べるだけ。文字は src/app/_layout.tsx が渡す（src/lib/ui/ に文言を置かない）
import { NativeTabs } from 'expo-router/native-tabs';

import type { IconName } from '@/lib/ui/app-icon';
import { useAppTheme } from '@/lib/ui/use-app-theme';

export type AppTab = {
  /** ルートの名前（例：`(record)`） */
  name: string;
  label: string;
  icon: IconName;
};

export function AppTabs({ tabs }: { tabs: AppTab[] }) {
  const { colors } = useAppTheme();
  // 選んだタブは primary。iOS 26 ではタブバーの背景を OS が描くので、背景色は Android にだけ効く
  return (
    <NativeTabs
      tintColor={colors.primary}
      backgroundColor={colors.surface}
      iconColor={{ default: colors.textMuted, selected: colors.primary }}
      labelStyle={{ default: { color: colors.textMuted }, selected: { color: colors.primary } }}
    >
      {tabs.map((tab) => (
        <NativeTabs.Trigger key={tab.name} name={tab.name}>
          <NativeTabs.Trigger.Label>{tab.label}</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={tab.icon.ios} md={tab.icon.android} />
        </NativeTabs.Trigger>
      ))}
    </NativeTabs>
  );
}
