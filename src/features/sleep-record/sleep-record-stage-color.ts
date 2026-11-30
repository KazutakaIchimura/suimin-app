// ステージの名前から配色の役割を引く対応表（設計書 docs/features/04_visual-design.md の 3.5）。
// 表示だけの対応（配色の役割の名前を返すだけ）。横棒と、内訳の行の色の丸が使う
import type { Stage } from '@/features/sleep-record/sleep-record.types';
import type { AppColors } from '@/lib/ui/app-theme';

export const STAGE_COLOR_ROLE: Record<Stage, keyof AppColors> = {
  deep: 'stageDeep',
  light: 'stageLight',
  rem: 'stageRem',
  awake: 'stageAwake',
  unspecified: 'stageUnspecified',
};
