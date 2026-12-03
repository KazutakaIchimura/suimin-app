// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const prettierConfig = require('eslint-config-prettier');

module.exports = defineConfig([
  expoConfig,
  prettierConfig,
  {
    // E2E のシードアプリは別の Expo プロジェクトなので、そのフォルダでリントする
    ignores: ['dist/*', 'drizzle/*', '.expo/*', 'tests/e2e/seed/seeder-app/**'],
  },
  {
    // ログは src/lib/logger.ts の共通ログ関数を経由する（.claude/rules/logging.md）
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/lib/logger.ts'],
    rules: {
      'no-console': 'error',
    },
  },
  {
    // 色は配色の役割を使う。直書きしてよいのは配色の定義だけ（DESIGN.md、設計書 04 の 3.10.7）
    // 余白・角丸の数字は止めない（押せる範囲など定数にしない数字と見分けられないため、人の目で見る）
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/lib/ui/app-theme.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...[
          // 文字列が # ＋ 16進 3・4・6・8桁だけ
          'Literal[value=/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/]',
          // 文字列が rgb( rgba( hsl( hsla( で始まる
          'Literal[value=/^(?:rgba?|hsla?)\\(/i]',
          // テンプレート文字列の固定の部分に、色を含む
          'TemplateElement[value.raw=/#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\\b/]',
          'TemplateElement[value.raw=/(?:rgba?|hsla?)\\(/i]',
        ].map((selector) => ({
          selector,
          message: '色は src/lib/ui/app-theme.ts の配色の役割を使う（DESIGN.md）',
        })),
      ],
    },
  },
]);
