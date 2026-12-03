// 一覧画面（設計書 3.1・3.4、04 の 3.4「記録」・3.10.5）。昨夜のカード・案内・同期エラー・読み取りエラー・日ごとの行（タップで詳細へ）・下に引いて更新。
// 一覧の上に、外から渡す部品（`header`。03 のスマートアラームの入口）を置く。中身は知らない（他機能の部品を import しない）
import type { ReactNode } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, View } from 'react-native';

import { SleepRecordAccessGuide } from '@/features/sleep-record/sleep-record-access-guide';
import { SleepRecordLastNightCard } from '@/features/sleep-record/sleep-record-last-night-card';
import { useSleepRecordList } from '@/features/sleep-record/use-sleep-record-list';
import { AppButton } from '@/lib/ui/app-button';
import { AppCard } from '@/lib/ui/app-card';
import { AppNotice } from '@/lib/ui/app-notice';
import { radius, space } from '@/lib/ui/app-sizes';
import { AppText } from '@/lib/ui/app-text';
import { useAppTheme } from '@/lib/ui/use-app-theme';

export function SleepRecordListScreen({ header }: { header?: ReactNode }) {
  const { state, refreshing, onRefresh, onAction, retryRead, openDay } = useSleepRecordList();
  const { colors } = useAppTheme();

  // 外から渡す部品は一覧の外の上に置き、「読み込み中」の間も出す（03 の 3.3）。
  // 一覧の中に置くと、「読み込み中」から一覧に切り替わるときに作り直されるため。
  // その上に昨夜のカード（04 の 3.10.5）。出さないときも null を置き、外から渡す部品の木の中の位置を変えない
  const lastNight = state.kind === 'ready' ? state.lastNight : null;
  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]}>
      {lastNight !== null ? (
        <SleepRecordLastNightCard lastNight={lastNight} openDay={openDay} />
      ) : null}
      {header}
      {state.kind === 'loading' ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
          <AppText variant="caption">読み込み中</AppText>
        </View>
      ) : (
        <SleepRecordList
          state={state}
          refreshing={refreshing}
          onRefresh={onRefresh}
          onAction={onAction}
          retryRead={retryRead}
          openDay={openDay}
        />
      )}
    </View>
  );
}

type ListProps = Omit<ReturnType<typeof useSleepRecordList>, 'state'> & {
  state: Exclude<ReturnType<typeof useSleepRecordList>['state'], { kind: 'loading' }>;
};

/** 一覧の本体（「読み込み中」以外） */
function SleepRecordList({
  state,
  refreshing,
  onRefresh,
  onAction,
  retryRead,
  openDay,
}: ListProps) {
  const { colors } = useAppTheme();
  return (
    <FlatList
      testID="sleep-record-list"
      data={state.rows ?? []}
      keyExtractor={(row) => row.wakeDate}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          testID="sleep-record-refresh"
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={colors.primary}
        />
      }
      ListHeaderComponent={
        <View style={styles.header}>
          <SleepRecordAccessGuide
            guides={state.guides}
            requesting={state.requesting}
            onAction={onAction}
          />
          {state.errors.map((message) => (
            <AppNotice key={message} kind="error">
              <AppText>{message}</AppText>
            </AppNotice>
          ))}
          {state.rows === null && (
            <AppNotice kind="error">
              <AppText>睡眠データを読み込めませんでした</AppText>
              <AppButton label="再試行" onPress={retryRead} />
            </AppNotice>
          )}
        </View>
      }
      renderItem={({ item }) => (
        <AppCard testID="sleep-record-row" onPress={() => openDay(item.wakeDate)}>
          <AppText variant="caption">{item.dateLabel}</AppText>
          <AppText variant="number">{item.totalLabel}</AppText>
          <AppText variant="caption">{item.timeLabel}</AppText>
          {item.napLabel !== null && (
            <View style={[styles.chip, { backgroundColor: colors.surfaceMuted }]}>
              <AppText variant="caption" color="text">
                {item.napLabel}
              </AppText>
            </View>
          )}
        </AppCard>
      )}
    />
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.sm },
  content: { padding: space.lg, gap: space.md },
  header: { gap: space.md },
  chip: {
    alignSelf: 'flex-start',
    borderRadius: radius.sm,
    paddingHorizontal: space.sm,
    paddingVertical: space.xxs,
  },
});
