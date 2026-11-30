import { AppStack } from '@/lib/ui/app-stack';

// 詳細の URL から開いたときも、詳細の下に一覧を置く（戻ると一覧。設計書 04 の 3.1）
export const unstable_settings = { anchor: 'index' };

export default function RecordLayout() {
  return (
    <AppStack
      screens={[
        { name: 'index', title: '睡眠の記録' },
        { name: 'sleep/[date]', title: '睡眠の詳細' },
      ]}
    />
  );
}
