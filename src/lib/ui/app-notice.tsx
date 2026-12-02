// 案内・失敗のカード（設計書 docs/features/04_visual-design.md の 3.3）。左にアイコン、右に文言とボタン。表示だけ
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppCard } from '@/lib/ui/app-card';
import { AppIcon } from '@/lib/ui/app-icon';
import { space } from '@/lib/ui/app-sizes';

type Props = {
  kind: 'info' | 'error';
  children: ReactNode;
  /** 渡したときだけ、種類を後ろに付けた `<testID>-error`・`<testID>-info` をカードに付ける（種類はアイコンでしか見えないため） */
  testID?: string;
};

export function AppNotice({ kind, children, testID }: Props) {
  return (
    <AppCard testID={testID === undefined ? undefined : `${testID}-${kind}`}>
      <View style={styles.row}>
        <AppIcon
          name={
            kind === 'error'
              ? { ios: 'exclamationmark.triangle.fill', android: 'warning' }
              : { ios: 'info.circle.fill', android: 'info' }
          }
          color={kind === 'error' ? 'danger' : 'primary'}
        />
        <View style={styles.body}>{children}</View>
      </View>
    </AppCard>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
  body: { flex: 1, gap: space.sm },
});
