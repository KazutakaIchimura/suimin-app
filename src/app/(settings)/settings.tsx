import { AppSettingsScreen } from '@/features/app-settings/app-settings-screen';
import { MountOnFirstFocus } from '@/lib/mount-on-first-focus';

export default function SettingsRoute() {
  return (
    <MountOnFirstFocus>
      <AppSettingsScreen />
    </MountOnFirstFocus>
  );
}
