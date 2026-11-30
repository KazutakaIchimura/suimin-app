import {
  formatCandidate,
  formatCandidateParts,
  formatEntry,
  formatEntryParts,
  formatNextAlarm,
  formatNextAlarmParts,
  formatParams,
} from '@/features/smart-alarm/smart-alarm-format.service';
import type { CycleParams } from '@/features/smart-alarm/smart-alarm.types';

/** JST の日時（`2026-11-28T23:59` の形）を UNIX ミリ秒にする */
const jst = (local: string) => new Date(`${local}:00+09:00`).getTime();

describe('formatCandidate', () => {
  // T044
  it('今から寝るは「後」を付け、起床時刻を指定は付けない', () => {
    expect(
      formatCandidate(
        { kind: 'cycle', cycles: 4, at: jst('2026-11-28T05:14'), minutesFromBase: 374 },
        'now',
      ),
    ).toBe('5:14 4サイクル（6時間14分後）');
    expect(
      formatCandidate(
        { kind: 'cycle', cycles: 4, at: jst('2026-11-28T04:44'), minutesFromBase: 374 },
        'wake',
      ),
    ).toBe('4:44 4サイクル（6時間14分）');
    expect(
      formatCandidate(
        { kind: 'desired', at: jst('2026-11-28T07:00'), minutesFromBase: 510 },
        'wake',
      ),
    ).toBe('7:00 希望の時刻（8時間30分）');
  });

  // T053
  it.each([
    [
      { kind: 'cycle', cycles: 1, at: jst('2026-11-28T00:14'), minutesFromBase: 44 },
      '0:14 1サイクル（44分）',
    ],
    [
      { kind: 'desired', at: jst('2026-11-27T23:15'), minutesFromBase: 45 },
      '23:15 希望の時刻（45分）',
    ],
  ] as const)('1時間未満は分だけ：%s', (candidate, expected) => {
    expect(formatCandidate(candidate, 'wake')).toBe(expected);
  });
});

describe('formatParams', () => {
  const standard = (onsetMissing: number, cycleMissing: number): CycleParams => ({
    onsetMinutes: 14,
    onsetSource: { kind: 'standard', missingDays: onsetMissing },
    cycleMinutes: 90,
    cycleSource: { kind: 'standard', missingDays: cycleMissing },
  });

  // T045
  it.each([
    [
      '両方標準値',
      standard(9, 14),
      '入眠 14分（標準値。あと 9日分の記録で切り替わります）・1サイクル 90分（標準値。あと 14日分の記録で切り替わります）',
    ],
    [
      '入眠だけ実績',
      { ...standard(0, 14), onsetMinutes: 8, onsetSource: { kind: 'estimated' } },
      '入眠 8分（あなたの記録）・1サイクル 90分（標準値。あと 14日分の記録で切り替わります）',
    ],
    [
      '両方実績',
      {
        onsetMinutes: 8,
        onsetSource: { kind: 'estimated' },
        cycleMinutes: 95,
        cycleSource: { kind: 'estimated' },
      },
      '入眠 8分（あなたの記録）・1サイクル 95分（あなたの記録）',
    ],
    [
      'サイクルだけ実績',
      { ...standard(1, 0), cycleMinutes: 95, cycleSource: { kind: 'estimated' } },
      '入眠 14分（標準値。あと 1日分の記録で切り替わります）・1サイクル 95分（あなたの記録）',
    ],
  ] as [string, CycleParams, string][])('%s', (_label, params, expected) => {
    expect(formatParams(params)).toBe(expected);
  });
});

