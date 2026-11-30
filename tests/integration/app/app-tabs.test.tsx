// タブと移動（設計書 docs/features/04_visual-design.md のテストリスト 手順3・手順3a、I12）。
// 実際の src/app/ を renderRouter で読み込む。タブの移動は router.navigate で行う（ネイティブのタブは Jest で押せないため。3.1）
// RNTL の自動の後片付けを止める（各テストで読み込み直すため、afterEach で cleanup を呼ぶ）
process.env.RNTL_SKIP_AUTO_CLEANUP = 'true';

/* eslint-disable import/first */
import { cleanupApp, loadApp, warmUpApp, type LoadedApp } from '../helpers/load-app';
import { flushPromises } from '../helpers/deferred';
import { cIosSamples, seedC, seedE, seedS, sIosSamples } from '../helpers/seed-s';
import { createTestDb, type TestDb } from '../helpers/test-db';
import { pickTime } from '../helpers/time-picker';
/* eslint-enable import/first */

// 外部I/Oの境界だけを差し替える：ヘルスケアのネイティブライブラリ、`@/lib/db`（テスト用DB）。
// アラームのライブラリ・時刻ピッカーは tests/setup/native-alarm-mocks.js が差し替える
jest.mock('@kingstinct/react-native-healthkit', () =>
  jest.requireActual('../helpers/health-mocks').createHealthKitMock(),
);
jest.mock('react-native-health-connect', () =>
  jest.requireActual('../helpers/health-mocks').createHealthConnectMock(),
);
let mockTestDb: TestDb;
jest.mock('@/lib/db', () => ({ getDb: () => mockTestDb.db }));

jest.setTimeout(15000);
beforeAll(() => warmUpApp(), 120000);

/** JST の日時（`2026-11-29T05:48` の形）を UNIX ミリ秒にする */
const jst = (local: string) => new Date(`${local}:00+09:00`).getTime();

beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  jest.setSystemTime(jst('2026-11-25T12:00'));
  mockTestDb = createTestDb();
  // 共通ログの出力は黙らせる
  for (const level of ['info', 'warn', 'error'] as const) {
    jest.spyOn(console, level).mockImplementation(() => {});
  }
});

afterEach(async () => {
  await cleanupApp();
  jest.useRealTimers();
  jest.restoreAllMocks();
  mockTestDb.destroy();
});

/** expo-router の router（loadApp で読み込み直したもの） */
const router = () => (require('expo-router') as typeof import('expo-router')).router;

/** タブ・画面を移る（act の中で） */
async function go(app: LoadedApp, path: '/' | '/chart' | '/alarm') {
  await app.rntl.act(async () => router().navigate(path));
}

/** 戻る（act の中で） */
async function back(app: LoadedApp) {
  await app.rntl.act(async () => router().back());
}

/** シード S を DB に入れ、ネイティブの読み取りも同じ睡眠を返すようにする（起動時の同期で DB の行が消えない） */
function withSeedS(app: LoadedApp) {
  seedS(mockTestDb.sqlite);
  app.hk.queryCategorySamples.mockResolvedValue(sIosSamples() as never);
}

/** シード C を DB に入れ、ネイティブの読み取りも同じ睡眠を返すようにする */
function withSeedC(app: LoadedApp) {
  seedC(mockTestDb.sqlite);
  app.hk.queryCategorySamples.mockResolvedValue(cIosSamples() as never);
}

