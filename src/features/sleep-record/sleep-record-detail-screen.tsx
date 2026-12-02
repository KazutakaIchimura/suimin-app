// 詳細画面（設計書 3.4「詳細」、04 の 3.4「詳細」）。日付の見出し・主睡眠・ステージ内訳（色の横棒と行）・昼寝の一覧・
// 日付不正／データなし／読み取りエラーの表示
import { ScrollView, StyleSheet, View } from 'react-native';

import { SleepRecordStageBar } from '@/features/sleep-record/sleep-record-stage-bar';
import { STAGE_COLOR_ROLE } from '@/features/sleep-record/sleep-record-stage-color';
import { useSleepRecordDetail } from '@/features/sleep-record/use-sleep-record-detail';
import { AppButton } from '@/lib/ui/app-button';
import { AppCard } from '@/lib/ui/app-card';
import { AppIcon, type IconName } from '@/lib/ui/app-icon';
import { radius, space } from '@/lib/ui/app-sizes';
import { AppText } from '@/lib/ui/app-text';
import { useAppTheme } from '@/lib/ui/use-app-theme';

type Props = {
  /** expo-router の日付パラメータ（`string | string[] | undefined` になりうる） */
  date: string | string[] | undefined;
};

export function SleepRecordDetailScreen({ date }: Props) {
  const { state, retryRead } = useSleepRecordDetail(date);
  const { colors } = useAppTheme();
  const background = { backgroundColor: colors.background };

  switch (state.kind) {
    case 'loading':
      return <Message text="読み込み中" />;
    case 'invalidDate':
      return (
        <Message
          text="日付が正しくありません"
          icon={{ ios: 'calendar.badge.exclamationmark', android: 'event_busy' }}
        />
      );
    case 'none':
      return (
        <Message
          text="この日の睡眠データはありません"
          icon={{ ios: 'moon.zzz', android: 'bedtime' }}
        />
      );
    case 'failed':
      return (
        <View testID="sleep-record-detail" style={[styles.center, background]}>
          <AppIcon
            name={{ ios: 'exclamationmark.triangle.fill', android: 'warning' }}
            color="danger"
          />
          <AppText>睡眠データを読み込めませんでした</AppText>
          <AppButton label="再試行" onPress={retryRead} />
        </View>
      );
    case 'found':
      return (
        <ScrollView
          testID="sleep-record-detail"
          style={background}
          contentContainerStyle={styles.content}
        >
          <AppText variant="heading">{state.dateLabel}</AppText>
          <AppCard>
            <AppText variant="display">{state.main.totalLabel}</AppText>
            <AppText variant="caption">{state.main.timeLabel}</AppText>
          </AppCard>
          <AppCard>
            {state.breakdown === null ? (
              <AppText variant="caption">ステージ情報なし</AppText>
            ) : (
              <>
                <SleepRecordStageBar rows={state.breakdown} />
                {state.breakdown.map((row) => (
                  <View key={row.stage} testID="sleep-record-breakdown-row" style={styles.stageRow}>
                    <View
                      style={[styles.dot, { backgroundColor: colors[STAGE_COLOR_ROLE[row.stage]] }]}
                    />
                    <AppText>{row.label}</AppText>
                  </View>
                ))}
              </>
            )}
          </AppCard>
          {state.naps.length > 0 && <AppText variant="heading">昼寝</AppText>}
          {state.naps.map((nap) => (
            <AppCard key={nap.id}>
              <AppText variant="number">{nap.totalLabel}</AppText>
              <AppText variant="caption">{nap.timeLabel}</AppText>
            </AppCard>
          ))}
        </ScrollView>
      );
  }
}

/** 画面の中央の文言。日付が正しくない・データなしはアイコンも出す（04 の 3.4「詳細」。読み込み中は文言だけ） */
function Message({ text, icon }: { text: string; icon?: IconName }) {
  const { colors } = useAppTheme();
  return (
    <View
      testID="sleep-record-detail"
      style={[styles.center, { backgroundColor: colors.background }]}
    >
      {icon !== undefined && <AppIcon name={icon} />}
      <AppText>{text}</AppText>
    </View>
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
  stageRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  dot: { width: 10, height: 10, borderRadius: radius.sm },
});
