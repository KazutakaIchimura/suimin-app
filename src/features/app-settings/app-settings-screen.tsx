// 設定の画面（設計書 docs/features/04_visual-design.md の 3.10.6）。画面の色を3つから選ぶ。表示と操作の受け付けだけ
import { ScrollView, StyleSheet, View } from 'react-native';

import type { ColorSchemePreference } from '@/features/app-settings/app-settings.types';
import { useAppSettings } from '@/features/app-settings/use-app-settings';
import { AppButton } from '@/lib/ui/app-button';
import { AppNotice } from '@/lib/ui/app-notice';
import { space } from '@/lib/ui/app-sizes';
import { AppText } from '@/lib/ui/app-text';
import { useAppTheme } from '@/lib/ui/use-app-theme';

const OPTIONS: { value: ColorSchemePreference; label: string }[] = [
  { value: 'auto', label: '端末の設定に合わせる' },
  { value: 'dark', label: '常にダーク' },
  { value: 'light', label: '常にライト' },
];

export function AppSettingsScreen() {
  const { colorScheme, loadFailed, saveFailed, select } = useAppSettings();
  const { colors } = useAppTheme();
  return (
    <ScrollView
      testID="app-settings-screen"
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
    >
      {loadFailed && (
        <AppNotice kind="info">
          <AppText>設定を読み込めなかったため、端末の設定に合わせています</AppText>
        </AppNotice>
      )}
      {saveFailed && (
        <AppNotice kind="error">
          <AppText>設定を保存できませんでした</AppText>
        </AppNotice>
      )}
      <View style={styles.section}>
        <AppText variant="heading">画面の色</AppText>
        {OPTIONS.map((option) => (
          <AppButton
            key={option.value}
            label={option.label}
            variant={colorScheme === option.value ? 'primary' : 'secondary'}
            selected={colorScheme === option.value}
            onPress={() => select(option.value)}
          />
        ))}
        <AppText variant="caption">暗い部屋で見るときは『常にダーク』がまぶしくありません</AppText>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.xl },
  section: { gap: space.sm },
});
