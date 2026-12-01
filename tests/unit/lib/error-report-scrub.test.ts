import {
  filterBreadcrumb,
  scrubEvent,
  scrubMessage,
  scrubValues,
  toSendableError,
} from '@/lib/error-report-scrub';

// 共通の値（設計書 05 のテストリスト冒頭）
const SLEEP_AT = 1764107400000;
const SLEEP_OBJECT = { startAt: SLEEP_AT, endAt: 1764136200000, stages: [{ stage: 'deep' }] };
const FRAME = '    at fn (index.bundle:12:34)';
const ISO = '2026-11-25T23:10:00.000Z';
const DRIZZLE_MESSAGE =
  'Failed query: insert into "sleep_sessions" ("id", "start_at", "end_at") values (?, ?, ?)\nparams: s1,1764107400000,1764107400000';

describe('scrubMessage', () => {
  // T010
  it('params: から後ろを行をまたいで params: [omitted] にする', () => {
    expect(scrubMessage(DRIZZLE_MESSAGE)).toBe(
      'Failed query: insert into "sleep_sessions" ("id", "start_at", "end_at") values (?, ?, ?)\nparams: [omitted]',
    );
    expect(scrubMessage('a params: 1\n2\n3')).toBe('a params: [omitted]');
  });

  // T011
  it('ISO の日時・日付を1つの [date] にする（文中・複数・行頭・行末・時差つき）', () => {
    expect(scrubMessage('at 2026-11-25T23:10:00.000Z and 2026-11-26')).toBe('at [date] and [date]');
    expect(scrubMessage('2026-11-25 failed')).toBe('[date] failed');
    expect(scrubMessage('failed on 2026-11-25')).toBe('failed on [date]');
    expect(scrubMessage('a 2026-11-25T23:10:00+09:00 b 2026-11-25T23:10')).toBe(
      'a [date] b [date]',
    );
  });

  // T012
  it('/ 区切りの日付と年のない月日を、年まで1つの [date] にする', () => {
    expect(scrubMessage('a 2026/11/25 b 2026/1/5 c 11/25 d 1/5')).toBe(
      'a [date] b [date] c [date] d [date]',
    );
  });

  // T013
  it('時刻を秒まで1つの [date] にする（範囲は見ない）', () => {
    expect(scrubMessage('7:05 23:10 23:10:05 24:00')).toBe('[date] [date] [date] [date]');
  });

  // T014
  it('片側でも3桁以上の数字の一部は伏せない', () => {
    expect(scrubMessage('ids 123/456')).toBe('ids 123/456');
    expect(scrubMessage('a 12/345')).toBe('a 12/345');
    expect(scrubMessage('line 123:45')).toBe('line 123:45');
    expect(scrubMessage('v 12:345')).toBe('v 12:345');
    // 対照
    expect(scrubMessage('a 12/34')).toBe('a [date]');
    expect(scrubMessage('v 12:34')).toBe('v [date]');
  });

  // T015
  it('10桁以上の数字は [number] にし、9桁は残す', () => {
    expect(scrubMessage('n=123456789 m=1234567890')).toBe('n=123456789 m=[number]');
  });

  // T016
  it('何も当たらない文言はそのまま', () => {
    expect(scrubMessage('Unknown Health Connect SDK status: 3')).toBe(
      'Unknown Health Connect SDK status: 3',
    );
  });

  // T017
  it('空文字・文字列でない値は、渡した値そのものを返す', () => {
    const obj = { a: 1 };
    expect(scrubMessage('')).toBe('');
    expect(scrubMessage(undefined)).toBeUndefined();
    expect(scrubMessage(42)).toBe(42);
    expect(scrubMessage(obj)).toBe(obj);
  });
});

/** 決まった stack と、ほかの値を持つエラー */
function errorWith(message: string, extra: Record<string, unknown> = {}): Error {
  const e = new Error(message);
  e.stack = `Error: ${message}\n${FRAME}`;
  return Object.assign(e, extra);
}

/** 読むと例外を投げる getter を1つ持つエラー */
function throwingOn(key: 'name' | 'message' | 'stack' | 'cause'): Error {
  const e = errorWith('boom', { cause: errorWith('c') });
  Object.defineProperty(e, key, {
    get() {
      throw new Error(`read ${key}`);
    },
  });
  return e;
}

