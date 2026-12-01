// 設計書 05 のテストリスト（T060〜T069）：Sentry の窓口。
// @sentry/react-native は tests/setup/error-report-mocks.js の偽物。テストごとに読み直し、起動済みの状態を持ち越さない
import { filterBreadcrumb, scrubEvent } from '@/lib/error-report-scrub';

type ErrorReport = typeof import('@/lib/error-report');
type SentryMock = Record<
  | 'init'
  | 'captureException'
  | 'captureMessage'
  | 'addBreadcrumb'
  | 'setUser'
  | 'setTag'
  | 'setExtra'
  | 'breadcrumbsIntegration',
  jest.Mock
>;
type AnyRecord = Record<string, any>;

const DSN = 'https://public@o1.ingest.us.sentry.io/1';
const ISO = '2026-11-25T23:10:00.000Z';
const SLEEP_AT = 1764107400000;
const DRIZZLE_MESSAGE =
  'Failed query: insert into "sleep_sessions" ("id", "start_at", "end_at") values (?, ?, ?)\nparams: s1,1764107400000,1764107400000';

function load(): { report: ErrorReport; sentry: SentryMock } {
  let report!: ErrorReport;
  let sentry!: SentryMock;
  jest.isolateModules(() => {
    sentry = jest.requireMock('@sentry/react-native');
    report = jest.requireActual('@/lib/error-report');
  });
  return { report, sentry };
}

function started() {
  const loaded = load();
  expect(loaded.report.initErrorReport({ dsn: DSN, environment: 'development' })).toBe(true);
  return loaded;
}

/** init に渡された設定 */
const optionsOf = (sentry: SentryMock): AnyRecord => sentry.init.mock.calls[0][0];

