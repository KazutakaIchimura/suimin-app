import { SleepRecordListScreen } from '@/features/sleep-record/sleep-record-list-screen';
import { SmartAlarmEntry } from '@/features/smart-alarm/smart-alarm-entry';
import { MountOnFirstFocus } from '@/lib/mount-on-first-focus';

// 一覧の上にスマートアラームの入口を置く（一覧の部品が他機能の受け口を import しないよう、ここで組み合わせる）。
// 初めて開いたときに作る（設計書 04 の 3.1）
export default function HomeRoute() {
  return (
    <MountOnFirstFocus>
      <SleepRecordListScreen header={<SmartAlarmEntry />} />
    </MountOnFirstFocus>
  );
}
