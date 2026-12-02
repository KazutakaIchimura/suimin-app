// 描画の縮尺（設計書 docs/features/04_visual-design.md の 3.10.11）。
// 描画の部品が受け取った値（分）から、CartesianChart に渡す値（時間）を作る純粋な関数。React・victory-native に依存しない。
// victory-native は縦の範囲を nice() で切りのよい値まで広げるため、0〜720分は 0〜800分に広がって棒が縮む。
// 時間の単位（0〜12・0〜24）なら広がらない
import {
  CHART_AXIS_GRID_HOURS,
  CHART_AXIS_MINUTES,
  CHART_BAR_GRID_HOURS,
  CHART_BAR_MAX_MINUTES,
  type ChartBand,
} from '@/features/sleep-record/sleep-record.types';

/** 縦軸（横線）の指定。`tickCount` を `tickValues` の長さにするのは、少ないと黙って間引かれるため */
export type ChartYAxis = { tickValues: number[]; tickCount: number; lineColor: string }[];

/** 帯の上下を反転した位置（時間）。`top` が前日 18:00 側 */
export type ChartBandRect = { top: number; bottom: number };

export type ChartScale = {
  bar: {
    data: { index: number; hours: number }[];
    domainY: [number, number];
    yAxis: ChartYAxis;
  };
  band: {
    data: { index: number; from: number; to: number }[];
    /** 日ごとの帯の位置。描かない日は `null` */
    rects: (ChartBandRect | null)[];
    domainY: [number, number];
    yAxis: ChartYAxis;
  };
};

const BAR_MAX_HOURS = CHART_BAR_MAX_MINUTES / 60;
const AXIS_HOURS = CHART_AXIS_MINUTES / 60;

function yAxisOf(grid: readonly number[], lineColor: string): ChartYAxis {
  return [{ tickValues: [...grid], tickCount: grid.length, lineColor }];
}

/**
 * 分の値を時間の単位にする（丸めない・上限を超えても切らない。上限で切るのは集計のサービスの役目）。
 * `bars` と `bands` は同じ長さ（日数）で渡る前提
 */
export function chartScaleOf(
  bars: (number | null)[],
  bands: (ChartBand | null)[],
  gridColor: string,
): ChartScale {
  return {
    bar: {
      data: bars.map((minutes, index) => ({ index, hours: (minutes ?? 0) / 60 })),
      domainY: [0, BAR_MAX_HOURS],
      yAxis: yAxisOf(CHART_BAR_GRID_HOURS, gridColor),
    },
    band: {
      data: bands.map((band, index) => ({
        index,
        from: (band?.from ?? 0) / 60,
        to: (band?.to ?? 0) / 60,
      })),
      rects: bands.map((band) =>
        band === null
          ? null
          : { top: AXIS_HOURS - band.from / 60, bottom: AXIS_HOURS - band.to / 60 },
      ),
      domainY: [0, AXIS_HOURS],
      yAxis: yAxisOf(CHART_AXIS_GRID_HOURS, gridColor),
    },
  };
}