/** 呼ぶたびに新しいイベントを返す（テストリスト冒頭の eventWithDates） */
function eventWithDates(): AnyRecord {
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

function logBreadcrumb(): AnyRecord {
  return {
    category: 'log',
    level: 'info',
    timestamp: 1,
    message: 'x 2026-11-25',
    data: { s: '23:10', n: 1, b: false, z: null, o: {} },
  };
}

describe('error-report', () => {
  // T060
  it('dsn が空・未設定なら起動せず、送る関数は何もしない', () => {
    for (const dsn of ['', undefined]) {
      const { report, sentry } = load();
      expect(report.initErrorReport({ dsn, environment: 'development' })).toBe(false);
      report.reportError('a.b', new Error('boom'), {});
      report.reportMessage('a.b', {});
      report.addLogBreadcrumb('info', 'a.b', {});
      expect(sentry.init).not.toHaveBeenCalled();
      expect(sentry.setUser).not.toHaveBeenCalled();
      expect(sentry.captureException).not.toHaveBeenCalled();
      expect(sentry.captureMessage).not.toHaveBeenCalled();
      expect(sentry.addBreadcrumb).not.toHaveBeenCalled();
    }
  });

  // T061
  it('dsn があれば 3.3 の設定で init を1回呼び、真を返す', () => {
    const { sentry } = started();
    expect(sentry.init).toHaveBeenCalledTimes(1);
    const options = optionsOf(sentry);
    expect(options).toEqual(
      expect.objectContaining({
        dsn: DSN,
        environment: 'development',
        sendDefaultPii: false,
        enableAutoSessionTracking: false,
        enableLogs: false,
        attachScreenshot: false,
        attachViewHierarchy: false,
        enableAutoBreadcrumbTracking: false,
        enableNetworkBreadcrumbs: false,
        enableNetworkEventBreadcrumbs: false,
        enableActivityLifecycleBreadcrumbs: false,
        enableAppLifecycleBreadcrumbs: false,
        enableSystemEventBreadcrumbs: false,
        enableAppComponentBreadcrumbs: false,
      }),
    );
    for (const key of [
      'tracesSampleRate',
      'profilesSampleRate',
      'replaysSessionSampleRate',
      'replaysOnErrorSampleRate',
    ]) {
      expect(options).not.toHaveProperty(key);
    }
  });

  // T062
  it('integrations は既定の Breadcrumbs を外し、console などを止めたものを足す', () => {
    const { sentry } = started();
    const integrations = optionsOf(sentry).integrations as (d: AnyRecord[]) => AnyRecord[];
    const result = integrations([{ name: 'Breadcrumbs' }, { name: 'Dedupe' }]);
    expect(sentry.breadcrumbsIntegration).toHaveBeenCalledTimes(1);
    expect(sentry.breadcrumbsIntegration).toHaveBeenCalledWith({
      console: false,
      xhr: false,
      fetch: false,
      sentry: false,
    });
    expect(result).toEqual([
      { name: 'Dedupe' },
      sentry.breadcrumbsIntegration.mock.results[0].value,
    ]);
  });

  // T063
  it('reportError は作り直したエラーを、1回の送信だけのタグと伏せた追加の情報を付けて送る', () => {
    const { report, sentry } = started();
    const err = Object.assign(new Error(DRIZZLE_MESSAGE), {
      name: 'DrizzleQueryError',
      params: [SLEEP_AT],
      query: 'insert ...',
    });
    report.reportError('sleepRecord.sync', err, { requestId: 'r1', note: '2026-11-25' });
    expect(sentry.captureException).toHaveBeenCalledTimes(1);
    const [sent, hint] = sentry.captureException.mock.calls[0];
    expect(sent).toBeInstanceOf(Error);
    expect(sent).not.toBe(err);
    expect(sent.name).toBe('DrizzleQueryError');
    expect(sent.message).toBe(DRIZZLE_MESSAGE);
    expect(Object.hasOwn(sent, 'params')).toBe(false);
    expect(Object.hasOwn(sent, 'query')).toBe(false);
    expect(hint).toEqual({
      tags: { 'log.name': 'sleepRecord.sync' },
      extra: { requestId: 'r1', note: '[date]' },
    });
    expect(sentry.setTag).not.toHaveBeenCalled();
    expect(sentry.setExtra).not.toHaveBeenCalled();
  });

  // T064
  it('init に渡した beforeSend・beforeBreadcrumb は scrubEvent・filterBreadcrumb と同じ結果を返す', () => {
    const { sentry } = started();
    const { beforeSend, beforeBreadcrumb } = optionsOf(sentry);
    const sent = beforeSend(eventWithDates(), {});
    expect(sent.exception.values[0].value).toBe('a [date]');
    expect(sent.message).toBe('boom [date]');
    expect(sent.breadcrumbs).toHaveLength(1);
    expect(sent.breadcrumbs[0].category).toBe('log');
    expect(sent.user).toEqual({ ip_address: '0.0.0.0' });
    expect(sent.contexts.device).not.toHaveProperty('name');
    expect(sent).toEqual({ ...scrubEvent(eventWithDates()), user: { ip_address: '0.0.0.0' } });

    expect(beforeBreadcrumb(logBreadcrumb(), {})).toEqual(filterBreadcrumb(logBreadcrumb()));
    expect(beforeBreadcrumb({ category: 'console', message: 'x' }, {})).toBeNull();
  });

  // T065
  it('init が例外を投げても、例外を投げず偽を返し、以後の送る関数は何もしない', () => {
    const { report, sentry } = load();
    sentry.init.mockImplementation(() => {
      throw new Error('init');
    });
    expect(() => report.initErrorReport({ dsn: DSN, environment: 'development' })).not.toThrow();
    expect(report.initErrorReport({ dsn: DSN, environment: 'development' })).toBe(false);
    report.reportError('a.b', new Error('boom'), {});
    report.reportMessage('a.b', {});
    report.addLogBreadcrumb('info', 'a.b', {});
    expect(sentry.setUser).not.toHaveBeenCalled();
    expect(sentry.captureException).not.toHaveBeenCalled();
    expect(sentry.captureMessage).not.toHaveBeenCalled();
    expect(sentry.addBreadcrumb).not.toHaveBeenCalled();
  });

  // T066
  it('起動後に SDK の送る関数が例外を投げても、送る関数は例外を投げない', () => {
    const { report, sentry } = started();
    for (const fn of [sentry.captureException, sentry.captureMessage, sentry.addBreadcrumb]) {
      fn.mockImplementation(() => {
        throw new Error('sdk');
      });
    }
    expect(() => report.reportError('a.b', new Error('boom'), {})).not.toThrow();
    expect(() => report.reportMessage('a.b', {})).not.toThrow();
    expect(() => report.addLogBreadcrumb('info', 'a.b', {})).not.toThrow();
    expect(sentry.captureException).toHaveBeenCalledTimes(1);
    expect(sentry.captureMessage).toHaveBeenCalledTimes(1);
    expect(sentry.addBreadcrumb).toHaveBeenCalledTimes(1);
  });

  // T067
  it('作り直す途中で例外が起きる値でも例外を投げず、fallbackName の Error を送る', () => {
    const { report, sentry } = started();
    const proxy = new Proxy(
      {},
      {
        get() {
          throw new Error('proxy');
        },
      },
    );
    expect(() => report.reportError('x.y', proxy, {})).not.toThrow();
    const sent = sentry.captureException.mock.calls[0][0];
    expect(sent).toBeInstanceOf(Error);
    expect(sent.message).toBe('x.y');
    expect(sent.stack).toBeUndefined();
    expect(sent.cause).toBeUndefined();
  });

  // T068
  it('reportMessage は error のレベルで、1回の送信だけのタグと伏せた追加の情報を付けて送る', () => {
    const { report, sentry } = started();
    report.reportMessage('smartAlarm.processHandoff', {
      requestId: 'r1',
      opened: false,
      at: '23:10',
    });
    expect(sentry.captureMessage).toHaveBeenCalledWith('smartAlarm.processHandoff', {
      level: 'error',
      tags: { 'log.name': 'smartAlarm.processHandoff' },
      extra: { requestId: 'r1', opened: false, at: '[date]' },
    });
    expect(sentry.setTag).not.toHaveBeenCalled();
    expect(sentry.setExtra).not.toHaveBeenCalled();
  });

  // T069
  it('addLogBreadcrumb は分類 log・Sentry のレベル名・伏せた data で足し、beforeBreadcrumb で残る', () => {
    const { report, sentry } = started();
    report.addLogBreadcrumb('info', 'a.b', { count: 1, s: ISO, startAt: SLEEP_AT });
    report.addLogBreadcrumb('warn', 'a.b', {});
    expect(sentry.addBreadcrumb.mock.calls).toEqual([
      [
        {
          category: 'log',
          level: 'info',
          message: 'a.b',
          data: { count: 1, s: '[date]', startAt: '[number]' },
        },
      ],
      [{ category: 'log', level: 'warning', message: 'a.b', data: {} }],
    ]);
    const { beforeBreadcrumb } = optionsOf(sentry);
    for (const [crumb] of sentry.addBreadcrumb.mock.calls) {
      expect(beforeBreadcrumb(crumb, {})).toEqual(crumb);
    }
  });

  // T060a
  it.each(['  ', '\n'])('dsn が空白だけ（%j）なら起動せず、送る関数は何もしない', (dsn) => {
    const { report, sentry } = load();
    expect(report.initErrorReport({ dsn, environment: 'development' })).toBe(false);
    report.reportError('a.b', new Error('boom'), {});
    report.reportMessage('a.b', {});
    report.addLogBreadcrumb('info', 'a.b', {});
    expect(sentry.init).not.toHaveBeenCalled();
    expect(sentry.setUser).not.toHaveBeenCalled();
    expect(sentry.captureException).not.toHaveBeenCalled();
    expect(sentry.captureMessage).not.toHaveBeenCalled();
    expect(sentry.addBreadcrumb).not.toHaveBeenCalled();
  });

  // T060b
  it('前後に空白のある dsn は、空白を除いて init に渡す', () => {
    const { report, sentry } = load();
    expect(report.initErrorReport({ dsn: '  ' + DSN + '\n', environment: 'development' })).toBe(
      true,
    );
    expect(optionsOf(sentry).dsn).toBe(DSN);
  });

  // T064a
  it('beforeSend・beforeBreadcrumb は、伏せる処理が例外を投げたら null を返す', () => {
    const { sentry } = started();
    const { beforeSend, beforeBreadcrumb } = optionsOf(sentry);
    const unreadableEvent = new Proxy(
      {},
      {
        ownKeys() {
          throw new Error('ownKeys');
        },
      },
    );
    const unreadableCrumb = Object.defineProperty({}, 'category', {
      get() {
        throw new Error('category');
      },
    });
    // 前提：伏せる関数そのものは例外を投げる（null は例外を受け止めた結果）
    expect(() => scrubEvent(unreadableEvent)).toThrow();
    expect(() => filterBreadcrumb(unreadableCrumb)).toThrow();
    expect(beforeSend(unreadableEvent, {})).toBeNull();
    expect(beforeBreadcrumb(unreadableCrumb, {})).toBeNull();
  });

  // T061a
  it('起動できたら、init のあとに setUser({ ip_address: 0.0.0.0 }) を1回呼ぶ', () => {
    const { sentry } = started();
    expect(sentry.setUser.mock.calls).toEqual([[{ ip_address: '0.0.0.0' }]]);
    expect(sentry.setUser.mock.invocationCallOrder[0]).toBeGreaterThan(
      sentry.init.mock.invocationCallOrder[0],
    );
  });

  // T061b
  it('setUser が例外を投げても真を返し、beforeSend が user を 0.0.0.0 にして守る', () => {
    const { report, sentry } = load();
    sentry.setUser.mockImplementation(() => {
      throw new Error('setUser');
    });
    expect(report.initErrorReport({ dsn: DSN, environment: 'development' })).toBe(true);
    expect(sentry.setUser).toHaveBeenCalledTimes(1);
    const { beforeSend } = optionsOf(sentry);
    expect(beforeSend({ user: { ip_address: '1.2.3.4' } }, {}).user).toEqual({
      ip_address: '0.0.0.0',
    });
    expect(beforeSend({}, {}).user).toEqual({ ip_address: '0.0.0.0' });
    report.reportError('a.b', new Error('boom'), {});
    expect(sentry.captureException).toHaveBeenCalledTimes(1);
  });

  // T064b
  it('beforeSend は user がなくても付け、あれば 0.0.0.0 だけに置き換え、渡したものを書き換えない', () => {
    const { sentry } = started();
    const { beforeSend } = optionsOf(sentry);
    const empty: AnyRecord = {};
    const withUser: AnyRecord = { user: { ip_address: '1.2.3.4', id: 'u1' } };
    expect(beforeSend(empty, {}).user).toEqual({ ip_address: '0.0.0.0' });
    expect(beforeSend(withUser, {}).user).toEqual({ ip_address: '0.0.0.0' });
    expect(empty).not.toHaveProperty('user');
    expect(withUser.user).toEqual({ ip_address: '1.2.3.4', id: 'u1' });
  });
});
