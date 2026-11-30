import { SleepRecordSyncProvider } from '@/features/sleep-record/sleep-record-sync-provider';
import { SmartAlarmHandoffProvider } from '@/features/smart-alarm/smart-alarm-handoff-provider';
import { MigrationGate } from '@/lib/migration-gate';
import { AppTabs } from '@/lib/ui/app-tabs';
import { AppThemeProvider } from '@/lib/ui/app-theme-provider';

// 下のタブ（設計書 04 の 3.1）。タブのラベル・アイコンの名前を渡して描画するだけ
export default function RootLayout() {
  return (
    <MigrationGate>
      <SleepRecordSyncProvider>
        <SmartAlarmHandoffProvider>
          <AppThemeProvider>
            <AppTabs
              tabs={[
                {
                  name: '(record)',
                  label: '記録',
                  icon: { ios: 'bed.double.fill', android: 'bed' },
                },
                {
                  name: '(chart)',
                  label: '推移',
                  icon: { ios: 'chart.bar.fill', android: 'bar_chart' },
                },
                { name: '(alarm)', label: 'アラーム', icon: { ios: 'alarm.fill', android: 'alarm' } },
              ]}
            />
          </AppThemeProvider>
        </SmartAlarmHandoffProvider>
      </SleepRecordSyncProvider>
    </MigrationGate>
  );
}