describe('formatNextAlarm・formatEntry', () => {
  // T046
  it.each([
    [{ at: jst('2026-11-28T23:59'), snoozed: false }, '次のアラーム 23:59', 'アラーム 23:59'],
    [
      { at: jst('2026-11-29T00:00'), snoozed: false },
      '次のアラーム 11月29日（日） 0:00',
      'アラーム 11月29日（日） 0:00',
    ],
    [
      { at: jst('2026-11-29T07:09'), snoozed: true },
      '次のアラーム 11月29日（日） 7:09（スヌーズ）',
      'アラーム 11月29日（日） 7:09（スヌーズ）',
    ],
    [null, 'アラームは設定されていません', 'アラーム 未設定'],
  ])('今 11/28 23:59 で %p', (next, screen, entry) => {
    const now = new Date(jst('2026-11-28T23:59'));
    expect(formatNextAlarm(next, now)).toBe(screen);
    expect(formatEntry({ kind: 'loaded', next }, now)).toBe(entry);
  });

  // T047
  it('今 11/29 0:00 で 0:00 のアラームは今日なので日付なし', () => {
    const now = new Date(jst('2026-11-29T00:00'));
    const next = { at: jst('2026-11-29T00:00'), snoozed: false };
    expect(formatNextAlarm(next, now)).toBe('次のアラーム 0:00');
    expect(formatEntry({ kind: 'loaded', next }, now)).toBe('アラーム 0:00');
  });

  // T009
  it('今日のスヌーズは日付なしで「（スヌーズ）」を付ける', () => {
    const now = new Date(jst('2026-11-29T07:00'));
    const next = { at: jst('2026-11-29T07:09'), snoozed: true };
    expect(formatNextAlarm(next, now)).toBe('次のアラーム 7:09（スヌーズ）');
    expect(formatEntry({ kind: 'loaded', next }, now)).toBe('アラーム 7:09（スヌーズ）');
  });

  // T048
  it.each([[{ kind: 'loading' }], [{ kind: 'failed' }]] as const)(
    '%p の入口は「アラーム」だけ',
    (state) => {
      expect(formatEntry(state, new Date(jst('2026-11-28T23:59')))).toBe('アラーム');
    },
  );
});

// ---- 04 分けた文言（設計書 docs/features/04_visual-design.md のテストリスト 手順5、U13）----
describe('formatCandidateParts', () => {
  const cycle4 = {
    kind: 'cycle',
    cycles: 4,
    at: jst('2026-11-29T05:48'),
    minutesFromBase: 374,
  } as const;

  // T060
  it('今から寝るのサイクルは、時刻と「◯サイクル・◯時間◯分後」', () => {
    expect(formatCandidateParts(cycle4, 'now')).toEqual({
      time: '5:48',
      detail: '4サイクル・6時間14分後',
    });
  });

  // T061
  it('起床時刻を指定のサイクルは「後」を付けない', () => {
    expect(formatCandidateParts(cycle4, 'wake')).toEqual({
      time: '5:48',
      detail: '4サイクル・6時間14分',
    });
  });

  // T062
  it('希望の時刻は「希望の時刻・◯時間◯分」', () => {
    expect(
      formatCandidateParts(
        { kind: 'desired', at: jst('2026-11-29T07:00'), minutesFromBase: 510 },
        'wake',
      ),
    ).toEqual({ time: '7:00', detail: '希望の時刻・8時間30分' });
  });

  // T063
  it.each([
    [{ ...cycle4, minutesFromBase: 360 }, 'now', '4サイクル・6時間0分後'],
    [
      { kind: 'desired', at: jst('2026-11-29T07:00'), minutesFromBase: 59 },
      'wake',
      '希望の時刻・59分',
    ],
    [
      { kind: 'desired', at: jst('2026-11-29T07:00'), minutesFromBase: 60 },
      'wake',
      '希望の時刻・1時間0分',
    ],
  ] as const)('時間の境目（%#）：%s', (candidate, mode, detail) => {
    expect(formatCandidateParts(candidate, mode).detail).toBe(detail);
  });

  // T064
  it.each([
    ['2026-11-29T00:00', '0:00'],
    ['2026-11-29T09:05', '9:05'],
    ['2026-11-29T10:00', '10:00'],
    ['2026-11-29T23:59', '23:59'],
  ])('時刻 %s は「%s」（時は0埋めなし、分は2桁）', (at, time) => {
    expect(formatCandidateParts({ ...cycle4, at: jst(at) }, 'now').time).toBe(time);
  });
});

