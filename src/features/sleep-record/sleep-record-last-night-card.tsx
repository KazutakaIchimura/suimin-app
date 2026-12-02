// 一覧のいちばん上の「昨夜」のカード（設計書 docs/features/04_visual-design.md の 3.10.5）。表示と操作の受け付けだけ。
// 今朝の分があれば前夜の睡眠時間を一番大きな文字で出し、押すと詳細へ。なければ「まだ届いていません」（古い日を昨夜と見間違えないため）
import { StyleSheet, View } from 'react-native';

import { SleepRecordStageBar } from '@/features/sleep-record/sleep-record-stage-bar';
import type { SleepRecordLastNight } from '@/features/sleep-record/use-sleep-record-list';
import { AppCard } from '@/lib/ui/app-card';
import { space } from '@/lib/ui/app-sizes';
import { AppText } from '@/lib/ui/app-text';

const TEST_ID = 'sleep-record-last-night';

type Props = { lastNight: SleepRecordLastNight; openDay: (wakeDate: string) => void };

export function SleepRecordLastNightCard({ lastNight, openDay }: Props) {
  return (
    <View style={styles.wrap}>
      {lastNight.kind === 'found' ? (
        <AppCard
          testID={TEST_ID}
          accessibilityLabel={lastNight.accessibilityLabel}
          onPress={() => openDay(lastNight.wakeDate)}
        >
          <AppText variant="caption">昨夜</AppText>
          <AppText variant="display">{lastNight.totalLabel}</AppText>
          <AppText variant="caption">{lastNight.timeLabel}</AppText>
          {lastNight.breakdown !== null && <SleepRecordStageBar rows={lastNight.breakdown} />}
        </AppCard>
      ) : (
        // 押せないカードは読み上げの文字を受け取らないので、中の View に付ける（平均のカードと同じ。3.10.3）
        <AppCard>
          <View
            testID={TEST_ID}
            accessible
            accessibilityLabel="昨夜 今朝の睡眠はまだ届いていません。リングのアプリで同期したあと、下に引いて更新してください"
            style={styles.body}
          >
            <AppText variant="caption">昨夜</AppText>
            <AppText>今朝の睡眠はまだ届いていません</AppText>
            <AppText variant="caption">
              リングのアプリで同期したあと、下に引いて更新してください
            </AppText>
          </View>
        </AppCard>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: space.lg, paddingTop: space.lg },
  body: { gap: space.xs },
});