describe('toSendableError', () => {
  // T020
  it('Error の name・message・stack だけを写した別の Error を返す', () => {
    const err = errorWith('boom', { params: [SLEEP_AT], query: 'insert ...', at: SLEEP_AT });
    const r = toSendableError(err, 'x.y');
    expect(r).toBeInstanceOf(Error);
    expect(r).not.toBe(err);
    expect(r.name).toBe('Error');
    expect(r.message).toBe('boom');
    expect(r.stack).toBe(err.stack);
    for (const k of ['params', 'query', 'at', 'cause']) expect(Object.hasOwn(r, k)).toBe(false);
  });

  // T021
  it('instanceof Error でない Error の形のものも、写した値だけにする', () => {
    const native = {
      name: 'NativeError',
      message: 'failed',
      stack: `NativeError: failed\n    at f (a.js:1:2)`,
      startAt: SLEEP_AT,
    };
    const r = toSendableError(native, 'x.y');
    expect(r).toBeInstanceOf(Error);
    expect(r.name).toBe('NativeError');
    expect(r.message).toBe('failed');
    expect(r.stack).toBe(native.stack);
    expect(Object.hasOwn(r, 'startAt')).toBe(false);
    expect(Object.hasOwn(r, 'cause')).toBe(false);
  });

  // T022
  it('cause を3段まで作り直して付け、4段目は付けない', () => {
    const chain = (n: number) => {
      let e: Error | undefined;
      for (let i = n; i >= 0; i -= 1) {
        e = errorWith(`e${i}`, { params: [SLEEP_AT], ...(e ? { cause: e } : {}) });
      }
      return e as Error;
    };
    type WithCause = Error & { cause?: WithCause };
    const three = toSendableError(chain(3), 'x.y') as WithCause;
    const levels = [three.cause, three.cause?.cause, three.cause?.cause?.cause];
    levels.forEach((lv, i) => {
      expect(lv).toBeInstanceOf(Error);
      expect(lv?.message).toBe(`e${i + 1}`);
      expect(lv?.name).toBe('Error');
      expect(lv?.stack).toBe(`Error: e${i + 1}\n${FRAME}`);
      expect(Object.hasOwn(lv as object, 'params')).toBe(false);
    });

    const four = toSendableError(chain(4), 'x.y') as WithCause;
    expect(four.cause?.cause?.cause?.message).toBe('e3');
    expect(four.cause?.cause?.cause?.cause).toBeUndefined();
  });

  // T023
  it('cause が Error の形でなければ付けない', () => {
    for (const cause of ['x', SLEEP_OBJECT]) {
      const r = toSendableError(errorWith('boom', { cause }), 'x.y');
      expect(Object.hasOwn(r, 'cause')).toBe(false);
    }
  });

  // T023a
  it('cause が自分自身を指しても、上限で止まる', () => {
    const e = errorWith('self');
    Object.assign(e, { cause: e });
    type WithCause = Error & { cause?: WithCause };
    const r = toSendableError(e, 'x.y') as WithCause;
    expect(r.cause?.cause?.cause?.message).toBe('self');
    expect(r.cause?.cause?.cause?.cause).toBeUndefined();
  });

  // T024
  it('Error の形でない値は、fallbackName を文言にした Error にし、中身を持たない', () => {
    for (const v of ['text', 42, SLEEP_OBJECT, null]) {
      const r = toSendableError(v, 'sleepRecord.sync');
      expect(r).toBeInstanceOf(Error);
      expect(r.message).toBe('sleepRecord.sync');
      expect(r.cause).toBeUndefined();
      expect(r.stack).toBeUndefined();
      expect(Object.hasOwn(r, 'cause')).toBe(false);
      expect(Object.hasOwn(r, 'stack')).toBe(false);
    }
  });

  // T024a
  it('name と message の片方だけが文字列なら、Error の形とみなさない', () => {
    for (const v of [
      { name: 'X', message: SLEEP_AT },
      { name: 1, message: 'failed', startAt: SLEEP_AT },
    ]) {
      const r = toSendableError(v, 'x.y');
      expect(r.message).toBe('x.y');
      expect(r.stack).toBeUndefined();
      expect(r.cause).toBeUndefined();
      expect(Object.hasOwn(r, 'startAt')).toBe(false);
    }
  });

  // T025
  it('stack の文言の行は伏せ、スタックの行はそのまま写す', () => {
    const e = new Error('Failed query: x');
    e.stack = `Error: Failed query: x\nparams: ${SLEEP_AT}\n${FRAME}\n    at index.bundle:12:34`;
    expect(toSendableError(e, 'x.y').stack).toBe(
      `Error: Failed query: x\nparams: [omitted]\n${FRAME}\n    at index.bundle:12:34`,
    );
  });

  // T025a
  it('at で始まっても 行:列 で終わらない行は伏せる側に回す', () => {
    const e = new Error('x');
    e.stack = `Error: x\n    at 2026-11-25T23:10\n    at fn (native)\n${FRAME}`;
    expect(toSendableError(e, 'x.y').stack).toBe(
      `Error: x\n    at [date]\n    at fn (native)\n${FRAME}`,
    );
  });

  // T026
  it('読むと例外を投げる値は、例外を投げず fallbackName の Error にする', () => {
    const proxy = new Proxy(
      {},
      {
        get() {
          throw new Error('proxy');
        },
        has() {
          throw new Error('proxy');
        },
      },
    );
    for (const v of [
      throwingOn('name'),
      throwingOn('message'),
      throwingOn('stack'),
      throwingOn('cause'),
      proxy,
    ]) {
      const r = toSendableError(v, 'x.y');
      expect(r.message).toBe('x.y');
      expect(r.stack).toBeUndefined();
      expect(r.cause).toBeUndefined();
    }
  });

  // T027
  it('元が stack を持たない・Error でない値から作ったときは stack を持たない', () => {
    const noStack = new Error('boom');
    noStack.stack = undefined;
    expect(toSendableError(noStack, 'x.y').stack).toBeUndefined();
    expect(Object.hasOwn(toSendableError(noStack, 'x.y'), 'stack')).toBe(false);
    expect(toSendableError('text', 'x.y').stack).toBeUndefined();
  });
});

