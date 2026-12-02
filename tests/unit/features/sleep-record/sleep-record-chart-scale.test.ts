// 描画の縮尺（設計書 docs/features/04_visual-design.md の 3.10.11・U19、テストリスト T302・T303）
import { chartScaleOf } from '@/features/sleep-record/sleep-record-chart-scale';

const BAR_Y_AXIS = [{ tickValues: [0, 4, 8, 12], tickCount: 4, lineColor: '#123456' }];
const BAND_Y_AXIS = [{ tickValues: [0, 6, 12, 18, 24], tickCount: 5, lineColor: '#123456' }];

describe('chartScaleOf', () => {
  it('T302 分を時間の単位にし（丸めず・上限を超えても切らない）、帯は上下を反転した位置も作る', () => {
    const scale = chartScaleOf(
      [720, 0, null, 415, 750],
      [
        { from: 0, to: 1440 },
        { from: 300, to: 766 },
        null,
        { from: 0, to: 0 },
        { from: 0, to: 1500 },
      ],
      '#123456',
    );

    expect(scale.bar.data).toEqual([
      { index: 0, hours: 12 },
      { index: 1, hours: 0 },
      { index: 2, hours: 0 },
      { index: 3, hours: 415 / 60 },
      { index: 4, hours: 12.5 },
    ]);
    // 割り切れない値は丸めない（toEqual でなく toBe で値そのものを見る）
    expect(scale.bar.data[3].hours).toBe(415 / 60);
    expect(scale.bar.domainY).toEqual([0, 12]);
    expect(scale.bar.yAxis).toEqual(BAR_Y_AXIS);

    expect(scale.band.data).toEqual([
      { index: 0, from: 0, to: 24 },
      { index: 1, from: 5, to: 766 / 60 },
      { index: 2, from: 0, to: 0 },
      { index: 3, from: 0, to: 0 },
      { index: 4, from: 0, to: 25 },
    ]);
    expect(scale.band.data[1].to).toBe(766 / 60);
    expect(scale.band.rects).toEqual([
      { top: 24, bottom: 0 },
      { top: 19, bottom: 24 - 766 / 60 },
      null,
      { top: 24, bottom: 24 },
      { top: 24, bottom: -1 },
    ]);
    expect(scale.band.rects[1]?.bottom).toBe(24 - 766 / 60);
    expect(scale.band.domainY).toEqual([0, 24]);
    expect(scale.band.yAxis).toEqual(BAND_Y_AXIS);
  });

  it('T303 日がないときは data と rects が空で、縦の範囲と横線は同じ', () => {
    const scale = chartScaleOf([], [], '#123456');

    expect(scale.bar.data).toEqual([]);
    expect(scale.band.data).toEqual([]);
    expect(scale.band.rects).toEqual([]);
    expect(scale.bar.domainY).toEqual([0, 12]);
    expect(scale.band.domainY).toEqual([0, 24]);
    expect(scale.bar.yAxis).toEqual(BAR_Y_AXIS);
    expect(scale.band.yAxis).toEqual(BAND_Y_AXIS);
  });
});
