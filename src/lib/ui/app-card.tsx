// カード（設計書 docs/features/04_visual-design.md の 3.3）。surface の背景・角丸 `radius.lg`・内側の余白 `space.lg`。表示と操作の受け付けだけ。
// onPress を渡すと押せるカード（役割 button、右端に「›」。押している間と押せないときは薄くする）
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppIcon } from '@/lib/ui/app-icon';
import { radius, space } from '@/lib/ui/app-sizes';
import { useAppTheme } from '@/lib/ui/use-app-theme';

type Props = {
  children: ReactNode;
  onPress?: () => void;
  /** 押せるカードの読み上げの名前 */
  accessibilityLabel?: string;
  disabled?: boolean;
  testID?: string;
};

export function AppCard({
  children,
  onPress,
  accessibilityLabel,
  disabled = false,
  testID,
}: Props) {
  const { colors } = useAppTheme();
  const surface = { backgroundColor: colors.surface, borderColor: colors.border };
  if (onPress === undefined) {
    return (
      <View testID={testID} style={[styles.card, surface]}>
        {children}
      </View>
    );
  }
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        styles.pressable,
        surface,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <View style={styles.body}>{children}</View>
      <AppIcon name={{ ios: 'chevron.right', android: 'chevron_right' }} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    padding: space.lg,
    borderWidth: StyleSheet.hairlineWidth,
    gap: space.sm,
  },
  pressable: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  body: { flex: 1, gap: space.xs },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.4 },
});
