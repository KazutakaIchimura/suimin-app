import { AppStack } from '@/lib/ui/app-stack';

export default function SettingsLayout() {
  return <AppStack screens={[{ name: 'settings', title: '設定' }]} />;
}
