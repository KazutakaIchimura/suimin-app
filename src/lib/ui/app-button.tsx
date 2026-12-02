// 共通のボタン（設計書 docs/features/04_visual-design.md の 3.3）。表示と操作の受け付けだけ。
// 種類は primary（塗り）・secondary（surfaceMuted の塗り）・text（文字だけ）。押せないときは薄くする。押せる範囲は縦 44 以上
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AppIcon, type IconName } from '@/lib/ui/app-icon';
import { radius, space } from '@/lib/ui/app-sizes';
import { useAppTheme } from '@/lib/ui/use-app-theme';

type Props = {
  /** ボタンの文字。`hideLabel` のときも読み上げの名前に使う */
  label: string;
  onPress: () => void;
  disabled?: boolean;
  variant?: 'primary' | 'secondary' | 'text';
  /** 文字の前に出すアイコン */
  icon?: IconName;
  /** 文字を出さずアイコンだけにする（読み上げの名前は `label`） */
  hideLabel?: boolean;
  /** 切り替えのボタンで選んでいるか（読み上げの「選択中」） */
  selected?: boolean;
};

export function AppButton({
  label,
  onPress,
  disabled = false,
  variant = 'primary',
  icon,
  hideLabel = false,
  selected,
}: Props) {
  const { colors } = useAppTheme();
  const background =
    variant === 'primary'
      ? colors.primary
      : variant === 'secondary'
        ? colors.surfaceMuted
        : 'transparent';
  const foreground = variant === 'primary' ? 'onPrimary' : 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, selected }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: background },
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <View style={styles.content}>
        {icon !== undefined && <AppIcon name={icon} color={foreground} />}
        {!hideLabel && <Text style={[styles.label, { color: colors[foreground] }]}>{label}</Text>}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  label: { fontSize: 15, fontWeight: '600' },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.4 },
});