describe('手順3 ルートの置き場所とタブ', () => {
  // T020（今の Stack でも通る。ルートを移したあとも URL と画面が変わらないことを守るテスト）
  it('/ で一覧、/chart でグラフ、/alarm でアラームの画面、/ に戻ると一覧', async () => {
    const app = loadApp();
    withSeedS(app);
    await app.open('/');
    expect(await app.screen.findByText('11月25日（水）')).toBeOnTheScreen();
    expect(app.screen).toHavePathname('/');

    await go(app, '/chart');
    expect(app.screen).toHavePathname('/chart');
    expect(await app.screen.findByText('11月23日（月）〜11月29日（日）')).toBeOnTheScreen();

    await go(app, '/alarm');
    expect(app.screen).toHavePathname('/alarm');
    expect(await app.screen.findByText('アラームは設定されていません')).toBeOnTheScreen();

    await go(app, '/');
    expect(app.screen).toHavePathname('/');
    expect(await app.screen.findByText('11月25日（水）')).toBeOnTheScreen();
  });

  // T021
  it('グラフの日を押すと詳細が開き、戻ると一覧に戻る（グラフには戻らない）', async () => {
    const app = loadApp();
    withSeedS(app);
    await app.open('/chart');
    const days = await app.screen.findAllByTestId('sleep-record-chart-day');
    // 11/23（月）〜11/29（日）の週の3つ目が 11/25
    await app.rntl.fireEvent.press(days[2]);
    expect(app.screen).toHavePathname('/sleep/2026-11-25');
    expect(await app.screen.findByText('23:14〜6:46')).toBeOnTheScreen();

    await back(app);
    expect(app.screen).toHavePathname('/');
    expect(await app.screen.findByText('11月25日（水）')).toBeOnTheScreen();
  });

  // T022
  it('詳細の URL から開いて戻ると一覧が出る', async () => {
    const app = loadApp();
    withSeedS(app);
    await app.open('/sleep/2026-11-25');
    expect(await app.screen.findByText('23:14〜6:46')).toBeOnTheScreen();

    await back(app);
    expect(app.screen).toHavePathname('/');
    expect(await app.screen.findByText('11月25日（水）')).toBeOnTheScreen();
  });

  // T023（今の Stack でも通る。回帰を守るテスト）
  it('入口を押して戻るのを2回くり返しても、戻る先は一覧だけ', async () => {
    const app = loadApp();
    withSeedS(app);
    await app.open('/');
    for (let i = 0; i < 2; i += 1) {
      await app.rntl.fireEvent.press(
        await app.screen.findByRole('button', { name: 'アラーム 未設定' }),
      );
      expect(app.screen).toHavePathname('/alarm');
      await back(app);
      expect(app.screen).toHavePathname('/');
    }
    expect(router().canGoBack()).toBe(false);
  });

  // T028（今の Stack でも通る。回帰を守るテスト）
  it('/alarm へ戻らずに2回続けて移っても、1回戻れば一覧', async () => {
    const app = loadApp();
    withSeedS(app);
    await app.open('/');
    await app.screen.findByText('11月25日（水）');
    await go(app, '/alarm');
    await go(app, '/alarm');
    expect(app.screen).toHavePathname('/alarm');

    await back(app);
    expect(app.screen).toHavePathname('/');
  });

  // T024
  it('グラフで選んだ月は、タブを行き来しても残る', async () => {
    const app = loadApp();
    withSeedC(app);
    await app.open('/chart');
    await app.rntl.fireEvent.press(await app.screen.findByRole('button', { name: '月' }));
    await app.rntl.fireEvent.press(app.screen.getByRole('button', { name: '前の月' }));
    expect(await app.screen.findByText('2026年10月')).toBeOnTheScreen();

    await go(app, '/');
    await go(app, '/chart');
    expect(await app.screen.findByText('2026年10月')).toBeOnTheScreen();
    expect(app.screen.getByRole('button', { name: '月' })).toBeSelected();
  });

  // T025
  it('アラームの画面で選んだ就寝予定・起きたい時刻は、タブを行き来しても残る', async () => {
    jest.setSystemTime(jst('2026-11-28T23:34'));
    const app = loadApp();
    await app.open('/alarm');
    await app.screen.findByText('アラームは設定されていません');
    await pickTime(app, '就寝予定', 'smart-alarm-bedtime-input', '23:50');
    await pickTime(app, '起きたい時刻', 'smart-alarm-wake-input', '6:30');

    await go(app, '/');
    await go(app, '/alarm');
    expect(await app.screen.findByRole('button', { name: '就寝予定 23:50' })).toBeOnTheScreen();
    expect(app.screen.getByRole('button', { name: '起きたい時刻 6:30' })).toBeOnTheScreen();
  });
});

