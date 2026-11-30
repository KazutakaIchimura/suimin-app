import { AppStack } from '@/lib/ui/app-stack';

export default function ChartLayout() {
  return <AppStack screens={[{ name: 'chart', title: '睡眠の推移' }]} />;
}
