// 設計書 05 のテストリスト（T070〜T077）：環境の判定と、起動・送り先の登録。
// @sentry/react-native は偽物。テストごとに error-report-start・error-report・logger を読み直し、状態を持ち越さない
type Start = typeof import('@/lib/error-report-start');
type Logger = typeof import('@/lib/logger');
type SentryMock = Record<
  'init' | 'captureException' | 'captureMessage' | 'addBreadcrumb',
  jest.Mock
>;

const DSN = 'https://public@o1.ingest.us.sentry.io/1';

function load(): { start: Start; logger: Logger['logger']; sentry: SentryMock } {
  let start!: Start;
  let loggerModule!: Logger;
  let sentry!: SentryMock;
  jest.isolateModules(() => {
    sentry = jest.requireMock('@sentry/react-native');
    loggerModule = jest.requireActual('@/lib/logger');
    start = jest.requireActual('@/lib/error-report-start');
  });
  return { start, logger: loggerModule.logger, sentry };
}

describe('error-report-start', () => {
  let errorSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.spyOn(console, 'info').mockImplementation(() => {});
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  const lastErrorJson = () => JSON.parse(errorSpy.mock.calls.at(-1)[0]);

  // T070
  it('errorReportEnvironmentOf：Expo Go なら expo-go、開発なら development、それ以外は production', () => {
    const { start } = load();
    expect(start.errorReportEnvironmentOf({ isExpoGo: true, isDev: true })).toBe('expo-go');
    expect(start.errorReportEnvironmentOf({ isExpoGo: true, isDev: false })).toBe('expo-go');
    expect(start.errorReportEnvironmentOf({ isExpoGo: false, isDev: true })).toBe('development');
    expect(start.errorReportEnvironmentOf({ isExpoGo: false, isDev: false })).toBe('production');
  });

  // T071
  it('dsn があれば起動し、logger の error・info・warn・err のない error が Sentry へ届く', () => {
    const { start, logger, sentry } = load();
    start.startErrorReport({ dsn: DSN, isExpoGo: false, isDev: true });
    expect(sentry.init).toHaveBeenCalledTimes(1);
    expect(sentry.init.mock.calls[0][0].environment).toBe('development');

    const err = new Error('boom');
    logger.error('a.b', { err });
    expect(sentry.captureException).toHaveBeenCalledTimes(1);
    const [sent, hint] = sentry.captureException.mock.calls[0];
    expect(sent).not.toBe(err);
    expect(sent.message).toBe('boom');
    expect(hint).toEqual({ tags: { 'log.name': 'a.b' }, extra: {} });

    logger.info('a.b', { count: 1 });
    logger.warn('a.b', { count: 2 });
    expect(sentry.addBreadcrumb.mock.calls).toEqual([
      [{ category: 'log', level: 'info', message: 'a.b', data: { count: 1 } }],
      [{ category: 'log', level: 'warning', message: 'a.b', data: { count: 2 } }],
    ]);
    const { beforeBreadcrumb } = sentry.init.mock.calls[0][0];
    for (const [crumb] of sentry.addBreadcrumb.mock.calls) {
      expect(beforeBreadcrumb(crumb, {})).toEqual(crumb);
    }

    logger.error('a.b', { opened: false });
    expect(sentry.captureMessage.mock.calls).toEqual([
      ['a.b', { level: 'error', tags: { 'log.name': 'a.b' }, extra: { opened: false } }],
    ]);
  });

  // T072
  it('dsn が空なら起動せず、logger.error は console にだけ出す', () => {
    const { start, logger, sentry } = load();
    start.startErrorReport({ dsn: '', isExpoGo: false, isDev: true });
    logger.error('a.b', { err: new Error('boom') });
    expect(sentry.init).not.toHaveBeenCalled();
    expect(sentry.captureException).not.toHaveBeenCalled();
    expect(lastErrorJson()).toEqual(
      expect.objectContaining({ name: 'a.b', err: expect.objectContaining({ message: 'boom' }) }),
    );
  });

  // T073
  it('Expo Go なら environment は expo-go', () => {
    const { start, sentry } = load();
    start.startErrorReport({ dsn: DSN, isExpoGo: true, isDev: false });
    expect(sentry.init.mock.calls[0][0].environment).toBe('expo-go');
  });

  // T074
  it('起動できたあと2回目を呼んでも、init は1回だけ', () => {
    const { start, sentry } = load();
    start.startErrorReport({ dsn: DSN, isExpoGo: false, isDev: true });
    start.startErrorReport({ dsn: DSN, isExpoGo: false, isDev: true });
    expect(sentry.init).toHaveBeenCalledTimes(1);
  });

  // T075
  it('1回目が dsn 空で起動しなかったら、2回目に dsn ありで起動する', () => {
    const { start, logger, sentry } = load();
    start.startErrorReport({ dsn: '', isExpoGo: false, isDev: true });
    start.startErrorReport({ dsn: DSN, isExpoGo: false, isDev: true });
    expect(sentry.init).toHaveBeenCalledTimes(1);
    logger.error('a.b', { err: new Error('boom') });
    expect(sentry.captureException).toHaveBeenCalledTimes(1);
  });

  // T076
  it('init が例外を投げたら、例外を投げず送り先も登録しない', () => {
    const { start, logger, sentry } = load();
    sentry.init.mockImplementation(() => {
      throw new Error('init');
    });
    expect(() => start.startErrorReport({ dsn: DSN, isExpoGo: false, isDev: true })).not.toThrow();
    logger.error('a.b', { err: new Error('boom') });
    expect(sentry.captureException).not.toHaveBeenCalled();
    expect(lastErrorJson()).toEqual(
      expect.objectContaining({ name: 'a.b', err: expect.objectContaining({ message: 'boom' }) }),
    );
  });

  // T077
  it('init が1回目だけ例外を投げたら、2回目で起動する', () => {
    const { start, logger, sentry } = load();
    sentry.init.mockImplementationOnce(() => {
      throw new Error('init');
    });
    start.startErrorReport({ dsn: DSN, isExpoGo: false, isDev: true });
    start.startErrorReport({ dsn: DSN, isExpoGo: false, isDev: true });
    expect(sentry.init).toHaveBeenCalledTimes(2);
    logger.error('a.b', { err: new Error('boom') });
    expect(sentry.captureException).toHaveBeenCalledTimes(1);
  });
});
