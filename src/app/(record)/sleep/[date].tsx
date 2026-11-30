import { useLocalSearchParams } from 'expo-router';

import { SleepRecordDetailScreen } from '@/features/sleep-record/sleep-record-detail-screen';
import { MountOnFirstFocus } from '@/lib/mount-on-first-focus';

export default function SleepDetailRoute() {
  const { date } = useLocalSearchParams<{ date: string }>();
  return (
    <MountOnFirstFocus>
      <SleepRecordDetailScreen date={date} />
    </MountOnFirstFocus>
  );
}
