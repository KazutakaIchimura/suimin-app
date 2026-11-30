// タブの中の Stack（設計書 docs/features/04_visual-design.md の 3.1）。受け取った画面の名前と見出しで Stack.Screen を並べるだけ。
// 見出しの文字は src/app/ の各グループの _layout.tsx が渡す。ヘッダーの色は AppThemeProvider のナビゲーションの配色で決まる。
// ヘッダーは透けない形にする（headerTransparent: false）。iOS 26 では指定がないと Liquid Glass の透けたヘッダーになり、
// 画面の中身が電波の表示・見出しの下に潜って重なるため（2026-11-30 に実機で確認。設計書 04 の 3.8）
import { Stack } from 'expo-router';

export type AppStackScreen = {
  /** ルートの名前（例：`index`・`sleep/[date]`） */
  name: string;
  title: string;
};

export function AppStack({ screens }: { screens: AppStackScreen[] }) {
  return (
    <Stack>
      {screens.map((screen) => (
        <Stack.Screen
          key={screen.name}
          name={screen.name}
          options={{ title: screen.title, headerTransparent: false }}
        />
      ))}
    </Stack>
  );
}
