// エラー監視の起動（設計書 05 の 3.4）。最初の描画より前に動かすため、副作用のための import 1行だけを書く
import '@/lib/error-report-init';
import { AppSettingsColorSchemeProvider } from '@/features/app-settings/app-settings-color-scheme-provider';
import { SleepRecordSyncProvider } from '@/features/sleep-record/sleep-record-sync-provider';
import { SmartAlarmHandoffProvider } from '@/features/smart-alarm/smart-alarm-handoff-provider';
import { MigrationGate } from '@/lib/migration-gate';
import { AppTabs } from '@/lib/ui/app-tabs';
import { AppThemeProvider } from '@/lib/ui/app-theme-provider';

// 下のタブ（設計書 04 の 3.1・3.10.6）。タブのラベル・アイコンの名前を渡して描画するだけ。
// 保存してある画面の色を適用してから、同期・アプリを開いた理由の部品を描く（DB を使う起動の処理は配色の適用のあと）
export default function RootLayout() {
  return (
    <MigrationGate>
      <AppSettingsColorSchemeProvider>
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
                  {
                    name: '(alarm)',
                    label: 'アラーム',
                    icon: { ios: 'alarm.fill', android: 'alarm' },
                  },
                  {
                    name: '(settings)',
                    label: '設定',
                    icon: { ios: 'gearshape.fill', android: 'settings' },
                  },
                ]}
              />
            </AppThemeProvider>
          </SmartAlarmHandoffProvider>
        </SleepRecordSyncProvider>
      </AppSettingsColorSchemeProvider>
    </MigrationGate>
  );
}