/** 呼ぶたびに新しいイベントを返す（テストリスト冒頭の eventWithDates） */
function eventWithDates(): Record<string, unknown> {
  return {
    level: 'error',
    timestamp: 1,
    message: `boom ${ISO}`,
    exception: {
      values: [
        { type: 'Error', value: `a ${ISO}` },
        { type: 'Error', value: `b ${ISO}` },
      ],
    },
    breadcrumbs: [
      { category: 'log', level: 'info', timestamp: 1, message: `x ${ISO}`, data: { n: 1 } },
      { category: 'console', message: `console ${ISO}` },
    ],
    extra: { s: ISO, n: 3 },
    user: { ip_address: '1.2.3.4' },
    contexts: { device: { name: '太郎の iPhone', model: 'iPhone17,1' } },
  };
}

/** 呼ぶたびに新しいパンくずを返す（テストリスト冒頭の logBreadcrumb） */
function logBreadcrumb(): Record<string, unknown> {
  return {
    category: 'log',
    level: 'info',
    timestamp: 1,
    message: 'x 2026-11-25',
    data: { s: '23:10', n: 1, b: false, z: null, o: {} },
  };
}

/** 読むと例外を投げる getter を key に付ける */
function withThrowingGetter<T extends object>(target: T, key: string): T {
  Object.defineProperty(target, key, {
    enumerable: true,
    get() {
      throw new Error(`read ${key}`);
    },
  });
  return target;
}

type AnyEvent = Record<string, any>;

