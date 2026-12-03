// 文字の種類（設計書 docs/features/04_visual-design.md の 3.3）。書体は OS 標準で、大きさは OS の文字サイズ設定に合わせて大きくなる
import type { ReactNode } from 'react';
import { StyleSheet, Text, type TextStyle } from 'react-native';

import type { AppColors } from '@/lib/ui/app-theme';
import { useAppTheme } from '@/lib/ui/use-app-theme';

export type TextVariant = 'display' | 'number' | 'heading' | 'body' | 'caption' | 'tick';

type Props = {
  children: ReactNode;
  variant?: TextVariant;
  /** 配色の役割の名前（既定は caption・tick は textMuted、ほかは text） */
  color?: keyof AppColors;
  accessibilityLabel?: string;
};

export function AppText({ children, variant = 'body', color, accessibilityLabel }: Props) {
  const { colors } = useAppTheme();
  const role = color ?? (variant === 'caption' || variant === 'tick' ? 'textMuted' : 'text');
  return (
    <Text
      accessibilityLabel={accessibilityLabel}
      style={[styles[variant], { color: colors[role] }]}
    >
      {children}
    </Text>
  );
}

const styles = StyleSheet.create<Record<TextVariant, TextStyle>>({
  display: { fontSize: 34, fontWeight: '700', fontVariant: ['tabular-nums'] },
  number: { fontSize: 22, fontWeight: '700', fontVariant: ['tabular-nums'] },
  heading: { fontSize: 17, fontWeight: '700' },
  body: { fontSize: 15 },
  caption: { fontSize: 13 },
  /** グラフの目盛りと日付（設計書 04 の 3.10.3） */
  tick: { fontSize: 10 },
});
