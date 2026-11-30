// 押せるカード（設計書 docs/features/04_visual-design.md のテストリスト 手順4 T052・T053、I14-7）
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { AppCard } from '@/lib/ui/app-card';

// T052
it('押せるカードは、押すと onPress が1回呼ばれ、役割 button・読み上げの名前で取れる', async () => {
  const onPress = jest.fn();
  await render(
    <AppCard onPress={onPress} accessibilityLabel="詳細を開く">
      <Text>中身</Text>
    </AppCard>,
  );

  const card = screen.getByRole('button', { name: '詳細を開く' });
  expect(card).toBeEnabled();
  await fireEvent.press(card);
  expect(onPress).toHaveBeenCalledTimes(1);
});

// T053
it('disabled の押せるカードは、押しても onPress が呼ばれず、押せない状態になる', async () => {
  const onPress = jest.fn();
  await render(
    <AppCard onPress={onPress} accessibilityLabel="詳細を開く" disabled>
      <Text>中身</Text>
    </AppCard>,
  );

  const card = screen.getByRole('button', { name: '詳細を開く' });
  expect(card).toBeDisabled();
  await fireEvent.press(card);
  expect(onPress).not.toHaveBeenCalled();
});