describe('scrubEvent', () => {
  // T030
  it('message・exception の文言・残したパンくずの message を伏せる', () => {
    const r = scrubEvent(eventWithDates()) as AnyEvent;
    expect(r.message).toBe('boom [date]');
    expect(r.exception.values.map((v: AnyEvent) => v.value)).toEqual(['a [date]', 'b [date]']);
    expect(r.breadcrumbs[0].message).toBe('x [date]');
  });

  // T031
  it('文字列でない message・value・パンくずの message は [omitted] にする', () => {
    const obj = () => ({ startAt: SLEEP_AT });
    const r = scrubEvent({
      message: obj(),
      exception: { values: [{ value: obj() }] },
      breadcrumbs: [{ category: 'log', message: obj() }],
    }) as AnyEvent;
    expect(r.message).toBe('[omitted]');
    expect(r.exception.values[0].value).toBe('[omitted]');
    expect(r.breadcrumbs[0].message).toBe('[omitted]');
  });

  // T032
  it('分類が log でないパンくずを消す', () => {
    const r = scrubEvent({
      breadcrumbs: [
        { category: 'console', message: 'c' },
        { category: 'touch', message: 't' },
        { category: 'navigation', message: 'n' },
        { message: 'none' },
        { category: 'log', message: 'l' },
      ],
    }) as AnyEvent;
    expect(r.breadcrumbs).toEqual([{ category: 'log', message: 'l' }]);
  });

  // T033
  it('パンくずの data と extra の値：文字列は伏せ、数値・真偽値・null は残し、オブジェクト・配列は [omitted]', () => {
    const values = () => ({ s: ISO, n: 3, b: true, z: null, o: { a: 1 }, arr: [1] });
    const expected = { s: '[date]', n: 3, b: true, z: null, o: '[omitted]', arr: '[omitted]' };
    const r = scrubEvent({
      breadcrumbs: [{ category: 'log', data: values() }],
      extra: values(),
    }) as AnyEvent;
    expect(r.breadcrumbs[0].data).toEqual(expected);
    expect(r.extra).toEqual(expected);
  });

  // T034
  it('extra.__serialized__ の睡眠データの中身を残さない', () => {
    const r = scrubEvent({ extra: { __serialized__: SLEEP_OBJECT } }) as AnyEvent;
    expect(r.extra.__serialized__).toBe('[omitted]');
    expect(JSON.stringify(r)).not.toContain(String(SLEEP_AT));
  });

  // T035
  it('user・request・端末名を消し、ほかの contexts とタグは残す', () => {
    const r = scrubEvent({
      user: { ip_address: '1.2.3.4' },
      request: { url: 'x' },
      contexts: { device: { name: '太郎の iPhone', model: 'iPhone17,1' }, os: { name: 'iOS' } },
      tags: { 'log.name': 'a.b' },
    }) as AnyEvent;
    expect(r).not.toHaveProperty('user');
    expect(r).not.toHaveProperty('request');
    expect(r.contexts.device).toEqual({ model: 'iPhone17,1' });
    expect(r.contexts.os).toEqual({ name: 'iOS' });
    expect(r.tags).toEqual({ 'log.name': 'a.b' });
  });

  // T036
  it('ない項目・形の違う項目でも例外を投げず、決まった形を返す', () => {
    const same = [
      {},
      { contexts: {} },
      { contexts: { os: {} } },
      { exception: {} },
      { exception: { values: [] } },
      { exception: { values: [{ type: 'Error' }] } },
      { breadcrumbs: [] },
      { breadcrumbs: [{ category: 'log', message: 'a' }] },
      { breadcrumbs: [{ category: 'log', data: {} }] },
    ];
    for (const input of same) expect(scrubEvent(input)).toEqual(input);
    // value・message のキーを足さない
    expect(scrubEvent({ exception: { values: [{ type: 'Error' }] } })).not.toHaveProperty(
      'exception.values.0.value',
    );
    expect(scrubEvent({ breadcrumbs: [{ category: 'log', data: {} }] })).not.toHaveProperty(
      'breadcrumbs.0.message',
    );

    for (const data of ['x', null, [SLEEP_AT]]) {
      const r = scrubEvent({ breadcrumbs: [{ category: 'log', data }] }) as AnyEvent;
      expect(r.breadcrumbs[0].data).toBe('[omitted]');
    }
    for (const extra of [ISO, [SLEEP_AT], null]) {
      expect((scrubEvent({ extra }) as AnyEvent).extra).toBe('[omitted]');
    }
  });

  // T037
  it('受け取ったイベントを書き換えず、伏せない項目はそのまま写す', () => {
    const e = eventWithDates();
    const before = JSON.stringify(e);
    const r = scrubEvent(e) as AnyEvent;
    expect(r).not.toBe(e);
    expect(JSON.stringify(e)).toBe(before);
    expect(r.level).toBe('error');
    expect(r.timestamp).toBe(1);
    expect(r.breadcrumbs[0].level).toBe('info');
    expect(r.breadcrumbs[0].timestamp).toBe(1);
    expect(scrubEvent(e)).toEqual(r);
  });

  // T038
  it('伏せる途中で例外が起きた項目は [omitted] にし、ほかは伏せた形で返す', () => {
    const first = withThrowingGetter({ type: 'Error' }, 'value');
    const r = scrubEvent({
      message: `m ${ISO}`,
      exception: { values: [first, { type: 'Error', value: `b ${ISO}` }] },
    }) as AnyEvent;
    expect(r.exception.values[0].value).toBe('[omitted]');
    expect(r.exception.values[1].value).toBe('b [date]');
    expect(r.message).toBe('m [date]');
  });
});

