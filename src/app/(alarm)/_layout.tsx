import { AppStack } from '@/lib/ui/app-stack';

export default function AlarmLayout() {
  return <AppStack screens={[{ name: 'alarm', title: 'アラーム' }]} />;
}
