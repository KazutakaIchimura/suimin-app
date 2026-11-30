import { SmartAlarmScreen } from '@/features/smart-alarm/smart-alarm-screen';
import { MountOnFirstFocus } from '@/lib/mount-on-first-focus';

export default function AlarmRoute() {
  return (
    <MountOnFirstFocus>
      <SmartAlarmScreen />
    </MountOnFirstFocus>
  );
}