describe('formatNextAlarmParts', () => {
  // T066
  it('設定がなければ null', () => {
    expect(formatNextAlarmParts(null, new Date(jst('2026-11-28T23:34')))).toBeNull();
  });

  // T067
  it('今日の時刻は注記なし、スヌーズは「（スヌーズ）」', () => {
    const now = new Date(jst('2026-11-28T05:00'));
    expect(formatNextAlarmParts({ at: jst('2026-11-28T06:48'), snoozed: false }, now)).toEqual({
      caption: '次のアラーム',
      time: '6:48',
      note: null,
    });
    expect(formatNextAlarmParts({ at: jst('2026-11-28T06:48'), snoozed: true }, now)).toEqual({
      caption: '次のアラーム',
      time: '6:48',
      note: '（スヌーズ）',
    });
  });

  // T068
  it('明日の時刻は日付、明日のスヌーズは日付と「（スヌーズ）」', () => {
    const now = new Date(jst('2026-11-28T23:34'));
    expect(formatNextAlarmParts({ at: jst('2026-11-29T05:48'), snoozed: false }, now)).toEqual({
      caption: '次のアラーム',
      time: '5:48',
      note: '11月29日（日）',
    });
    expect(formatNextAlarmParts({ at: jst('2026-11-29T05:48'), snoozed: true }, now)).toEqual({
      caption: '次のアラーム',
      time: '5:48',
      note: '11月29日（日）（スヌーズ）',
    });
  });

  // T069
  it('日付の境目：今 23:59・アラーム 0:00 は日付付き、今 0:00・アラーム 23:59 は日付なし', () => {
    expect(
      formatNextAlarmParts(
        { at: jst('2026-11-29T00:00'), snoozed: false },
        new Date(jst('2026-11-28T23:59')),
      ),
    ).toEqual({ caption: '次のアラーム', time: '0:00', note: '11月29日（日）' });
    expect(
      formatNextAlarmParts(
        { at: jst('2026-11-28T23:59'), snoozed: false },
        new Date(jst('2026-11-28T00:00')),
      ),
    ).toEqual({ caption: '次のアラーム', time: '23:59', note: null });
  });

  // T070
  it('年が違えば年付きの日付', () => {
    expect(
      formatNextAlarmParts(
        { at: jst('2027-01-01T06:00'), snoozed: false },
        new Date(jst('2026-12-31T23:00')),
      ),
    ).toEqual({ caption: '次のアラーム', time: '6:00', note: '2027年1月1日（金）' });
  });
});

describe('formatEntryParts', () => {
  const now = new Date(jst('2026-11-28T23:34'));

  // T071
  it.each([[{ kind: 'loading' }], [{ kind: 'failed' }]] as const)(
    '読み込み中・読み取りの失敗（%o）は値なし',
    (state) => {
      expect(formatEntryParts(state, now)).toEqual({ caption: 'アラーム', value: null });
    },
  );

  // T072
  it('設定がなければ「未設定」', () => {
    expect(formatEntryParts({ kind: 'loaded', next: null }, now)).toEqual({
      caption: 'アラーム',
      value: '未設定',
    });
  });

  // T073
  it.each([
    ['2026-11-28T05:00', '2026-11-28T06:48', false, '6:48'],
    ['2026-11-28T05:00', '2026-11-28T06:48', true, '6:48（スヌーズ）'],
    ['2026-11-28T23:34', '2026-11-29T05:48', false, '11月29日（日） 5:48'],
    ['2026-11-28T23:34', '2026-11-29T05:48', true, '11月29日（日） 5:48（スヌーズ）'],
  ])('今 %s・アラーム %s（スヌーズ %s）は「%s」', (nowAt, at, snoozed, value) => {
    expect(
      formatEntryParts({ kind: 'loaded', next: { at: jst(at), snoozed } }, new Date(jst(nowAt))),
    ).toEqual({ caption: 'アラーム', value });
  });

  // T074
  it('日付の境目：今 23:59・アラーム 0:00 は日付付き、今 0:00・アラーム 23:59 は日付なし', () => {
    expect(
      formatEntryParts(
        { kind: 'loaded', next: { at: jst('2026-11-29T00:00'), snoozed: false } },
        new Date(jst('2026-11-28T23:59')),
      ),
    ).toEqual({ caption: 'アラーム', value: '11月29日（日） 0:00' });
    expect(
      formatEntryParts(
        { kind: 'loaded', next: { at: jst('2026-11-28T23:59'), snoozed: false } },
        new Date(jst('2026-11-28T00:00')),
      ),
    ).toEqual({ caption: 'アラーム', value: '23:59' });
  });

  // T076
  it('年が違えば年付きの日付', () => {
    expect(
      formatEntryParts(
        { kind: 'loaded', next: { at: jst('2027-01-01T06:00'), snoozed: false } },
        new Date(jst('2026-12-31T23:00')),
      ),
    ).toEqual({ caption: 'アラーム', value: '2027年1月1日（金） 6:00' });
  });
});
