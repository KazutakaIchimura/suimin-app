// 連携状態に応じた案内文とボタン（一覧画面の部品。04 の 3.4 で案内のカードにした）。表示する案内と押したときの操作を props で受け取る
import { ActivityIndicator, View } from 'react-native';

import type { Guide, GuideAction } from '@/features/sleep-record/sleep-record.types';
import { AppButton } from '@/lib/ui/app-button';
import { AppNotice } from '@/lib/ui/app-notice';
import { AppText } from '@/lib/ui/app-text';
import { useAppTheme } from '@/lib/ui/use-app-theme';

type Props = {
  guides: Guide[];
  /** 許可の要求中は「連携する」ボタンを押せなくする */
  requesting: boolean;
  onAction: (action: GuideAction) => void;
};

export function SleepRecordAccessGuide({ guides, requesting, onAction }: Props) {
  const { colors } = useAppTheme();
  return (
    <>
      {guides.map((guide) =>
        guide.kind === 'syncing' ? (
          <View key={guide.kind} testID="sleep-record-syncing">
            <ActivityIndicator color={colors.primary} />
          </View>
        ) : (
          <AppNotice key={guide.kind} kind="info">
            {guide.message !== null && <AppText>{guide.message}</AppText>}
            {guide.buttons.map((button) => (
              <AppButton
                key={button.action}
                label={button.label}
                disabled={button.action === 'requestAccess' && requesting}
                onPress={() => onAction(button.action)}
              />
            ))}
          </AppNotice>
        ),
      )}
    </>
  );
}
