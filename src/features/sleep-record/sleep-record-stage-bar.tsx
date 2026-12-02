// ステージ内訳の色の横棒（設計書 docs/features/04_visual-design.md の 3.4「詳細」）。受け取った順に、分を flex にして並べるだけ。
// 割合（%）は四捨五入で合計が 99・101 になりうるので長さには使わない。読み上げの対象にしない（内訳の行の文言で伝える）
import { StyleSheet, View } from 'react-native';

import { STAGE_COLOR_ROLE } from '@/features/sleep-record/sleep-record-stage-color';
import type { Stage } from '@/features/sleep-record/sleep-record.types';
import { radius } from '@/lib/ui/app-sizes';
import { useAppTheme } from '@/lib/ui/use-app-theme';

type Props = { rows: { stage: Stage; minutes: number }[] };

export function SleepRecordStageBar({ rows }: Props) {
  const { colors } = useAppTheme();
  return (
    <View
      style={[styles.bar, { backgroundColor: colors.surfaceMuted }]}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      {rows.map((row) => (
        <View
          key={row.stage}
          testID={`sleep-record-stage-segment-${row.stage}`}
          style={{ flex: row.minutes, backgroundColor: colors[STAGE_COLOR_ROLE[row.stage]] }}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { height: 12, borderRadius: radius.sm, overflow: 'hidden', flexDirection: 'row' },
});
