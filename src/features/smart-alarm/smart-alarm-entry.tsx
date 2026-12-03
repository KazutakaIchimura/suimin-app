// 一覧の上に置くアラームの入口（設計書 docs/features/03_smart-alarm.md の 3.3・3.4、04 の 3.4「記録」）。表示と操作の受け付けだけ。
// 読み上げの文字は今の1本の文字（「アラーム 6:58」）、見た目は小さな名前と大きな値に分ける
import { StyleSheet, View } from 'react-native';

import { useSmartAlarmEntry } from '@/features/smart-alarm/use-smart-alarm-entry';
import { AppCard } from '@/lib/ui/app-card';
import { AppIcon } from '@/lib/ui/app-icon';
import { space } from '@/lib/ui/app-sizes';
import { AppText } from '@/lib/ui/app-text';

export function SmartAlarmEntry() {
  const { label, parts, openAlarm } = useSmartAlarmEntry();
  return (
    <View style={styles.wrap}>
      <AppCard testID="smart-alarm-entry" onPress={openAlarm} accessibilityLabel={label}>
        <View style={styles.row}>
          <AppIcon name={{ ios: 'alarm.fill', android: 'alarm' }} color="primary" size={24} />
          <View>
            <AppText variant="caption">{parts.caption}</AppText>
            {parts.value !== null && <AppText variant="number">{parts.value}</AppText>}
          </View>
        </View>
      </AppCard>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: space.lg, paddingTop: space.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
});
