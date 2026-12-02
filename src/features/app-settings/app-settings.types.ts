// 配色の設定の型（設計書 docs/features/04_visual-design.md の 3.10.6）

/** 画面の色の選び方。`auto` は端末の設定に合わせる */
export type ColorSchemePreference = 'auto' | 'dark' | 'light';

/** 選べる値（DB の CHECK と同じ並び） */
export const COLOR_SCHEME_PREFERENCES: readonly ColorSchemePreference[] = ['auto', 'dark', 'light'];