describe('filterBreadcrumb・scrubValues', () => {
  // T040
  it('分類 log 以外は null', () => {
    for (const category of ['console', 'touch', 'navigation', 'xhr', undefined]) {
      expect(filterBreadcrumb({ category, message: 'x' })).toBeNull();
    }
  });

  // T041
  it('log のパンくずの message・data を伏せ、level・timestamp は残す。渡したものは書き換えない', () => {
    const b = logBreadcrumb();
    const before = JSON.stringify(b);
    expect(filterBreadcrumb(b)).toEqual({
      category: 'log',
      level: 'info',
      timestamp: 1,
      message: 'x [date]',
      data: { s: '[date]', n: 1, b: false, z: null, o: '[omitted]' },
    });
    expect(JSON.stringify(b)).toBe(before);
  });

  // T041a
  it('文字列でない message は [omitted]', () => {
    expect(filterBreadcrumb({ category: 'log', message: { startAt: SLEEP_AT } })).toEqual({
      category: 'log',
      message: '[omitted]',
    });
  });

  // T041b
  it('scrubValues は undefined の値に [omitted] を足さず、渡したものを書き換えない', () => {
    const input = { a: undefined, n: 1, s: '23:10' };
    const before = { ...input };
    expect(scrubValues(input)).toEqual({ a: undefined, n: 1, s: '[date]' });
    expect(scrubValues(input)).not.toEqual(expect.objectContaining({ a: '[omitted]' }));
    expect(input).toEqual(before);
  });

  // T042
  it('data の値を読むと例外を投げるとき、その値は [omitted] にし、例外を投げない', () => {
    const data = withThrowingGetter({ s: ISO, n: 1 } as Record<string, unknown>, 'bad');
    expect(filterBreadcrumb({ category: 'log', data })).toEqual({
      category: 'log',
      data: { s: '[date]', n: 1, bad: '[omitted]' },
    });
    expect(scrubValues(withThrowingGetter({ n: 1 } as Record<string, unknown>, 'bad'))).toEqual({
      n: 1,
      bad: '[omitted]',
    });
  });
});

