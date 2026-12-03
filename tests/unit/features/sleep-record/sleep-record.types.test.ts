// 横線の位置の定数（設計書 docs/features/04_visual-design.md の 3.10.11・U18、テストリスト T301）
import {
  CHART_AXIS_GRID_HOURS,
  CHART_AXIS_MINUTES,
  CHART_BAR_GRID_HOURS,
  CHART_BAR_MAX_MINUTES,
} from '@/features/sleep-record/sleep-record.types';

/** 隣り合う値の差 */
function stepsOf(values: readonly number[]): number[] {
  return values.slice(1).map((v, i) => v - values[i]);
}

describe('横線の位置の定数', () => {
  it('T301 棒のグラフは 0 から 12時間まで 4 ずつ、帯のグラフは 0 から 24時間まで 6 ずつ増える', () => {
    expect(CHART_BAR_GRID_HOURS[0]).toBe(0);
    expect(CHART_BAR_GRID_HOURS[CHART_BAR_GRID_HOURS.length - 1]).toBe(CHART_BAR_MAX_MINUTES / 60);
    expect(new Set(stepsOf(CHART_BAR_GRID_HOURS))).toEqual(new Set([4]));

    expect(CHART_AXIS_GRID_HOURS[0]).toBe(0);
    expect(CHART_AXIS_GRID_HOURS[CHART_AXIS_GRID_HOURS.length - 1]).toBe(CHART_AXIS_MINUTES / 60);
    expect(new Set(stepsOf(CHART_AXIS_GRID_HOURS))).toEqual(new Set([6]));
  });
});
