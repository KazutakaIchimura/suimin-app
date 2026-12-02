/**
 * @jest-environment node
 */
// 色の直書きの禁止（設計書 docs/features/04_visual-design.md の 3.10.7、テストリスト 手順12）
import path from 'path';

import { ESLint } from 'eslint';

const repoRoot = path.resolve(__dirname, '../..');
const colorMessage = '色は src/lib/ui/app-theme.ts の配色の役割を使う（DESIGN.md）';

// リポジトリの eslint.config.js をそのまま使う。ESLint 自身に設定ファイルを探させると
// 動的 import になり、Jest では --experimental-vm-modules なしに動かないため、require して渡す
// eslint-disable-next-line @typescript-eslint/no-require-imports
const repoConfig = require(path.join(repoRoot, 'eslint.config.js'));
const eslint = new ESLint({ cwd: repoRoot, overrideConfigFile: true, overrideConfig: repoConfig });

async function lint(code: string, filePath: string): Promise<ESLint.LintResult> {
  const [result] = await eslint.lintText(code, { filePath: path.join(repoRoot, filePath) });
  // 構文エラーだと何も検査されずに「0件」が通ってしまうため、先に確かめる
  expect(result.messages.filter((m) => m.fatal)).toEqual([]);
  return result;
}

function restricted(result: ESLint.LintResult) {
  return result.messages.filter((m) => m.ruleId === 'no-restricted-syntax');
}

async function expectOneColorError(code: string, filePath: string) {
  const result = await lint(code, filePath);
  const errors = restricted(result);
  expect(errors).toHaveLength(1);
  expect(errors[0].severity).toBe(2);
  expect(errors[0].message).toBe(colorMessage);
}

async function expectNoRestricted(code: string, filePath: string) {
  const result = await lint(code, filePath);
  expect(restricted(result)).toEqual([]);
}

// 各コードは `const c = <値>;` の1行
const nonJsxColors = [
  "'#fff'",
  "'#ffff'",
  "'#4F5BD5'",
  "'#4F5BD580'",
  "'rgb(0, 0, 0)'",
  "'RGB(0,0,0)'",
  "'rgba(0,0,0,0.5)'",
  "'RGBA(0,0,0,0.5)'",
  "'hsl(0, 0%, 0%)'",
  "'hsla(0, 0%, 0%, 0.5)'",
  "'HSL(0,0%,0%)'",
  "'HSLA(0,0%,0%,0.5)'",
  '`1px solid #fff`',
  '`rgb(0, 0, 0)`',
  '`1px solid #ffff`',
  '`1px solid #4F5BD5`',
  '`1px solid #4F5BD580`',
  '`x rgba(0,0,0,0.5)`',
  '`x RGBA(0,0,0,0.5)`',
  '`x hsl(0, 0%, 0%)`',
  '`x hsla(0,0%,0%,0.5)`',
  '`RGB(0,0,0)`',
].map((value) => `const c = ${value};\n`);

// JSX の属性だけは、属性に色を書いた部品を返す
const jsxColor =
  'import { View } from \'react-native\';\n\nexport const C = () => <View color="#fff" />;\n';

const allColors = [...nonJsxColors, jsxColor];

describe('色の直書きの禁止（U17）', () => {
  it.each(allColors)('T210 src の .tsx で %s はエラーが1つ', async (code) => {
    await expectOneColorError(code, 'src/features/sleep-record/x.tsx');
  });

  it('T211 src の .ts で #fff はエラーが1つ', async () => {
    await expectOneColorError("const c = '#fff';\n", 'src/features/sleep-record/x.ts');
  });

  it.each(allColors)(
    'T213 app-theme.ts と同じフォルダの app-card.tsx で %s はエラーが1つ',
    async (code) => {
      await expectOneColorError(code, 'src/lib/ui/app-card.tsx');
    },
  );

  // app-theme.ts は .ts で JSX を書けないため、JSX の属性を除く
  it.each(nonJsxColors)('T212 app-theme.ts の中では %s を止めない', async (code) => {
    await expectNoRestricted(code, 'src/lib/ui/app-theme.ts');
  });

  it.each([
    "'#12'",
    "'#12345'",
    "'#1234567'",
    "'#ggg'",
    "'transparent'",
    '{ padding: 16 }',
    "'見出し #1'",
    '`見出し #1`',
    '`#12345`',
    '`#${n}`',
    "'#123456789'",
    '`#1234567`',
    '`#abcg`',
    '`#ffffx`',
    '`#123456789`',
    "'rgb'",
    "'rgbValue'",
    "'hsla'",
    "'1px solid #fff'",
    "'1px solid rgb(0,0,0)'",
  ])('T214 src の .tsx で色でない %s は止めない', async (value) => {
    await expectNoRestricted(
      `const n = 1;\nconst c = ${value};\n`,
      'src/features/sleep-record/x.tsx',
    );
  });

  it.each(['tests/x.ts', 'eslint.config.js', 'tools/x.ts'])(
    'T217 src の外の %s では止めない',
    async (filePath) => {
      // 無視されたファイルは何も検査されずに0件になるため、無視されていないことを先に確かめる
      expect(await eslint.isPathIgnored(path.join(repoRoot, filePath))).toBe(false);
      const result = await lint("const c = '#fff';\n", filePath);
      expect(result.messages.filter((m) => m.message.includes('File ignored'))).toEqual([]);
      expect(restricted(result)).toEqual([]);
    },
  );

  it('T215 色の禁止を足しても no-console のエラーは残る', async () => {
    const result = await lint('console.log(1);\n', 'src/features/sleep-record/x.tsx');
    const errors = result.messages.filter((m) => m.ruleId === 'no-console');
    expect(errors).toHaveLength(1);
    expect(errors[0].severity).toBe(2);
  });
});