// 手順10：impl レビュー1ラウンド目の P2 の直し
describe('手順10 scrubMessage の日付の書き方', () => {
  // T018
  it.each([
    [
      'Wed Nov 25 2026 23:10:00 GMT+0900 (Japan Standard Time)',
      '[date] [date] GMT+0900 (Japan Standard Time)',
    ],
    ['Wed, 25 Nov 2026 14:10:00 GMT', '[date] [date] GMT'],
    ['x Wed Nov 25 2026 y', 'x [date] y'],
    ['Nov 25, 2026', '[date]'],
    ['on November 25', 'on [date]'],
    ['Sept 5', '[date]'],
    ['Sep 5', '[date]'],
    ['Wednesday, November 25, 2026', '[date]'],
    ['Nov 25 2026', '[date]'],
    ['25 Nov 2026', '[date]'],
    ['11/25/2026, 11:10:00 PM', '[date], [date] PM'],
    ['1/5/2026', '[date]'],
  ])('T018 英語の日付 %j → %j', (input, expected) => {
    expect(scrubMessage(input)).toBe(expected);
  });

  // T018a
  it('日本語の日付・時刻・長さを [date] にする（時間・分は桁数を問わない）', () => {
    expect(
      scrubMessage(
        '2026年11月25日 23時10分 7時間32分 11月25日 23時 7時 7時間 32分 a 123分 b 123時間',
      ),
    ).toBe('[date] [date] [date] [date] [date] [date] [date] [date] a [date] b [date]');
  });

  // T019
  it.each([
    'Decimal 5',
    'Mayday 5',
    'Monday 5',
    'nov 25',
    'Nov 2026',
    'Nov 123',
    'xMay 5',
    'ErrorNov 25',
    'NOV 25',
    '125 Nov 2026',
    'a 123時',
    'a 123月5日',
    'a 11月123日',
  ])('T019 境界：%j はそのまま', (input) => {
    expect(scrubMessage(input)).toBe(input);
  });

  it.each([
    ['May 5', '[date]'],
    ['x May 5', 'x [date]'],
    ['a 12時', 'a [date]'],
    ['Nov 25 20261', '[date] 20261'],
    ['25 Nov', '[date]'],
    ['11/25/20261', '[date]/20261'],
    ['26年11月25日', '26年[date]'],
    ['12026年11月25日', '12026年[date]'],
  ])('T019 対照：%j → %j', (input, expected) => {
    expect(scrubMessage(input)).toBe(expected);
  });
});

describe('手順10 toSendableError のスタックの行', () => {
  // T025b
  it('場所が / . を含まない at の行は伏せ、スタックの行は 行:列 を残す', () => {
    const e = new Error('x');
    e.stack = [
      'Error: x',
      '    at 07:30:00',
      '    at 2026-11-25T23:10:00',
      '    at fn (x:12:34)',
      '    at fn (index.bundle:12:34)',
      '    at /app/main.js:12:34',
      '    at anonymous (address at /app/index.bundle:12:34)',
      '    at http://localhost:8081/index.bundle?platform=ios:12:34',
    ].join('\n');
    expect(toSendableError(e, 'x.y').stack).toBe(
      [
        'Error: x',
        '    at [date]',
        '    at [date]',
        '    at fn (x:[date])',
        '    at fn (index.bundle:12:34)',
        '    at /app/main.js:12:34',
        '    at anonymous (address at /app/index.bundle:12:34)',
        '    at http://localhost:8081/index.bundle?platform=ios:12:34',
      ].join('\n'),
    );
    const noIndent = new Error('x');
    noIndent.stack = 'Error: x\nat fn (index.bundle:12:34)';
    expect(toSendableError(noIndent, 'x.y').stack).toBe('Error: x\nat fn (index.bundle:12:34)');
  });
});

