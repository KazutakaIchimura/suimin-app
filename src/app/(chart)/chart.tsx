import { SleepRecordChartScreen } from '@/features/sleep-record/sleep-record-chart-screen';
import { MountOnFirstFocus } from '@/lib/mount-on-first-focus';

export default function ChartRoute() {
  return (
    <MountOnFirstFocus>
      <SleepRecordChartScreen />
    </MountOnFirstFocus>
  );
}