// ---- 手順3a タブに戻ったとき（I12-6〜I12-14）----
/** 標準値の使う値の文字（03 のテストリストのとおり） */
const STANDARD_PARAMS =
  '入眠 14分（標準値。あと 14日分の記録で切り替わります）・1サイクル 90分（標準値。あと 14日分の記録で切り替わります）';
/** シード E の使う値の文字 */
const SEED_E_PARAMS =
  '入眠 8分（あなたの記録）・1サイクル 90分（標準値。あと 1日分の記録で切り替わります）';

/** 時計を進める */
const setNow = (local: string) => jest.setSystemTime(jst(local));

/** ボタン（読み上げの名前で探す） */
const button = (app: LoadedApp, name: string) => app.screen.queryByRole('button', { name });

/** 設定中のアラームの読み取り（アラームのライブラリの偽物）の呼ばれた回数 */
const occurrenceReads = (app: LoadedApp) =>
  app.alarm.alarmMock().getAlarmOccurrencesAsync.mock.calls.length;

describe('手順3a タブに戻ったとき', () => {
  beforeEach(() => setNow('2026-11-28T23:34'));

  // T031
  it('起動してから時計を進め、初めてアラームのタブへ移ると、移ったときの今から候補を出す', async () => {
    const app = loadApp();
    await app.open('/');
    await app.screen.findByRole('button', { name: 'アラーム 未設定' });
    setNow('2026-11-29T00:04');

    await go(app, '/alarm');

    expect(
      await app.screen.findByRole('button', { name: '6:18 4サイクル（6時間14分後）' }),
    ).toBeOnTheScreen();
    expect(button(app, '7:48 5サイクル（7時間44分後）')).toBeOnTheScreen();
    expect(button(app, '9:18 6サイクル（9時間14分後）')).toBeOnTheScreen();
    expect(button(app, '就寝予定 0:04')).toBeOnTheScreen();
    expect(button(app, '5:48 4サイクル（6時間14分後）')).toBeNull();
  });

  // T032
  it('起動したあとに DB に入った睡眠を、初めてアラームのタブへ移ったときに読む', async () => {
    const app = loadApp();
    await app.open('/');
    expect(await app.screen.findByText(/^睡眠データがありません。/)).toBeOnTheScreen();
    seedE(mockTestDb.sqlite);

    await go(app, '/alarm');

    expect(await app.screen.findByText(SEED_E_PARAMS)).toBeOnTheScreen();
  });

  // T033
  it('設定中のアラームは、起動時は入口だけが読み、初めてアラームのタブへ移ったときに1回だけ読む', async () => {
    const app = loadApp();
    await app.open('/');
    await app.screen.findByRole('button', { name: 'アラーム 未設定' });
    await app.rntl.act(flushPromises);
    expect(occurrenceReads(app)).toBe(1);

    await go(app, '/alarm');
    expect(await app.screen.findByText('アラームは設定されていません')).toBeOnTheScreen();
    await app.rntl.act(flushPromises);
    expect(occurrenceReads(app)).toBe(2);
  });

  // T042
  it('使う値は、最初に開いたときも、戻ったときも、1回分だけ読む', async () => {
    const prepare = jest.spyOn(mockTestDb.sqlite, 'prepare');
    const sessionQueries = () =>
      prepare.mock.calls.filter(([sql]) => String(sql).includes('sleep_sessions')).length;
    const app = loadApp();
    await app.open('/');
    expect(await app.screen.findByText(/^睡眠データがありません。/)).toBeOnTheScreen();
    await go(app, '/chart');
    expect(await app.screen.findByText('11月23日（月）〜11月29日（日）')).toBeOnTheScreen();
    await app.rntl.act(flushPromises);

    const a0 = sessionQueries();
    await go(app, '/alarm');
    await app.rntl.waitFor(() => expect(sessionQueries()).toBeGreaterThan(a0));
    await app.rntl.act(flushPromises);
    const a1 = sessionQueries();
    await go(app, '/chart');
    await app.rntl.act(flushPromises);
    const a2 = sessionQueries();
    await go(app, '/alarm');
    await app.rntl.waitFor(() => expect(sessionQueries()).toBeGreaterThan(a2));
    await app.rntl.act(flushPromises);
    const a3 = sessionQueries();

    expect(a1 - a0).toBeGreaterThanOrEqual(1);
    expect(a3 - a2).toBe(a1 - a0);
    expect(a2 - a1).toBe(0);
  });

  // T034
  it('アラームのタブを離れて時計を進め、戻ると、新しい今から候補を出す', async () => {
    const app = loadApp();
    await app.open('/alarm');
    expect(
      await app.screen.findByRole('button', { name: '5:48 4サイクル（6時間14分後）' }),
    ).toBeOnTheScreen();
    await go(app, '/');
    setNow('2026-11-29T00:04');

    await go(app, '/alarm');

    expect(
      await app.screen.findByRole('button', { name: '6:18 4サイクル（6時間14分後）' }),
    ).toBeOnTheScreen();
    expect(button(app, '7:48 5サイクル（7時間44分後）')).toBeOnTheScreen();
    expect(button(app, '9:18 6サイクル（9時間14分後）')).toBeOnTheScreen();
    expect(button(app, '就寝予定 0:04')).toBeOnTheScreen();
    expect(button(app, '4:48 3サイクル（4時間44分）')).toBeOnTheScreen();
    expect(button(app, '6:18 4サイクル（6時間14分）')).toBeOnTheScreen();
    expect(button(app, '7:00 希望の時刻（6時間56分）')).toBeOnTheScreen();
    expect(button(app, '5:48 4サイクル（6時間14分後）')).toBeNull();
  });

  // T035
  it('アラームのタブを離れている間に設定中のアラームが変わると、戻ったときに新しい時刻を出す', async () => {
    const app = loadApp();
    await app.open('/alarm');
    expect(await app.screen.findByText('アラームは設定されていません')).toBeOnTheScreen();
    await go(app, '/chart');
    app.alarm.seedAlarm('A', jst('2026-11-29T06:48'));

    await go(app, '/alarm');

    expect(await app.screen.findByLabelText('次のアラーム 11月29日（日） 6:48')).toBeOnTheScreen();
  });

  // T036
  it('アラームのタブに戻ったときの読み直しが失敗すると、失敗の表示を出し、前の時刻を出さない', async () => {
    const app = loadApp();
    app.alarm.seedAlarm('A', jst('2026-11-29T06:48'));
    await app.open('/alarm');
    expect(await app.screen.findByLabelText('次のアラーム 11月29日（日） 6:48')).toBeOnTheScreen();
    await go(app, '/chart');
    app.alarm.alarmMock().getAlarmOccurrencesAsync.mockRejectedValue(new Error('失敗'));

    await go(app, '/alarm');

    expect(await app.screen.findByText('アラームの状態を読み込めませんでした')).toBeOnTheScreen();
    expect(button(app, '再試行')).toBeOnTheScreen();
    expect(app.screen.queryByLabelText('次のアラーム 11月29日（日） 6:48')).toBeNull();
  });

  // T043
  it('記録タブに戻ったとき、一覧の入口が設定中のアラームを読み直す', async () => {
    const app = loadApp();
    await app.open('/');
    expect(await app.screen.findByRole('button', { name: 'アラーム 未設定' })).toBeOnTheScreen();
    await go(app, '/chart');
    app.alarm.seedAlarm('A', jst('2026-11-29T06:48'));

    await go(app, '/');

    expect(
      await app.screen.findByRole('button', { name: 'アラーム 11月29日（日） 6:48' }),
    ).toBeOnTheScreen();
  });

  // T044
  it('記録タブに戻ったときの入口の読み直しが失敗すると、入口は「アラーム」だけになる', async () => {
    const app = loadApp();
    app.alarm.seedAlarm('A', jst('2026-11-29T06:48'));
    await app.open('/');
    expect(
      await app.screen.findByRole('button', { name: 'アラーム 11月29日（日） 6:48' }),
    ).toBeOnTheScreen();
    await go(app, '/chart');
    app.alarm.alarmMock().getAlarmOccurrencesAsync.mockRejectedValue(new Error('失敗'));

    await go(app, '/');

    expect(await app.screen.findByRole('button', { name: 'アラーム' })).toBeOnTheScreen();
    expect(button(app, 'アラーム 11月29日（日） 6:48')).toBeNull();
  });

  // T037
  it('選んだ就寝予定を過ぎてから戻ると、就寝予定が今に戻る', async () => {
    const app = loadApp();
    await app.open('/alarm');
    await app.screen.findByText('アラームは設定されていません');
    await pickTime(app, '就寝予定', 'smart-alarm-bedtime-input', '23:50');
    await go(app, '/chart');
    setNow('2026-11-29T00:10');

    await go(app, '/alarm');

    expect(await app.screen.findByRole('button', { name: '就寝予定 0:10' })).toBeOnTheScreen();
    expect(button(app, '4:54 3サイクル（4時間44分）')).toBeOnTheScreen();
    expect(button(app, '6:24 4サイクル（6時間14分）')).toBeOnTheScreen();
    expect(button(app, '7:00 希望の時刻（6時間50分）')).toBeOnTheScreen();
  });

  // T045
  it('選んだ就寝予定より前に戻ると、就寝予定は残り、今から寝るの候補だけ新しくなる', async () => {
    const app = loadApp();
    await app.open('/alarm');
    await app.screen.findByText('アラームは設定されていません');
    await pickTime(app, '就寝予定', 'smart-alarm-bedtime-input', '23:50');
    await go(app, '/chart');
    setNow('2026-11-28T23:45');

    await go(app, '/alarm');

    expect(await app.screen.findByRole('button', { name: '就寝予定 23:50' })).toBeOnTheScreen();
    expect(button(app, '5:59 4サイクル（6時間14分後）')).toBeOnTheScreen();
    expect(button(app, '7:29 5サイクル（7時間44分後）')).toBeOnTheScreen();
    expect(button(app, '8:59 6サイクル（9時間14分後）')).toBeOnTheScreen();
  });

  // T038
  it('アラームのタブに戻ったときの使う値の読み直しが失敗すると、標準値に切り替わる', async () => {
    seedE(mockTestDb.sqlite);
    const app = loadApp();
    await app.open('/alarm');
    expect(await app.screen.findByText(SEED_E_PARAMS)).toBeOnTheScreen();
    await go(app, '/chart');
    mockTestDb.close();

    await go(app, '/alarm');

    expect(await app.screen.findByText(STANDARD_PARAMS)).toBeOnTheScreen();
    expect(
      app.screen.getByText('睡眠の記録を読み込めなかったため、標準値を使っています'),
    ).toBeOnTheScreen();
    expect(app.screen.queryByText(SEED_E_PARAMS)).toBeNull();
    expect(button(app, '5:48 4サイクル（6時間14分後）')).toBeOnTheScreen();
    mockTestDb.reopen();
  });

  // T047
  it('アラームのタブに戻ったとき、使う値を読み直した結果を出す', async () => {
    const app = loadApp();
    await app.open('/alarm');
    expect(await app.screen.findByText(STANDARD_PARAMS)).toBeOnTheScreen();
    await go(app, '/chart');
    seedE(mockTestDb.sqlite);

    await go(app, '/alarm');

    expect(await app.screen.findByText(SEED_E_PARAMS)).toBeOnTheScreen();
    expect(button(app, '5:42 4サイクル（6時間8分後）')).toBeOnTheScreen();
    expect(button(app, '7:12 5サイクル（7時間38分後）')).toBeOnTheScreen();
    expect(button(app, '8:42 6サイクル（9時間8分後）')).toBeOnTheScreen();
  });
});