describe('手順10 scrubEvent・scrubValues・filterBreadcrumb の形と数値', () => {
  const NUMBERS = {
    ms: SLEEP_AT,
    sec: 1764107400,
    b10: 1000000000,
    b9: 999999999,
    neg: -SLEEP_AT,
    negB10: -1000000000,
    negB9: -999999999,
    inf: Infinity,
    negInf: -Infinity,
    n: 3,
    nan: NaN,
  };
  const NUMBERS_SCRUBBED = {
    ms: '[number]',
    sec: '[number]',
    b10: '[number]',
    b9: 999999999,
    neg: '[number]',
    negB10: '[number]',
    negB9: -999999999,
    inf: '[number]',
    negInf: '[number]',
    n: 3,
    nan: NaN,
  };

  // T033a
  it('絶対値が 1e9 以上の数値は [number]、それ以外は残す', () => {
    expect(scrubValues({ ...NUMBERS })).toEqual(NUMBERS_SCRUBBED);
    const r = scrubEvent({
      extra: { ...NUMBERS },
      breadcrumbs: [{ category: 'log', data: { ...NUMBERS } }],
    }) as AnyEvent;
    expect(r.extra).toEqual(NUMBERS_SCRUBBED);
    expect(r.breadcrumbs[0].data).toEqual(NUMBERS_SCRUBBED);
  });

  // T041c
  it('filterBreadcrumb も大きな数値を [number] にする', () => {
    expect(filterBreadcrumb({ category: 'log', data: { ms: SLEEP_AT, b9: 999999999 } })).toEqual({
      category: 'log',
      data: { ms: '[number]', b9: 999999999 },
    });
  });

  // T036a
  it.each<[string, Record<string, unknown>, Record<string, unknown>]>([
    ['exception が文字列', { exception: 'x' }, { exception: '[omitted]' }],
    ['exception が null', { exception: null }, { exception: '[omitted]' }],
    ['exception が配列', { exception: [] }, { exception: '[omitted]' }],
    [
      'values が配列でない',
      { exception: { values: { 0: { value: ISO } } } },
      { exception: { values: '[omitted]' } },
    ],
    ['values が null', { exception: { values: null } }, { exception: { values: '[omitted]' } }],
    [
      'values の要素がオブジェクトでない',
      { exception: { values: [ISO, { value: ISO }] } },
      { exception: { values: ['[omitted]', { value: '[date]' }] } },
    ],
    [
      'values の要素が null',
      { exception: { values: [null] } },
      { exception: { values: ['[omitted]'] } },
    ],
    [
      'breadcrumbs が配列でない',
      { breadcrumbs: { a: { category: 'console', message: '23:10' } } },
      { breadcrumbs: '[omitted]' },
    ],
    ['breadcrumbs が null', { breadcrumbs: null }, { breadcrumbs: '[omitted]' }],
    [
      'breadcrumbs の要素がオブジェクトでない',
      { breadcrumbs: ['23:10', null, SLEEP_AT, [1], { category: 'log', message: 'a' }] },
      { breadcrumbs: [{ category: 'log', message: 'a' }] },
    ],
    ['contexts が文字列', { contexts: 'x' }, { contexts: '[omitted]' }],
    ['contexts が null', { contexts: null }, { contexts: '[omitted]' }],
    ['contexts が配列', { contexts: ['2026-11-25'] }, { contexts: '[omitted]' }],
    ['device が文字列', { contexts: { device: 'x' } }, { contexts: { device: '[omitted]' } }],
    ['device が null', { contexts: { device: null } }, { contexts: { device: '[omitted]' } }],
    ['device が配列', { contexts: { device: [] } }, { contexts: { device: '[omitted]' } }],
  ])('T036a %s', (_label, input, expected) => {
    expect(scrubEvent(input)).toEqual(expected);
  });

  it('T036a パンくずの category を読むと例外を投げるとき、breadcrumbs 全体を [omitted] にする', () => {
    const bad = withThrowingGetter({} as Record<string, unknown>, 'category');
    expect(scrubEvent({ breadcrumbs: [bad, { category: 'log', message: 'a' }] })).toEqual({
      breadcrumbs: '[omitted]',
    });
  });

  it('T036a Object.create(null) の device はふつうのオブジェクトとして写し、Date の extra は自分のキーだけ写す', () => {
    const device = Object.assign(Object.create(null), { name: 'x', model: 'm' });
    const r = scrubEvent({ contexts: { device } }) as AnyEvent;
    expect(r.contexts.device).toEqual({ model: 'm' });
    const withDate = scrubEvent({ extra: new Date(SLEEP_AT) }) as AnyEvent;
    expect(withDate.extra).toEqual({});
    const json = JSON.stringify(withDate);
    expect(json).not.toContain(String(SLEEP_AT));
    expect(json).not.toContain('2026');
  });

  // T036b
  it('値が undefined の項目は [omitted] にしない', () => {
    const r = scrubEvent({
      exception: undefined,
      breadcrumbs: undefined,
      contexts: undefined,
      extra: undefined,
    }) as AnyEvent;
    for (const key of ['exception', 'breadcrumbs', 'contexts', 'extra'])
      expect(r[key]).toBeUndefined();
    const nested = scrubEvent({
      contexts: { device: undefined },
      exception: { values: undefined },
    }) as AnyEvent;
    expect(nested.contexts.device).toBeUndefined();
    expect(nested.exception.values).toBeUndefined();
    const crumbs = scrubEvent({ breadcrumbs: [{ category: 'log', data: undefined }] }) as AnyEvent;
    expect(crumbs.breadcrumbs[0].data).toBeUndefined();
    expect(filterBreadcrumb({ category: 'log', data: undefined })?.data).toBeUndefined();
  });
});
