// グラフの画面（設計書 docs/features/02_sleep-chart.md の 3.1、04 の 3.4「推移」）。フックの状態を表示し、操作をフックに渡すだけ
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { SleepRecordChartCanvas } from '@/features/sleep-record/sleep-record-chart-canvas';
import { useSleepRecordChart } from '@/features/sleep-record/use-sleep-record-chart';
import { AppButton } from '@/lib/ui/app-button';
import { AppCard } from '@/lib/ui/app-card';
import { AppIcon } from '@/lib/ui/app-icon';
import { space } from '@/lib/ui/app-sizes';
import { AppText } from '@/lib/ui/app-text';
import { useAppTheme } from '@/lib/ui/use-app-theme';

/** 縦軸の目盛りの文字（グラフの外側に置く）。`sleep-record.types.ts` の `CHART_BAR_MAX_MINUTES`（12時間）・`CHART_AXIS_START_HOUR`（18時）に合わせる */
const BAR_TICKS = ['12時間', '8', '4', '0'];
const BAND_TICKS = ['18:00', '0:00', '6:00', '12:00', '18:00'];

export function SleepRecordChartScreen() {
  const { state, refreshing, onRefresh, retryRead, prev, next, selectKind, openDay } =
    useSleepRecordChart();
  const { colors } = useAppTheme();
  const background = { backgroundColor: colors.background };

  if (state.kind === 'failed') {
    return (
      <View style={[styles.center, background]}>
        <AppIcon
          name={{ ios: 'exclamationmark.triangle.fill', android: 'warning' }}
          color="danger"
        />
        <AppText>睡眠データを読み込めませんでした</AppText>
        <AppButton label="再試行" onPress={retryRead} />
      </View>
    );
  }

  const isWeek = state.periodKind === 'week';
  return (
    <ScrollView
      testID="sleep-record-chart-scroll"
      style={background}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
      }
    >
      <View style={styles.segment}>
        {(['week', 'month'] as const).map((kind) => (
          <View key={kind} style={styles.segmentItem}>
            <AppButton
              label={kind === 'week' ? '週' : '月'}
              variant={state.periodKind === kind ? 'primary' : 'secondary'}
              selected={state.periodKind === kind}
              onPress={() => selectKind(kind)}
            />
          </View>
        ))}
      </View>
      <View style={styles.row}>
        <AppButton
          label={isWeek ? '前の週' : '前の月'}
          icon={{ ios: 'chevron.left', android: 'chevron_left' }}
          hideLabel
          variant="text"
          disabled={!state.canPrev}
          onPress={prev}
        />
        <View style={styles.title}>
          <AppText variant="heading">{state.title}</AppText>
        </View>
        <AppButton
          label={isWeek ? '次の週' : '次の月'}
          icon={{ ios: 'chevron.right', android: 'chevron_right' }}
          hideLabel
          variant="text"
          disabled={!state.canNext}
          onPress={next}
        />
      </View>

      {state.average === null ? (
        <AppCard>
          <View style={styles.empty}>
            <AppIcon name={{ ios: 'moon.zzz', android: 'bedtime' }} size={28} />
            <AppText variant="caption">この期間の睡眠データはありません</AppText>
          </View>
        </AppCard>
      ) : (
        <>
          <View style={styles.stats}>
            {(
              [
                ['平均睡眠', '平均', state.average.total],
                ['就寝', '就寝', state.average.bed],
                ['起床', '起床', state.average.wake],
              ] as const
            ).map(([name, spoken, value]) => (
              // 小さな名前と値を1つの要素にまとめ、読み上げの文字は今の「平均 7時間21分」（04 の 3.4）。
              // 押せない AppCard は読み上げの文字を受け取らないので、中の View に付ける（04 の 3.10.3）
              <View key={name} style={styles.stat}>
                <AppCard>
                  <View
                    accessible
                    accessibilityLabel={`${spoken} ${value}`}
                    style={styles.statBody}
                  >
                    <AppText variant="caption">{name}</AppText>
                    <AppText variant="number">{value}</AppText>
                  </View>
                </AppCard>
              </View>
            ))}
          </View>
          <AppCard>
            <View style={styles.chartArea}>
              <View style={styles.ticks}>
                <View style={styles.tickColumn}>
                  {BAR_TICKS.map((t) => (
                    <AppText key={t} variant="tick">
                      {t}
                    </AppText>
                  ))}
                </View>
                <View style={styles.tickColumn}>
                  {BAND_TICKS.map((t, i) => (
                    <AppText key={`${t}-${i}`} variant="tick">
                      {t}
                    </AppText>
                  ))}
                </View>
              </View>
              <View style={styles.plot}>
                <SleepRecordChartCanvas
                  bars={state.days.map((d) => d.bar)}
                  bands={state.days.map((d) => d.band)}
                  barColor={colors.chartBar}
                  bandColor={colors.chartBand}
                  gridColor={colors.chartGrid}
                />
                {/* 日ごとの透明なボタン（タップで詳細へ。読み上げの説明もここに付ける） */}
                <View style={StyleSheet.absoluteFill}>
                  <View style={styles.dayRow}>
                    {state.days.map((day) => (
                      <Pressable
                        key={day.wakeDate}
                        testID="sleep-record-chart-day"
                        accessibilityRole="button"
                        accessibilityLabel={day.accessibilityLabel}
                        accessibilityState={{ disabled: !day.pressable }}
                        disabled={!day.pressable}
                        onPress={() => openDay(day.wakeDate)}
                        style={styles.day}
                      >
                        <AppText variant="tick">{day.label}</AppText>
                      </Pressable>
                    ))}
                  </View>
                </View>
              </View>
            </View>
          </AppCard>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.md,
    padding: space.lg,
  },
  content: { padding: space.lg, gap: space.md },
  segment: { flexDirection: 'row', gap: space.sm },
  segmentItem: { flex: 1 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  title: { flex: 1, alignItems: 'center' },
  empty: { alignItems: 'center', gap: space.sm, paddingVertical: space.lg },
  // 平均のカードを横に3つ並べる（高さはそろえる）
  stats: { flexDirection: 'row', gap: space.sm },
  stat: { flex: 1 },
  statBody: { gap: space.xs },
  chartArea: { flexDirection: 'row' },
  ticks: { width: 48, gap: space.xl },
  tickColumn: { height: 180, justifyContent: 'space-between' },
  plot: { flex: 1 },
  dayRow: { flex: 1, flexDirection: 'row' },
  day: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
});
