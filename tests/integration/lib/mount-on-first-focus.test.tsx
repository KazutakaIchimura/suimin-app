// 初めて開いたときに画面を作る部品（設計書 docs/features/04_visual-design.md のテストリスト 手順3a T030、I15-1）。
// renderRouter に、ネイティブのタブ（A・B）と、それぞれの画面を MountOnFirstFocus で包んだテスト用のルートを渡す
import { router } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { useEffect, useState } from 'react';
import { Pressable, Text } from 'react-native';

import { MountOnFirstFocus } from '@/lib/mount-on-first-focus';

/** B の子が作られた回数（最初の useEffect が動いた回数。描画の回数ではない） */
let bMounts = 0;

function BScreen() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    bMounts += 1;
  }, []);
  return (
    <Pressable accessibilityRole="button" onPress={() => setCount((n) => n + 1)}>
      <Text>{`B ${count}`}</Text>
    </Pressable>
  );
}

/** テスト用のルート（アプリの型付きのルートにない）へ移る */
const goTo = (path: string) => router.navigate(path as never);

const routes = {
  _layout: () => (
    <NativeTabs>
      <NativeTabs.Trigger name="a">
        <NativeTabs.Trigger.Label>A</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="b">
        <NativeTabs.Trigger.Label>B</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  ),
  a: () => (
    <MountOnFirstFocus>
      <Text>A の画面</Text>
    </MountOnFirstFocus>
  ),
  b: () => (
    <MountOnFirstFocus>
      <BScreen />
    </MountOnFirstFocus>
  ),
};

beforeEach(() => {
  bMounts = 0;
});

// T030
it('まだ開いていないタブの子は作らず、初めて開いたときに作り、そのあとは残す', async () => {
  await renderRouter(routes, { initialUrl: '/a' });
  expect(await screen.findByText('A の画面')).toBeOnTheScreen();
  expect(screen.queryByText(/^B /)).toBeNull();
  expect(bMounts).toBe(0);

  await act(async () => goTo('/b'));
  expect(await screen.findByText('B 0')).toBeOnTheScreen();
  expect(bMounts).toBe(1);

  await fireEvent.press(screen.getByRole('button', { name: 'B 0' }));
  expect(screen.getByText('B 1')).toBeOnTheScreen();

  await act(async () => goTo('/a'));
  await act(async () => goTo('/b'));
  expect(screen.getByText('B 1')).toBeOnTheScreen();
  expect(bMounts).toBe(1);
});
