// 配色（設計書 docs/features/04_visual-design.md の 3.2）。純粋なデータと関数。React に依存しない
// （expo-router からは型だけを読む。型は実行時に消えるので、React を読み込まない）
import type { Theme } from 'expo-router';

/** 配色の役割ごとの色 */
export type AppColors = {
  background: string;
  surface: string;
  surfaceMuted: string;
  border: string;
  text: string;
  textMuted: string;
  primary: string;
  onPrimary: string;
  danger: string;
  chartBar: string;
  chartBand: string;
  stageDeep: string;
  stageLight: string;
  stageRem: string;
  stageAwake: string;
  stageUnspecified: string;
};

export type AppTheme = { dark: boolean; colors: AppColors };

const LIGHT: AppTheme = {
  dark: false,
  colors: {
    background: '#F5F6FB',
    surface: '#FFFFFF',
    surfaceMuted: '#ECEEF7',
    border: '#DDE1EE',
    text: '#1B1F3B',
    textMuted: '#5A6080',
    primary: '#4F5BD5',
    onPrimary: '#FFFFFF',
    danger: '#C62845',
    chartBar: '#4F5BD5',
    chartBand: '#8E7CC3',
    stageDeep: '#2E3A9E',
    stageLight: '#6F86E8',
    stageRem: '#138A7E',
    stageAwake: '#C76A12',
    stageUnspecified: '#868BA3',
  },
};

const DARK: AppTheme = {
  dark: true,
  colors: {
    background: '#0E1330',
    surface: '#1A2147',
    surfaceMuted: '#232B57',
    border: '#2C3566',
    text: '#D3D7EA',
    textMuted: '#A9AFD1',
    primary: '#8FA2FF',
    onPrimary: '#0E1330',
    danger: '#FF7A8A',
    chartBar: '#8FA2FF',
    chartBand: '#B9A6F0',
    stageDeep: '#6272F5',
    stageLight: '#B3C0FF',
    stageRem: '#3FC9B6',
    stageAwake: '#FFB877',
    stageUnspecified: '#8C92B0',
  },
};

/** OS の設定（ライト・ダーク）から配色を選ぶ。ダーク以外（ライト・不明）はライト */
export function themeOf(scheme: 'light' | 'dark' | null | undefined): AppTheme {
  return scheme === 'dark' ? DARK : LIGHT;
}

/**
 * 配色から、ヘッダー・画面の背景・戻るボタンの色に使うナビゲーションの配色を作る。
 * フォントなど配色にない値は `base`（expo-router の `DefaultTheme`・`DarkTheme`）のまま
 */
export function navigationThemeOf(theme: AppTheme, base: Theme): Theme {
  const { colors } = theme;
  return {
    ...base,
    dark: theme.dark,
    colors: {
      ...base.colors,
      primary: colors.primary,
      background: colors.background,
      card: colors.surface,
      text: colors.text,
      border: colors.border,
      notification: colors.danger,
    },
  };
}