describe('手順3a 記録・推移のタブに戻ったとき', () => {
  // T039
  it('グラフのタブを離れている間に日付が変わると、戻ったときに新しい今日で描き直す', async () => {
    setNow('2026-11-29T12:00');
    const app = loadApp();
    withSeedC(app);
    // 帰属日 11/30 の睡眠（就寝 11/29 23:00〜6:00、浅い 420分）を足す。DB にも、ネイティブの読み取りにも入れる（同期で消えない）
    mockTestDb.sqlite
      .prepare(
        'INSERT INTO sleep_sessions (id, source_id, start_at, end_at, wake_date, asleep_minutes, has_stages) VALUES (?, ?, ?, ?, ?, ?, 1)',
      )
      .run(
        'main-1130',
        'com.soxai',
        jst('2026-11-29T23:00'),
        jst('2026-11-30T06:00'),
        '2026-11-30',
        420,
      );
    mockTestDb.sqlite
      .prepare('INSERT INTO sleep_stages (session_id, stage, start_at, end_at) VALUES (?, ?, ?, ?)')
      .run('main-1130', 'light', jst('2026-11-29T23:00'), jst('2026-11-30T06:00'));
    app.hk.queryCategorySamples.mockResolvedValue([
      ...cIosSamples(),
      {
        uuid: 'main-1130-0',
        value: 3, // 浅い
        startDate: new Date(jst('2026-11-29T23:00')),
        endDate: new Date(jst('2026-11-30T06:00')),
        sourceRevision: { source: { name: 'SOXAI', bundleIdentifier: 'com.soxai' } },
      },
    ] as never);
    await app.open('/chart');
    expect(await app.screen.findByText('11月23日（月）〜11月29日（日）')).toBeOnTheScreen();
    expect(button(app, '次の週')).toBeDisabled();
    await go(app, '/');
    setNow('2026-11-30T09:00');

    await go(app, '/chart');

    expect(await app.screen.findByText('11月23日（月）〜11月29日（日）')).toBeOnTheScreen();
    await app.rntl.waitFor(() => expect(button(app, '次の週')).toBeEnabled());
    await app.rntl.fireEvent.press(button(app, '次の週')!);
    expect(await app.screen.findByText('11月30日（月）〜12月6日（日）')).toBeOnTheScreen();
    const days = app.screen.getAllByTestId('sleep-record-chart-day');
    expect(days[0]).toBeEnabled();
    // 12/1〜12/6 は睡眠がないので描き直さなくても押せない（補助の確かめ）
    for (const day of days.slice(1)) expect(day).toBeDisabled();
  });

  // T040
  it('一覧を開いて年をまたぎ、記録タブに戻ると、行の日付が年付きになる', async () => {
    setNow('2026-12-31T12:00');
    const app = loadApp();
    withSeedS(app);
    await app.open('/');
    expect(await app.screen.findByText('11月25日（水）')).toBeOnTheScreen();
    await go(app, '/chart');
    setNow('2027-01-01T09:00');

    await go(app, '/');

    expect(await app.screen.findByText('2026年11月25日（水）')).toBeOnTheScreen();
  });

  // T041
  it('詳細の URL から開いて日付が変わってから戻ると、一覧はその時の今日で書く', async () => {
    setNow('2026-12-31T12:00');
    const app = loadApp();
    withSeedS(app);
    await app.open('/sleep/2026-11-25');
    expect(await app.screen.findByText('23:14〜6:46')).toBeOnTheScreen();
    setNow('2027-01-01T09:00');

    await back(app);

    expect(app.screen).toHavePathname('/');
    expect(await app.screen.findByText('2026年11月25日（水）')).toBeOnTheScreen();
  });
});
