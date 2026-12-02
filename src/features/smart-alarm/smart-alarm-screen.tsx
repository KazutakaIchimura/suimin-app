// アラームの画面（設計書 docs/features/03_smart-alarm.md の 3.4、04 の 3.4「アラーム」）。表示と操作の受け付けだけ
import { ScrollView, StyleSheet, View } from 'react-native';

import { SmartAlarmTimeInput } from '@/features/smart-alarm/smart-alarm-time-input';
import { useSmartAlarm, type CandidateButton } from '@/features/smart-alarm/use-smart-alarm';
import { AppButton } from '@/lib/ui/app-button';
import { AppCard } from '@/lib/ui/app-card';
import { AppIcon } from '@/lib/ui/app-icon';
import { AppNotice } from '@/lib/ui/app-notice';
import { space } from '@/lib/ui/app-sizes';
import { AppText } from '@/lib/ui/app-text';
import { useAppTheme } from '@/lib/ui/use-app-theme';

export function SmartAlarmScreen() {
  const s = useSmartAlarm();
  const { colors } = useAppTheme();

  // 候補は押せるカード。読み上げの文字は今の1本の文字、見た目は大きな時刻と説明に分ける
  const candidate = (b: CandidateButton) => (
    <AppCard
      key={b.key}
      accessibilityLabel={b.label}
      disabled={s.busy}
      onPress={() => s.choose(b.at)}
    >
      <View style={styles.candidate}>
        <AppText variant="number">{b.time}</AppText>
        <AppText variant="caption">{b.detail}</AppText>
      </View>
    </AppCard>
  );

  return (
    <ScrollView
      testID="smart-alarm-screen"
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.container}
    >
      {/* 設定中のアラーム（読み込み中は何も出さない） */}
      {(s.nextLabel !== null || s.nextFailed) && (
        <AppCard>
          {s.nextLabel !== null && (
            // 文字だけを1つの読み上げの要素にまとめる（「解除」はこの外に置き、吸収されないようにする。04 の 3.4）
            <View accessible accessibilityLabel={s.nextLabel}>
              {s.nextParts === null ? (
                <AppText>{s.nextLabel}</AppText>
              ) : (
                <>
                  <AppText variant="caption">{s.nextParts.caption}</AppText>
                  <AppText variant="display">{s.nextParts.time}</AppText>
                  {s.nextParts.note !== null && (
                    <AppText variant="caption">{s.nextParts.note}</AppText>
                  )}
                </>
              )}
            </View>
          )}
          {s.canCancel && (
            <AppButton label="解除" variant="secondary" disabled={s.busy} onPress={s.cancel} />
          )}
          {s.nextFailed && (
            <>
              <AppText color="danger">{s.nextFailedMessage}</AppText>
              <AppButton label="再試行" onPress={s.retryNext} />
            </>
          )}
        </AppCard>
      )}

      {/* 操作の結果と案内 */}
      {s.hasResult && (
        <AppNotice kind={s.resultKind} testID="smart-alarm-result">
          {s.messages.map((m, i) => (
            <AppText key={`${i}-${m}`}>{m}</AppText>
          ))}
          {s.settings !== null && <AppButton label="設定を開く" onPress={s.openSettings} />}
          {s.snoozeRetry && <AppButton label="再試行" onPress={s.retrySnooze} />}
        </AppNotice>
      )}

      {/* 使う値の説明 */}
      <View style={styles.params}>
        <AppIcon name={{ ios: 'info.circle', android: 'info' }} size={16} />
        <View style={styles.paramsText}>
          <AppText variant="caption">{s.paramsLabel}</AppText>
          {s.paramsFailedMessage !== null && (
            <AppText variant="caption" color="danger">
              {s.paramsFailedMessage}
            </AppText>
          )}
        </View>
      </View>

      <View style={styles.section}>
        <AppText variant="heading">今から寝る</AppText>
        {s.nowButtons.map(candidate)}
      </View>

      <View style={styles.section}>
        <AppText variant="heading">起床時刻を指定</AppText>
        <AppCard>
          <SmartAlarmTimeInput
            name="就寝予定"
            label={s.bedtime.label}
            time={s.bedtime.time}
            value={s.bedtime.value}
            testID="smart-alarm-bedtime-input"
            onPick={s.pickBedtime}
          />
          <SmartAlarmTimeInput
            name="起きたい時刻"
            label={s.wake.label}
            time={s.wake.time}
            value={s.wake.value}
            testID="smart-alarm-wake-input"
            onPick={s.pickWake}
          />
        </AppCard>
        {s.wakeButtons.map(candidate)}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: space.lg, gap: space.xl },
  section: { gap: space.md },
  candidate: { flexDirection: 'row', alignItems: 'baseline', gap: space.md },
  params: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' },
  paramsText: { flex: 1, gap: space.xxs },
});
