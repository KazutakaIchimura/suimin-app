import vm from 'node:vm';

import { logger, setLogReporter, type LogReporter } from '@/lib/logger';

describe('logger', () => {
  let infoSpy: jest.SpyInstance;
  let warnSpy: jest.SpyInstance;
  let errorSpy: jest.SpyInstance;

  beforeEach(() => {
    infoSpy = jest.spyOn(console, 'info').mockImplementation(() => {});
    warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  // T001
  it('info は name と値を1行の JSON で console.info にだけ出す', () => {
    logger.info('a.b', { requestId: 'r1', count: 3 });

    expect(infoSpy).toHaveBeenCalledTimes(1);
    const args = infoSpy.mock.calls[0];
    expect(args).toHaveLength(1);
    expect(typeof args[0]).toBe('string');
    expect(args[0]).not.toContain('\n');
    expect(JSON.parse(args[0])).toEqual(
      expect.objectContaining({ name: 'a.b', requestId: 'r1', count: 3 }),
    );
    expect(warnSpy).not.toHaveBeenCalled();
    expect(errorSpy).not.toHaveBeenCalled();
  });

  // T002
  it('warn は console.warn にだけ、error は console.error にだけ1回出す', () => {
    logger.warn('a.b', {});
    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(JSON.parse(warnSpy.mock.calls[0][0]).name).toBe('a.b');
    expect(infoSpy).not.toHaveBeenCalled();
    expect(errorSpy).not.toHaveBeenCalled();

    warnSpy.mockClear();
    logger.error('a.b', {});
    expect(errorSpy).toHaveBeenCalledTimes(1);
    expect(JSON.parse(errorSpy.mock.calls[0][0]).name).toBe('a.b');
    expect(infoSpy).not.toHaveBeenCalled();
    expect(warnSpy).not.toHaveBeenCalled();
  });

  // T003
  it('err に Error を渡すと、種別・メッセージ・スタックに整形される', () => {
    const err = new TypeError('boom');

    logger.error('a.b', { err });

    expect(JSON.parse(errorSpy.mock.calls[0][0]).err).toEqual({
      type: 'TypeError',
      message: 'boom',
      stack: err.stack,
    });
  });

  // T004
  it('err に Error 以外（文字列）を渡すと、メッセージとして出る', () => {
    logger.error('a.b', { err: 'just text' });

    expect(JSON.parse(errorSpy.mock.calls[0][0]).err.message).toBe('just text');
  });

  // T005
  it('err 以外のオブジェクト・配列は "[omitted]" に置き換わり、中身が出ない', () => {
    const data = { startAt: 1764000000000, stage: 'deep' };
    const list = [1, 2];

    logger.info('a.b', { data, list });

    const line: string = infoSpy.mock.calls[0][0];
    const parsed = JSON.parse(line);
    expect(parsed.data).toBe('[omitted]');
    expect(parsed.list).toBe('[omitted]');
    expect(line).not.toContain('1764000000000');
    expect(line).not.toContain('deep');
  });

  // T006
  it('null は null で出て、undefined のキーは出ない。真偽値・文字列はそのまま', () => {
    logger.info('a.b', { a: null, b: undefined, c: true, d: 'x' });

    const parsed = JSON.parse(infoSpy.mock.calls[0][0]);
    expect(parsed.a).toBeNull();
    expect(Object.prototype.hasOwnProperty.call(parsed, 'b')).toBe(false);
    expect(parsed.c).toBe(true);
    expect(parsed.d).toBe('x');
  });

  // T007
  it('スタックのない Error は stack なしで出る', () => {
    const err = new Error('no stack');
    err.stack = undefined;

    logger.error('a.b', { err });

    const parsed = JSON.parse(errorSpy.mock.calls[0][0]);
    expect(parsed.err).toEqual({ type: 'Error', message: 'no stack' });
    expect(Object.prototype.hasOwnProperty.call(parsed.err, 'stack')).toBe(false);
  });

  /** console.error に出た1行目を JSON にしたもの */
  const errorEntry = () => JSON.parse(errorSpy.mock.calls[0][0]);

  // T197
  it('別の実行環境で作られた Error（instanceof が偽）も種別・メッセージ・スタックに整形する', () => {
    const err = vm.runInNewContext("new TypeError('boom')") as Error;
    expect(err instanceof Error).toBe(false);

    logger.error('a.b', { err });

    expect(errorEntry().err).toEqual({ type: 'TypeError', message: 'boom', stack: err.stack });
  });

  // T197
  it('別の実行環境で作られた Error で stack がなければ、stack のキーを出さない', () => {
    const err = vm.runInNewContext(
      "const e = new TypeError('boom'); delete e.stack; e.stack = undefined; e",
    ) as Error;
    expect(err instanceof Error).toBe(false);

    logger.error('a.b', { err });

    expect(errorEntry().err).toEqual({ type: 'TypeError', message: 'boom' });
  });

  // T201
  it.each([
    ['message が数値', { message: 98765 }],
    ['name がない', { message: 'secret-msg-x' }],
    ['name は文字列で message が数値', { name: 'Error', message: 98765 }],
    ['name が数値で message は文字列', { name: 12345, message: 'secret-msg-x' }],
    ['どちらも数値', { name: 12345, message: 98765 }],
    ['睡眠らしい値', { startAt: 1764000000000, stage: 'deep' }],
  ])('Error の形でないオブジェクト（%s）は中身を出さない', (_label, err) => {
    logger.error('a.b', { err });

    expect(errorEntry().err).toEqual({ message: '[omitted]' });
    const line = errorSpy.mock.calls[0][0] as string;
    for (const text of ['98765', 'secret-msg-x', '12345', '1764000000000', 'deep']) {
      expect(line).not.toContain(text);
    }
  });

  // T201（反対側）
  it('name と message がどちらも文字列の普通のオブジェクトは Error として整形する', () => {
    logger.error('a.b', { err: { name: 'MyError', message: 'm' } });

    expect(errorEntry().err).toEqual({ type: 'MyError', message: 'm' });
  });

  // T202
  it.each([
    [
      'err が null プロトタイプのオブジェクト',
      () => ({ err: Object.create(null) }),
      { err: { message: '[omitted]' } },
    ],
    ['err が BigInt', () => ({ err: BigInt(1) }), { err: { message: '[omitted]' } }],
    ['フィールドが BigInt', () => ({ big: BigInt(1) }), { big: '[omitted]' }],
  ])('整形できない値（%s）でも例外を投げず1行出す', (_label, fields, expected) => {
    expect(() => logger.error('a.b', fields())).not.toThrow();

    expect(errorSpy).toHaveBeenCalledTimes(1);
    expect(errorEntry()).toEqual({ name: 'a.b', ...expected });
  });

  // T202
  it('err の name を読むと例外を投げる値でも、例外を投げず name と logFailed だけの1行を出す', () => {
    const err = new Proxy(
      {},
      {
        get() {
          throw new Error('trap');
        },
      },
    );

    expect(() => logger.error('a.b', { err })).not.toThrow();

    expect(errorSpy).toHaveBeenCalledTimes(1);
    expect(errorEntry()).toEqual({ name: 'a.b', logFailed: true });
  });

  // T207
  it.each([
    [404, { message: '404' }],
    [0, { message: '0' }],
    [false, { message: 'false' }],
  ])('err に %p を渡すと文字列にしてメッセージに出す', (err, expected) => {
    logger.error('a.b', { err });

    expect(errorEntry().err).toEqual(expected);
  });

  // T207
  it('err が null なら null、undefined ならキーを出さない', () => {
    logger.error('a.b', { err: null });
    logger.error('a.c', { err: undefined });

    expect(JSON.parse(errorSpy.mock.calls[0][0]).err).toBeNull();
    expect(JSON.parse(errorSpy.mock.calls[1][0])).toEqual({ name: 'a.c' });
  });
});

// 設計書 05 のテストリスト（T050〜T057）：エラー監視への送り先
describe('logger の送り先', () => {
  const SLEEP_OBJECT = {
    startAt: 1764107400000,
    endAt: 1764136200000,
    stages: [{ stage: 'deep' }],
  };
  let reporter: { [K in keyof LogReporter]: jest.Mock };
  let infoSpy: jest.SpyInstance;
  let warnSpy: jest.SpyInstance;
  let errorSpy: jest.SpyInstance;

  beforeEach(() => {
    infoSpy = jest.spyOn(console, 'info').mockImplementation(() => {});
    warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    reporter = { error: jest.fn(), message: jest.fn(), breadcrumb: jest.fn() };
    setLogReporter(reporter);
  });

  afterEach(() => {
    setLogReporter(null);
    jest.restoreAllMocks();
  });

  /** 読むと例外を投げる getter を key に持つ fields */
  function throwingFields(
    key: string,
    rest: Record<string, unknown> = {},
  ): Record<string, unknown> {
    const fields = { ...rest };
    Object.defineProperty(fields, key, {
      enumerable: true,
      get() {
        throw new Error(`read ${key}`);
      },
    });
    return fields;
  }

  const lastJson = (spy: jest.SpyInstance) => JSON.parse(spy.mock.calls.at(-1)[0]);

  // T050
  it('error に Error を渡すと、送り先の error に name・同じエラー・伏せた要約が渡る', () => {
    const err = new Error('boom');
    logger.error('a.b', { requestId: 'r1', count: 2, raw: SLEEP_OBJECT, err });
    expect(reporter.error).toHaveBeenCalledTimes(1);
    expect(reporter.error).toHaveBeenCalledWith('a.b', err, {
      requestId: 'r1',
      count: 2,
      raw: '[omitted]',
    });
    expect(reporter.error.mock.calls[0][1]).toBe(err);
    expect(reporter.message).not.toHaveBeenCalled();
    expect(reporter.breadcrumb).not.toHaveBeenCalled();
  });

  // T051
  it('Error の形でない err も、作り直さずに送り先の error に渡す', () => {
    logger.error('a.b', { err: 'text' });
    logger.error('a.b', { err: SLEEP_OBJECT });
    expect(reporter.error).toHaveBeenNthCalledWith(1, 'a.b', 'text', {});
    expect(reporter.error).toHaveBeenNthCalledWith(2, 'a.b', SLEEP_OBJECT, {});
    expect(reporter.error.mock.calls[1][1]).toBe(SLEEP_OBJECT);
  });

  // T051a
  it('undefined・null 以外は偽の値でも、エラーとして送り先の error に渡す', () => {
    logger.error('a.b', { err: 0 });
    logger.error('a.b', { err: '' });
    logger.error('a.b', { err: false });
    expect(reporter.error.mock.calls).toEqual([
      ['a.b', 0, {}],
      ['a.b', '', {}],
      ['a.b', false, {}],
    ]);
    expect(reporter.message).not.toHaveBeenCalled();
  });

  // T052
  it('err がない・undefined・null なら、送り先の message に name と要約が渡る', () => {
    logger.error('a.b', { opened: false });
    logger.error('a.b', { err: undefined });
    logger.error('a.b', { err: null });
    expect(reporter.message.mock.calls).toEqual([
      ['a.b', { opened: false }],
      ['a.b', {}],
      ['a.b', {}],
    ]);
    expect(reporter.error).not.toHaveBeenCalled();
  });

  // T053
  it('info・warn はパンくずとして送り先の breadcrumb に渡し、error・message は呼ばない', () => {
    logger.info('a.b', { count: 1, raw: SLEEP_OBJECT });
    logger.warn('a.b', { count: 1 });
    expect(reporter.breadcrumb.mock.calls).toEqual([
      ['info', 'a.b', { count: 1, raw: '[omitted]' }],
      ['warn', 'a.b', { count: 1 }],
    ]);
    expect(reporter.error).not.toHaveBeenCalled();
    expect(reporter.message).not.toHaveBeenCalled();
  });

  // T054
  it('送り先が例外を投げても、logger は例外を投げず、console に出す', () => {
    const boom = () => {
      throw new Error('reporter');
    };
    const thrower = { error: jest.fn(boom), message: jest.fn(boom), breadcrumb: jest.fn(boom) };
    setLogReporter(thrower);

    expect(() => logger.error('a.b', { err: new Error('boom') })).not.toThrow();
    expect(lastJson(errorSpy)).toEqual(
      expect.objectContaining({ name: 'a.b', err: expect.objectContaining({ message: 'boom' }) }),
    );
    expect(() => logger.error('a.b', { count: 1 })).not.toThrow();
    expect(lastJson(errorSpy)).toEqual({ name: 'a.b', count: 1 });
    expect(() => logger.info('a.b', { count: 1 })).not.toThrow();
    expect(lastJson(infoSpy)).toEqual({ name: 'a.b', count: 1 });
    expect(() => logger.warn('a.b', { count: 1 })).not.toThrow();
    expect(lastJson(warnSpy)).toEqual({ name: 'a.b', count: 1 });

    expect(thrower.error).toHaveBeenCalledTimes(1);
    expect(thrower.message).toHaveBeenCalledTimes(1);
    expect(thrower.breadcrumb).toHaveBeenCalledTimes(2);
  });

  // T055
  it('送り先を外すと呼ばれず、console の出力は今までと同じ', () => {
    setLogReporter(null);
    logger.error('a.b', { err: new Error('boom') });
    const withErr = lastJson(errorSpy);
    expect(withErr).toEqual(
      expect.objectContaining({
        name: 'a.b',
        err: expect.objectContaining({ type: 'Error', message: 'boom', stack: expect.any(String) }),
      }),
    );
    logger.error('a.b', { count: 1 });
    expect(errorSpy.mock.calls.at(-1)[0]).toBe('{"name":"a.b","count":1}');
    logger.info('a.b', { count: 1 });
    expect(infoSpy.mock.calls.at(-1)[0]).toBe('{"name":"a.b","count":1}');
    logger.warn('a.b', { count: 1 });
    expect(warnSpy.mock.calls.at(-1)[0]).toBe('{"name":"a.b","count":1}');

    expect(reporter.error).not.toHaveBeenCalled();
    expect(reporter.message).not.toHaveBeenCalled();
    expect(reporter.breadcrumb).not.toHaveBeenCalled();
  });

  // T056
  it('要約を作る途中で例外が起きたら、要約を { logFailed: true } にして送る', () => {
    const err = new Error('boom');
    expect(() => logger.error('a.b', throwingFields('bad', { err }))).not.toThrow();
    expect(reporter.error).toHaveBeenCalledWith('a.b', err, { logFailed: true });

    expect(() => logger.error('a.b', throwingFields('bad'))).not.toThrow();
    expect(reporter.message).toHaveBeenCalledWith('a.b', { logFailed: true });

    expect(() => logger.info('a.b', throwingFields('bad'))).not.toThrow();
    expect(() => logger.warn('a.b', throwingFields('bad'))).not.toThrow();
    expect(reporter.breadcrumb.mock.calls).toEqual([
      ['info', 'a.b', { logFailed: true }],
      ['warn', 'a.b', { logFailed: true }],
    ]);
    expect(lastJson(errorSpy)).toEqual({ name: 'a.b', logFailed: true });
  });

  // T057
  it('err を読むと例外を投げるなら、送り先の message に { logFailed: true } を渡す', () => {
    expect(() => logger.error('a.b', throwingFields('err', { count: 1 }))).not.toThrow();
    expect(reporter.message).toHaveBeenCalledWith('a.b', { logFailed: true });
    expect(reporter.error).not.toHaveBeenCalled();
  });
});
