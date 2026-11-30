// 共通のボタン（設計書 docs/features/04_visual-design.md のテストリスト 手順4 T050・T051、I14-7）
import { fireEvent, render, screen } from '@testing-library/react-native';

import { AppButton } from '@/lib/ui/app-button';

// T050
it('押すと onPress が1回呼ばれ、役割 button・名前で取れる', async () => {
  const onPress = jest.fn();
  await render(<AppButton label="保存" onPress={onPress} />);

  const button = screen.getByRole('button', { name: '保存' });
  expect(button).toBeEnabled();
  await fireEvent.press(button);
  expect(onPress).toHaveBeenCalledTimes(1);
});

// T051
it('disabled のときは押しても onPress が呼ばれず、押せない状態になる', async () => {
  const onPress = jest.fn();
  await render(<AppButton label="保存" onPress={onPress} disabled />);

  const button = screen.getByRole('button', { name: '保存' });
  expect(button).toBeDisabled();
  await fireEvent.press(button);
  expect(onPress).not.toHaveBeenCalled();
});
