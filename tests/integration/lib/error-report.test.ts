// 設計書 05 のテストリスト（T080）：本物の SQLite の失敗が、logger.error → 送り先 → Sentry の窓口を通って、
// 元のエラーのほかの値を写さずに送られ、beforeSend を通しても文言の手がかりが残る。
// アプリと同じ同期の .run() では、Drizzle はエラーを DrizzleQueryError で包まず SQLite のエラーをそのまま投げる（設計書 3.2）
// Sentry は tests/setup/error-report-mocks.js の偽物（beforeSend を呼ばないので、init に渡された関数を取り出して通す）
import { sleepSessions } from '@/features/sleep-record/sleep-record.schema';

import { createTestDb, type TestDb } from '../helpers/test-db';

type Start = typeof import('@/lib/error-report-start');
type Logger = typeof import('@/lib/logger');
type SentryMock = Record<'init' | 'captureException', jest.Mock>;
type AnyRecord = Record<string, any>;

const DSN = 'https://public@o1.ingest.us.sentry.io/1';
const SLEEP_AT = 1764107400000;
const CHECK_FAILED = 'CHECK constraint failed: sleep_sessions_end_after_start';

describe('DB の失敗をエラー監視へ送る', () => {
  let testDb: TestDb;
  let logger: Logger['logger'];
  let sentry: SentryMock;

  beforeEach(() => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    testDb = createTestDb();
    let start!: Start;
    jest.isolateModules(() => {
      sentry = jest.requireMock('@sentry/react-native');
      logger = (jest.requireActual('@/lib/logger') as Logger).logger;
      start = jest.requireActual('@/lib/error-report-start');
    });
    start.startErrorReport({ dsn: DSN, isExpoGo: false, isDev: true });
  });

  afterEach(() => {
    testDb.destroy();
    jest.restoreAllMocks();
  });

  /** CHECK（end_at > start_at）にだけ違反する行を書き込み、投げられたエラーを返す */
  function failInsert(): unknown {
    try {
      testDb.db
        .insert(sleepSessions)
        .values({
          id: 's1',
          sourceId: 's1',
          startAt: SLEEP_AT,
          endAt: SLEEP_AT,
          wakeDate: '2026-11-25',
          asleepMinutes: 480,
          hasStages: 0,
        })
        .run();
    } catch (err) {
      return err;
    }
    throw new Error('書き込みが失敗しなかった');
  }

  // T080
  it('送るエラーは元のほかの値を持たず、beforeSend を通しても文言の手がかり（CHECK constraint failed）が残る', () => {
    const err = failInsert() as Error & AnyRecord;
    // 前提の確認：同期の呼び出しでは SQLite のエラーがそのまま届く
    expect(err.code).toBe('SQLITE_CONSTRAINT_CHECK');
    expect(err.message).toContain(CHECK_FAILED);

    logger.error('sleepRecord.sync', { requestId: 'r1', err });

    expect(sentry.captureException).toHaveBeenCalledTimes(1);
    const sent = sentry.captureException.mock.calls[0][0] as Error & AnyRecord;
    expect(sent).toBeInstanceOf(Error);
    expect(sent).not.toBe(err);
    expect(sent.name).toBe('SqliteError');
    expect(sent.message).toBe(err.message);
    expect(Object.hasOwn(sent, 'code')).toBe(false);
    expect(sentry.captureException.mock.calls[0][1]).toEqual({
      tags: { 'log.name': 'sleepRecord.sync' },
      extra: { requestId: 'r1' },
    });

    // 伏せる処理が SQLite のエラーの文言を壊さず、調べる手がかりが残る。
    // 睡眠の時刻が出ないことは、今の文言に値が入らず空振りになるので確かめない（単体の T010・T020・T022・T063）
    const { beforeSend } = sentry.init.mock.calls[0][0];
    const event = beforeSend({ exception: { values: [{ value: sent.message }] } }, {});
    expect(event.exception.values[0].value).toContain(CHECK_FAILED);
  });
});
