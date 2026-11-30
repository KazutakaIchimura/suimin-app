// 配色のフック（設計書 docs/features/04_visual-design.md のテストリスト 手順2 T016・T017）。
// OS の設定（`useColorScheme`）は OS から来る値なので差し替える（testing.md の境界）
import { renderHook } from '@testing-library/react-native';

import { themeOf } from '@/lib/ui/app-theme';
import { useAppTheme } from '@/lib/ui/use-app-theme';

let mockScheme: 'light' | 'dark' | null = 'light';
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: () => mockScheme,
}));

it('T016 OS の設定がダークならダークの配色', async () => {
  mockScheme = 'dark';
  const { result } = await renderHook(() => useAppTheme());
  expect(result.current).toEqual(themeOf('dark'));
});

it('T017 受け取る値が変わると、新しい値から配色を選び直す（ライト → ダーク → 不明）', async () => {
  // OS の設定が変わったときに描き直すきっかけは React Native の useColorScheme が持つ（実機で確かめる。3.9）。
  // ここで確かめるのは、受け取った値から配色を選び直すこと
  mockScheme = 'light';
  const { result, rerender } = await renderHook(() => useAppTheme());
  expect(result.current).toEqual(themeOf('light'));
  mockScheme = 'dark';
  await rerender({});
  expect(result.current).toEqual(themeOf('dark'));
  mockScheme = null;
  await rerender({});
  expect(result.current).toEqual(themeOf('light'));
});
