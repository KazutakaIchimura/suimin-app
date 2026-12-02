// 配色（設計書 docs/features/04_visual-design.md のテストリスト 手順2）
import { DarkTheme, DefaultTheme } from 'expo-router';

import { navigationThemeOf, themeOf } from '@/lib/ui/app-theme';

const DARK = {
  background: '#0E1330',
  surface: '#1A2147',
  surfaceMuted: '#232B57',
  border: '#2C3566',
  text: '#D3D7EA',
  textMuted: '#A9AFD1',
  primary: '#FFB84D',
  onPrimary: '#0E1330',
  danger: '#FF7A8A',
  chartBar: '#FFB84D',
  chartBand: '#B9A6F0',
  chartGrid: '#414C84',
  stageDeep: '#6272F5',
  stageLight: '#B3C0FF',
  stageRem: '#3FC9B6',
  stageAwake: '#FFB877',
  stageUnspecified: '#8C92B0',
};

const LIGHT = {
  background: '#F5F6FB',
  surface: '#FFFFFF',
  surfaceMuted: '#ECEEF7',
  border: '#DDE1EE',
  text: '#1B1F3B',
  textMuted: '#5A6080',
  primary: '#9A5800',
  onPrimary: '#FFFFFF',
  danger: '#C62845',
  chartBar: '#9A5800',
  chartBand: '#8E7CC3',
  chartGrid: '#BEC4DA',
  stageDeep: '#2E3A9E',
  stageLight: '#6F86E8',
  stageRem: '#138A7E',
  stageAwake: '#C76A12',
  stageUnspecified: '#868BA3',
};

describe('themeOf', () => {
  it('T010 ダークの設定ではダークの配色（3.2 の表の17の値）', () => {
    expect(themeOf('dark')).toEqual({ dark: true, colors: DARK });
  });

  it.each(['light', null, undefined] as const)(
    'T011 %s（ライト・不明）はライトの配色（3.2 の表の17の値）',
    (scheme) => {
      expect(themeOf(scheme)).toEqual({ dark: false, colors: LIGHT });
    },
  );
});

/** WCAG 2.x の相対輝度（`#RRGGBB`） */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2.x のコントラスト比 */
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe('文字の見やすさ', () => {
  it('T012 計算の補助関数が WCAG の値を返す（両端と、4.5 をはさむ中間の灰色）', () => {
    expect(contrast('#000000', '#FFFFFF')).toBeCloseTo(21, 2);
    expect(contrast('#4F5BD5', '#4F5BD5')).toBeCloseTo(1, 2);
    expect(contrast('#767676', '#FFFFFF')).toBeCloseTo(4.54, 2);
    expect(contrast('#777777', '#FFFFFF')).toBeCloseTo(4.48, 2);
    expect(contrast('#767676', '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
    expect(contrast('#777777', '#FFFFFF')).toBeLessThan(4.5);
  });

  // 3.2 の「文字の見やすさ」の組み合わせ（文字の色, 地の色）。1つの配色あたり12組
  type Role = keyof ReturnType<typeof themeOf>['colors'];
  const PAIRS: [Role, Role][] = [
    ...(['text', 'textMuted', 'primary', 'danger'] as const).flatMap((fg) =>
      (['background', 'surface'] as const).map((bg): [Role, Role] => [fg, bg]),
    ),
    ...(['text', 'textMuted', 'primary'] as const).map((fg): [Role, Role] => [fg, 'surfaceMuted']),
    ['onPrimary', 'primary'],
  ];
  const CASES = (['light', 'dark'] as const).flatMap((scheme) =>
    PAIRS.map(([fg, bg]) => [scheme, fg, bg] as const),
  );

  it('組み合わせはライト・ダークで24組', () => {
    expect(CASES).toHaveLength(24);
  });

  it.each(CASES)('T013 %s の %s と %s のコントラスト比が 4.5 以上', (scheme, fg, bg) => {
    const { colors } = themeOf(scheme);
    expect(contrast(colors[fg], colors[bg])).toBeGreaterThanOrEqual(4.5);
  });
});

describe('色の部品の見やすさ（U12-4、3.10.4）', () => {
  // ステージの5色とグラフの2色を、カードの色（surface）の上で見分けられること（WCAG 1.4.11 の目安 3:1）
  const PARTS = [
    'stageDeep',
    'stageLight',
    'stageRem',
    'stageAwake',
    'stageUnspecified',
    'chartBar',
    'chartBand',
  ] as const;
  const PART_CASES = (['light', 'dark'] as const).flatMap((scheme) =>
    PARTS.map((part) => [scheme, part] as const),
  );

  it('組み合わせはライト・ダークで14組', () => {
    expect(PART_CASES).toHaveLength(14);
  });

  it.each(PART_CASES)('T230 %s の %s と surface のコントラスト比が 3 以上', (scheme, part) => {
    const { colors } = themeOf(scheme);
    expect(contrast(colors[part], colors.surface)).toBeGreaterThanOrEqual(3);
  });
});

describe('navigationThemeOf', () => {
  it('T014 ライトの配色からナビゲーションの配色を作る（フォントは DefaultTheme のまま）', () => {
    const nav = navigationThemeOf(themeOf('light'), DefaultTheme);
    expect(nav.dark).toBe(false);
    expect(nav.colors).toEqual({
      primary: '#9A5800',
      background: '#F5F6FB',
      card: '#FFFFFF',
      text: '#1B1F3B',
      border: '#DDE1EE',
      notification: '#C62845',
    });
    expect(nav.fonts).toEqual(DefaultTheme.fonts);
  });

  it('T015 ダークの配色からナビゲーションの配色を作る（フォントは DarkTheme のまま）', () => {
    const nav = navigationThemeOf(themeOf('dark'), DarkTheme);
    expect(nav.dark).toBe(true);
    expect(nav.colors).toEqual({
      primary: '#FFB84D',
      background: '#0E1330',
      card: '#1A2147',
      text: '#D3D7EA',
      border: '#2C3566',
      notification: '#FF7A8A',
    });
    expect(nav.fonts).toEqual(DarkTheme.fonts);
  });
});
