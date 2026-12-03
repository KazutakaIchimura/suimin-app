// グラフを描くだけの部品（設計書 docs/features/02_sleep-chart.md の 3.3、04_visual-design.md の 3.10.11）。
// 整形済みの値（日ごとの棒の高さ・帯の上端と下端。分）を受け取り、chartScaleOf の結果（時間）を CartesianChart に渡すだけ。
// Jest では何も描かない部品に差し替える
import { Rect } from '@shopify/react-native-skia';
import { StyleSheet, View } from 'react-native';
import { Bar, CartesianChart } from 'victory-native';

import { chartScaleOf } from '@/features/sleep-record/sleep-record-chart-scale';
import { type ChartBand } from '@/features/sleep-record/sleep-record.types';
import { space } from '@/lib/ui/app-sizes';

type Props = {
  /** 日ごとの棒の高さ（分。0〜`CHART_BAR_MAX_MINUTES`）。値なしは `null` */
  bars: (number | null)[];
  /** 日ごとの帯（軸の分。0〜`CHART_AXIS_MINUTES`）。描かない日は `null` */
  bands: (ChartBand | null)[];
  /** 棒の色（配色の `chartBar`。04 の 3.4） */
  barColor: string;
  /** 帯の色（配色の `chartBand`） */
  bandColor: string;
  /** 横線の色（配色の `chartGrid`。04 の 3.10.11） */
  gridColor: string;
};

export function SleepRecordChartCanvas({ bars, bands, barColor, bandColor, gridColor }: Props) {
  const count = Math.max(bars.length, 1);
  // 横軸の範囲を -0.5〜日数-0.5 にして、i 日目を、日ごとに等分した重ねたボタンの i 番目の列の中央に描く
  const xDomain: [number, number] = [-0.5, count - 0.5];
  const columnWidth = (bounds: { left: number; right: number }) =>
    (bounds.right - bounds.left) / count;
  // 時間の単位にする（分のままだと victory-native が縦の範囲を nice() で広げ、棒・帯が縮むため）
  const { bar, band } = chartScaleOf(bars, bands, gridColor);

  return (
    <View style={styles.charts}>
      <View style={styles.chart}>
        <CartesianChart
          data={bar.data}
          xKey="index"
          yKeys={['hours']}
          domain={{ x: xDomain, y: bar.domainY }}
          yAxis={bar.yAxis}
        >
          {({ points, chartBounds }) => (
            <Bar
              points={points.hours}
              chartBounds={chartBounds}
              color={barColor}
              barWidth={Math.max(4, columnWidth(chartBounds) * 0.6)}
            />
          )}
        </CartesianChart>
      </View>
      <View style={styles.chart}>
        <CartesianChart
          data={band.data}
          xKey="index"
          yKeys={['from', 'to']}
          domain={{ x: xDomain, y: band.domainY }}
          yAxis={band.yAxis}
        >
          {({ points, yScale, chartBounds }) => {
            const width = Math.max(4, columnWidth(chartBounds) * 0.6);
            return points.from.map((point, i) => {
              const rect = band.rects[i];
              // 上下を反転した位置：軸の 0（前日 18:00）がグラフの上端、24（当日 18:00）が下端
              return rect === null ? null : (
                <Rect
                  key={i}
                  x={point.x - width / 2}
                  y={yScale(rect.top)}
                  width={width}
                  height={yScale(rect.bottom) - yScale(rect.top)}
                  color={bandColor}
                />
              );
            });
          }}
        </CartesianChart>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // 2つのグラフの間を、目盛りの文字の列（列の間 space.xl）とそろえる（04 の 3.10.11）
  charts: { gap: space.xl },
  chart: { height: 180 },
});
