// RNTL の自動の後片付けを止める（各テストで読み込み直すため、afterEach で cleanup を呼ぶ）
process.env.RNTL_SKIP_AUTO_CLEANUP = 'true';

/* eslint-disable import/first */
import { deferred, flushPromises } from '../../helpers/deferred';
import { sAndroidPage, seedS, sIosSamples } from '../../helpers/seed-s';
import { captureLogs } from '../../helpers/capture-logs';
import { cleanupApp, loadApp, warmUpApp, type LoadedApp } from '../../helpers/load-app';
import { createTestDb, type TestDb } from '../../helpers/test-db';
/* eslint-enable import/first */

// 外部I/Oの境界だけを差し替える：ヘルスケアのネイティブライブラリ、`@/lib/db`（テスト用DB）、`Platform.OS`・`AppState`
jest.mock('@kingstinct/react-native-healthkit', () =>
  jest.requireActual('../../helpers/health-mocks').createHealthKitMock(),
);
jest.mock('react-native-health-connect', () =>
  jest.requireActual('../../helpers/health-mocks').createHealthConnectMock(),
);
let mockTestDb: TestDb;
jest.mock('@/lib/db', () => ({ getDb: () => mockTestDb.db }));
// T149 だけ、適用できない壊れた SQL のマイグレーションに差し替える（DB への入力データ。ほかのテストでは本物）
let mockMigrations: unknown;
jest.mock('@/drizzle/migrations', () => ({
  __esModule: true,
  get default() {
    return mockMigrations;
  },
}));

// 各テストで expo-router ごと読み込み直すため、1件にかかる時間の上限を既定（5秒）より上げる
jest.setTimeout(15000);

// 変換のキャッシュが空でも最初のテストが時間切れにならないよう、先に一度読み込む（変換の時間はテストの持ち時間に入れない）
beforeAll(() => warmUpApp(), 120000);

const load = loadApp;

/** 「S の一覧」が行の順も含めて出ていることを確かめる */
async function expectSList(app: LoadedApp) {
  const { rntl } = app;
  const rows = await app.screen.findAllByTestId('sleep-record-row');
  expect(rows).toHaveLength(2);
  const first = rntl.within(rows[0]);
  for (const text of ['11月25日（水）', '7時間42分', '23:14〜6:46', '昼寝 1件']) {
    expect(first.getByText(text)).toBeOnTheScreen();
  }
  const second = rntl.within(rows[1]);
  for (const text of ['11月24日（火）', '7時間0分', '23:00〜6:00']) {
    expect(second.getByText(text)).toBeOnTheScreen();
  }
  expect(second.queryByText(/昼寝/)).toBeNull();
}

const realMigrations = jest.requireActual('@/drizzle/migrations').default as {
  journal: { entries: { when: number }[] };
};

/**
 * 詳細 `/sleep/2026-11-25` に移り、「S の詳細」が出ていることを確かめる
 * （一覧はスタックの後ろに残り「23:14〜6:46」も出ているため、詳細だけに出る文字で見る）
 */
async function expectSDetailOpened(app: LoadedApp) {
  expect(await app.screen.findByText('7時間12分')).toBeOnTheScreen();
  expect(app.screen.getByText('13:00〜13:30')).toBeOnTheScreen();
  expect(app.screen).toHavePathname('/sleep/2026-11-25');
}

beforeEach(() => {
  mockMigrations = realMigrations;
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  jest.setSystemTime(new Date('2026-11-25T12:00:00+09:00'));
  mockTestDb = createTestDb();
  // 共通ログの出力は、見るテストだけで受け取る（ほかは出力先の console だけ黙らせる）
  for (const level of ['info', 'warn', 'error'] as const) {
    jest.spyOn(console, level).mockImplementation(() => {});
  }
});

afterEach(async () => {
  await cleanupApp();
  jest.restoreAllMocks();
  jest.useRealTimers();
  mockTestDb.destroy();
});

// T147
it('ready で DB にシード S があれば、S の一覧が新しい日から順に出る', async () => {
  const app = load();
  seedS(mockTestDb.sqlite);
  app.hk.queryCategorySamples.mockResolvedValue(sIosSamples() as never);

  await app.open();

  await expectSList(app);
});

// T148
it('1行目をタップすると、詳細の URL が /sleep/2026-11-25 になり S の詳細が出る', async () => {
  const app = load();
  seedS(mockTestDb.sqlite);
  app.hk.queryCategorySamples.mockResolvedValue(sIosSamples() as never);
  await app.open();
  await expectSList(app);

  await app.rntl.fireEvent.press(app.screen.getAllByTestId('sleep-record-row')[0]);

  await expectSDetailOpened(app);
});

// T149
it('マイグレーションが失敗したら失敗の表示が出て、連携状態の取得も読み取りも始まらない', async () => {
  const app = load();
  const lastWhen = Math.max(...realMigrations.journal.entries.map((e) => e.when));
  mockMigrations = {
    journal: { entries: [{ idx: 0, when: lastWhen + 1, tag: '0001_broken', breakpoints: true }] },
    migrations: { m0000: 'CREATE TABL broken (a);' },
  };

  await app.open();

  expect(await app.screen.findByText('データベースの準備に失敗しました')).toBeOnTheScreen();
  expect(app.hk.isHealthDataAvailable).not.toHaveBeenCalled();
  expect(app.hk.getRequestStatusForAuthorization).not.toHaveBeenCalled();
  expect(app.hk.queryCategorySamples).not.toHaveBeenCalled();
});

// T150
it('iOS の notRequested で「ヘルスケアと連携する」を押すと、許可を求めて同期し、S の一覧が出る', async () => {
  const app = load('ios');
  app.hk.getRequestStatusForAuthorization.mockResolvedValueOnce(1 as never); // shouldRequest
  app.hk.queryCategorySamples.mockResolvedValue(sIosSamples() as never);
  await app.open();

  await app.rntl.fireEvent.press(await app.screen.findByText('ヘルスケアと連携する'));

  await expectSList(app);
  expect(app.hk.requestAuthorization).toHaveBeenCalledTimes(1);
});

// T150
it('Android の notGranted で「ヘルスコネクトと連携する」を押すと、許可を求めて同期し、S の一覧が出る', async () => {
  const app = load('android');
  app.hc.getGrantedPermissions.mockResolvedValueOnce([]);
  app.hc.readRecords.mockResolvedValue(sAndroidPage() as never);
  await app.open();

  await app.rntl.fireEvent.press(await app.screen.findByText('ヘルスコネクトと連携する'));

  await expectSList(app);
  expect(app.hc.requestPermission).toHaveBeenCalledTimes(1);
});

// T151（02 の T043・03 の T092 で直した）
it.each([
  ['ios', 'unavailable', ['この端末ではヘルスケア連携を使えません'], []],
  ['android', 'unavailable', ['この端末ではヘルスケア連携を使えません'], []],
  ['android', 'updateRequired', ['ヘルスコネクトを更新してください'], []],
  [
    'android',
    'notGranted',
    ['許可しなかった場合は、ヘルスコネクトの設定から許可してください'],
    ['ヘルスコネクトと連携する', '設定を開く'],
  ],
] as const)(
  '%s の %s では、3.1 の表どおりの案内文とボタンが出る',
  async (os, status, texts, buttons) => {
    const app = load(os);
    if (os === 'ios') app.hk.isHealthDataAvailable.mockReturnValue(false);
    else if (status === 'unavailable') app.hc.getSdkStatus.mockResolvedValue(1);
    else if (status === 'updateRequired') app.hc.getSdkStatus.mockResolvedValue(2);
    else app.hc.getGrantedPermissions.mockResolvedValue([]);

    await app.open();

    for (const text of texts) expect(await app.screen.findByText(text)).toBeOnTheScreen();
    // 03 で足したアラームの入口（予約なしの既定では「アラーム 未設定」）も出る（03 の T092）。
    // 02 で足した「週・月の推移」ボタンは 04 で消した（下のタブで開く。04 の T026）
    const alarmEntry = await app.screen.findByRole('button', { name: 'アラーム 未設定' });
    // ボタンは表のものだけ（数と名前が一致）。アラームの入口は数えない
    const guideButtons = app.screen.queryAllByRole('button').filter((b) => b !== alarmEntry);
    expect(guideButtons).toHaveLength(buttons.length);
    for (const name of buttons) expect(app.screen.getByRole('button', { name })).toBeOnTheScreen();
    expect(app.screen.queryByText(/睡眠データがありません/)).toBeNull();
  },
);

// T152
it('Android で要求のあとも notGranted なら、案内はそのままで読み取らない', async () => {
  const app = load('android');
  app.hc.getGrantedPermissions.mockResolvedValue([]);
  await app.open();

  await app.rntl.fireEvent.press(await app.screen.findByText('ヘルスコネクトと連携する'));
  await app.rntl.waitFor(() => expect(app.hc.getGrantedPermissions).toHaveBeenCalledTimes(2));

  expect(
    app.screen.getByText('許可しなかった場合は、ヘルスコネクトの設定から許可してください'),
  ).toBeOnTheScreen();
  expect(app.hc.readRecords).not.toHaveBeenCalled();
});

// T153
it('Android の notGranted で「設定を開く」を押すと、ヘルスコネクトの設定を1回開く', async () => {
  const app = load('android');
  app.hc.getGrantedPermissions.mockResolvedValue([]);
  await app.open();

  await app.rntl.fireEvent.press(await app.screen.findByText('設定を開く'));

  await app.rntl.waitFor(() => expect(app.hc.openHealthConnectSettings).toHaveBeenCalledTimes(1));
});

const OPEN_SETTINGS_FAILED =
  'ヘルスコネクトの設定を開けませんでした。設定アプリからヘルスコネクトを開いてください';

// T154
it('設定を開くのが失敗したら失敗の表示が出て、もう一度押すと（保留中のうちに）消える', async () => {
  const app = load('android');
  app.hc.getGrantedPermissions.mockResolvedValue([]);
  const second = deferred<void>();
  app.hc.openHealthConnectSettings
    .mockImplementationOnce(() => {
      throw new Error('open failed');
    })
    .mockImplementationOnce(() => second.promise as never);
  await app.open();

  await app.rntl.fireEvent.press(await app.screen.findByText('設定を開く'));
  expect(await app.screen.findByText(OPEN_SETTINGS_FAILED)).toBeOnTheScreen();

  await app.rntl.fireEvent.press(app.screen.getByText('設定を開く'));
  await app.rntl.waitFor(() => expect(app.screen.queryByText(OPEN_SETTINGS_FAILED)).toBeNull());
  expect(app.hc.openHealthConnectSettings).toHaveBeenCalledTimes(2);
  second.resolve();
});

// T155
it('iOS で許可の要求が失敗したら「連携の要求に失敗しました」が出て、ボタンは押せ、連携状態は取り直さない', async () => {
  const app = load('ios');
  app.hk.getRequestStatusForAuthorization.mockResolvedValue(1 as never); // shouldRequest
  app.hk.requestAuthorization.mockRejectedValueOnce(new Error('request failed'));
  await app.open();
  const button = await app.screen.findByRole('button', { name: 'ヘルスケアと連携する' });
  const statusCalls = app.hk.getRequestStatusForAuthorization.mock.calls.length;

  await app.rntl.fireEvent.press(button);

  expect(await app.screen.findByText('連携の要求に失敗しました')).toBeOnTheScreen();
  expect(app.screen.getByRole('button', { name: 'ヘルスケアと連携する' })).toBeEnabled();
  expect(app.hk.getRequestStatusForAuthorization).toHaveBeenCalledTimes(statusCalls);
});

// T156
it('許可の要求が失敗したあともう一度押すと、要求し直し、保留中のうちに失敗の表示が消える', async () => {
  const app = load('ios');
  app.hk.getRequestStatusForAuthorization.mockResolvedValue(1 as never); // shouldRequest
  const second = deferred<boolean>();
  app.hk.requestAuthorization
    .mockRejectedValueOnce(new Error('request failed'))
    .mockReturnValueOnce(second.promise);
  await app.open();

  await app.rntl.fireEvent.press(await app.screen.findByText('ヘルスケアと連携する'));
  expect(await app.screen.findByText('連携の要求に失敗しました')).toBeOnTheScreen();

  await app.rntl.fireEvent.press(app.screen.getByText('ヘルスケアと連携する'));
  await app.rntl.waitFor(() =>
    expect(app.screen.queryByText('連携の要求に失敗しました')).toBeNull(),
  );
  expect(app.hk.requestAuthorization).toHaveBeenCalledTimes(2);
  second.resolve(true);
});

// T157
it('許可の要求中はボタンを押せず、もう一度押しても要求は1回だけ', async () => {
  const app = load('ios');
  app.hk.getRequestStatusForAuthorization.mockResolvedValue(1 as never); // shouldRequest
  const pending = deferred<boolean>();
  app.hk.requestAuthorization.mockReturnValueOnce(pending.promise);
  await app.open();

  await app.rntl.fireEvent.press(await app.screen.findByText('ヘルスケアと連携する'));
  const button = await app.screen.findByRole('button', { name: 'ヘルスケアと連携する' });
  await app.rntl.waitFor(() => expect(button).toBeDisabled());
  await app.rntl.fireEvent.press(button);

  expect(app.hk.requestAuthorization).toHaveBeenCalledTimes(1);
  pending.resolve(true);
});

// T158
it('iOS で連携状態の取得が失敗したら「再試行」が出て、押すと取り直し「ヘルスケアと連携する」に替わる', async () => {
  const app = load('ios');
  app.hk.getRequestStatusForAuthorization
    .mockRejectedValueOnce(new Error('status failed'))
    .mockResolvedValueOnce(1 as never); // shouldRequest
  await app.open();

  expect(await app.screen.findByText('ヘルスケアの状態を確認できませんでした')).toBeOnTheScreen();
  await app.rntl.fireEvent.press(app.screen.getByText('再試行'));

  expect(await app.screen.findByText('ヘルスケアと連携する')).toBeOnTheScreen();
  expect(app.hk.getRequestStatusForAuthorization).toHaveBeenCalledTimes(2);
  expect(app.screen.queryByText('ヘルスケアの状態を確認できませんでした')).toBeNull();
});

/**
 * 一覧の `RefreshControl`（引っ張り中かは `refreshing` で見る）。
 * jest の RefreshControl の差し替えは testID を描画に残さないため、一覧（FlatList）の props から取る
 */
const refreshControl = (app: LoadedApp) =>
  app.screen.getByTestId('sleep-record-list').props.refreshControl.props as {
    refreshing: boolean;
    onRefresh: () => Promise<void>;
  };
/** 下に引く（`RefreshControl` の `onRefresh` を呼ぶ） */
const pull = async (app: LoadedApp) => {
  await app.rntl.act(async () => {
    void refreshControl(app).onRefresh();
    await flushPromises();
  });
};

// T159
it.each(['成功', '失敗'] as const)(
  'ready で下に引くと同期が走り、引っ張り中の表示は同期が%sで終わると止まる',
  async (outcome) => {
    const app = load();
    seedS(mockTestDb.sqlite);
    app.hk.queryCategorySamples.mockResolvedValue(sIosSamples() as never);
    await app.open();
    await expectSList(app);
    await app.rntl.waitFor(() => expect(app.store.getState().syncing).toBe(false));
    const reading = deferred<unknown[]>();
    app.hk.queryCategorySamples.mockReturnValueOnce(reading.promise as never);

    await pull(app);

    await app.rntl.waitFor(() => expect(app.hk.queryCategorySamples).toHaveBeenCalledTimes(2));
    expect(refreshControl(app).refreshing).toBe(true);
    await app.rntl.act(async () => {
      if (outcome === '成功') reading.resolve(sIosSamples());
      else reading.reject(new Error('read failed'));
      await flushPromises();
    });
    await app.rntl.waitFor(() => expect(refreshControl(app).refreshing).toBe(false));
  },
);

// T160
it('notRequested で下に引くと、連携状態の取得だけをして読み取らず、引っ張り中の表示が止まる', async () => {
  const app = load();
  seedS(mockTestDb.sqlite);
  app.hk.getRequestStatusForAuthorization.mockResolvedValue(1 as never); // shouldRequest
  await app.open();
  await expectSList(app);

  await pull(app);

  await app.rntl.waitFor(() =>
    expect(app.hk.getRequestStatusForAuthorization).toHaveBeenCalledTimes(2),
  );
  await app.rntl.waitFor(() => expect(refreshControl(app).refreshing).toBe(false));
  expect(app.hk.queryCategorySamples).not.toHaveBeenCalled();
});

// T194
it('ready で下に引いたとき連携状態の取得が失敗したら、読み取らず、再試行の案内と一覧が出る', async () => {
  const app = load();
  seedS(mockTestDb.sqlite);
  app.hk.queryCategorySamples.mockResolvedValue(sIosSamples() as never);
  await app.open();
  await expectSList(app);
  await app.rntl.waitFor(() => expect(app.store.getState().syncing).toBe(false));
  app.hk.getRequestStatusForAuthorization.mockRejectedValueOnce(new Error('status failed'));

  await pull(app);

  expect(await app.screen.findByText('ヘルスケアの状態を確認できませんでした')).toBeOnTheScreen();
  expect(app.screen.getByRole('button', { name: '再試行' })).toBeOnTheScreen();
  await app.rntl.waitFor(() => expect(refreshControl(app).refreshing).toBe(false));
  expect(app.hk.queryCategorySamples).toHaveBeenCalledTimes(1);
  await expectSList(app);
});

// T161
it('同期に失敗したら失敗の表示と一覧が出て、再試行の保留中は同期中の表示だけになり、成功すると失敗の表示は出ない', async () => {
  const app = load();
  seedS(mockTestDb.sqlite);
  const retry = deferred<unknown[]>();
  app.hk.queryCategorySamples
    .mockRejectedValueOnce(new Error('read failed'))
    .mockReturnValueOnce(retry.promise as never);
  await app.open();

  expect(await app.screen.findByText('睡眠データの取り込みに失敗しました')).toBeOnTheScreen();
  await expectSList(app);

  await app.rntl.fireEvent.press(app.screen.getByRole('button', { name: '再試行' }));

  expect(await app.screen.findByTestId('sleep-record-syncing')).toBeOnTheScreen();
  expect(app.hk.queryCategorySamples).toHaveBeenCalledTimes(2);
  expect(app.screen.queryByText('睡眠データの取り込みに失敗しました')).toBeNull();
  await app.rntl.act(async () => {
    retry.resolve(sIosSamples());
    await flushPromises();
  });
  await app.rntl.waitFor(() => expect(app.screen.queryByTestId('sleep-record-syncing')).toBeNull());
  expect(app.screen.queryByText('睡眠データの取り込みに失敗しました')).toBeNull();
  await expectSList(app);
});

// T162
it('一覧の読み取りが失敗したら読み込めない表示と error ログが出て、DB を開き直して再試行すると S の一覧が出る', async () => {
  const app = load();
  seedS(mockTestDb.sqlite);
  app.hk.getRequestStatusForAuthorization.mockResolvedValue(1 as never); // shouldRequest
  await app.store.getState().refreshAccess();
  const { named } = captureLogs();
  mockTestDb.close();
  // renderRouter を通さず、一覧画面のコンポーネントを直接描画する（MigrationGate・同期の Provider を通さない）
  const { createElement } = require('react') as typeof import('react');
  const { SleepRecordListScreen } =
    require('@/features/sleep-record/sleep-record-list-screen') as typeof import('@/features/sleep-record/sleep-record-list-screen');

  // expo-router/testing-library が読み込んだのと同じ RNTL（型定義に render がないため直接読む）
  const { render } =
    require('@testing-library/react-native') as typeof import('@testing-library/react-native');
  await render(createElement(SleepRecordListScreen));

  expect(await app.screen.findByText('睡眠データを読み込めませんでした')).toBeOnTheScreen();
  expect(named('sleepRecord.loadList').map((l) => l.level)).toEqual(['error']);

  mockTestDb.reopen();
  await app.rntl.fireEvent.press(app.screen.getByRole('button', { name: '再試行' }));

  await expectSList(app);
  expect(app.screen.queryByText('睡眠データを読み込めませんでした')).toBeNull();
});

// T163
it('Android の notGranted でも DB に睡眠があれば、案内と一緒に S の一覧が出て、1行目のタップで S の詳細が出る', async () => {
  const app = load('android');
  seedS(mockTestDb.sqlite);
  app.hc.getGrantedPermissions.mockResolvedValue([]);

  await app.open();

  await expectSList(app);
  expect(app.screen.getByRole('button', { name: 'ヘルスコネクトと連携する' })).toBeOnTheScreen();
  expect(
    app.screen.getByText('許可しなかった場合は、ヘルスコネクトの設定から許可してください'),
  ).toBeOnTheScreen();
  expect(app.screen.getByRole('button', { name: '設定を開く' })).toBeOnTheScreen();

  await app.rntl.fireEvent.press((await app.screen.findAllByTestId('sleep-record-row'))[0]);

  await expectSDetailOpened(app);
});

// T164
it('ready で DB が空のまま初回同期の途中なら「取り込んでいます」だけが出て、終わると S の一覧が出る', async () => {
  const app = load();
  const reading = deferred<unknown[]>();
  app.hk.queryCategorySamples.mockReturnValueOnce(reading.promise as never);
  await app.open();

  expect(await app.screen.findByText('睡眠データを取り込んでいます')).toBeOnTheScreen();
  expect(app.screen.queryByText(/睡眠データがありません/)).toBeNull();

  await app.rntl.act(async () => {
    reading.resolve(sIosSamples());
    await flushPromises();
  });

  await expectSList(app);
  expect(app.screen.queryByText('睡眠データを取り込んでいます')).toBeNull();
});

// T165（03 の T099 で直した：「読み込み中」の間もアラームの入口は出る）
it('連携状態の取得中は「読み込み中」と、アラームの入口だけが出る', async () => {
  const app = load();
  seedS(mockTestDb.sqlite);
  const status = deferred<number>();
  app.hk.getRequestStatusForAuthorization.mockReturnValueOnce(status.promise as never);

  await app.open();

  expect(await app.screen.findByText('読み込み中')).toBeOnTheScreen();
  expect(app.screen.queryAllByTestId('sleep-record-row')).toEqual([]);
  // ボタンは「アラーム」で始まる入口の1つだけ
  const buttons = app.screen.queryAllByRole('button');
  expect(buttons).toHaveLength(1);
  expect(buttons[0]).toHaveTextContent(/^アラーム/);
  expect(app.screen.queryByText(/睡眠データがありません/)).toBeNull();
  status.resolve(1);
});

// T180
it('連携状態が notRequested で DB にシード S があれば、待ったあとは連携ボタンと S の一覧が出て、読み込み中・空の案内は出ていない', async () => {
  const app = load();
  seedS(mockTestDb.sqlite);
  app.hk.getRequestStatusForAuthorization.mockResolvedValue(1 as never); // shouldRequest

  await app.open();

  expect(await app.screen.findByRole('button', { name: 'ヘルスケアと連携する' })).toBeOnTheScreen();
  await expectSList(app);
  expect(app.screen.queryByText('読み込み中')).toBeNull();
  expect(app.screen.queryByText(/睡眠データがありません/)).toBeNull();
});

// T184
it('一覧が出たあとの前面復帰で連携状態の取得が保留でも、一覧が出たままで読み込み中・案内は出ない', async () => {
  const app = load();
  seedS(mockTestDb.sqlite);
  app.hk.queryCategorySamples.mockResolvedValue(sIosSamples() as never);
  await app.open();
  await expectSList(app);
  await app.rntl.waitFor(() => expect(app.store.getState().syncing).toBe(false));
  const status = deferred<number>();
  app.hk.getRequestStatusForAuthorization.mockReturnValueOnce(status.promise as never);

  await app.emit('background');
  await app.emit('active');

  expect(app.hk.getRequestStatusForAuthorization).toHaveBeenCalledTimes(2);
  await expectSList(app);
  expect(app.screen.queryByText('読み込み中')).toBeNull();
  // 案内（連携・再試行のボタン）は出ない
  expect(app.screen.queryByRole('button', { name: /連携する|再試行/ })).toBeNull();
  await app.rntl.act(async () => {
    status.resolve(2); // unnecessary
    await flushPromises();
  });
});

// T166
it.each(['前面復帰', '下に引く'] as const)(
  '一覧が出たあと%sで読み取りが保留の間も、一覧が出たままで読み込み中は出ない',
  async (trigger) => {
    const app = load();
    seedS(mockTestDb.sqlite);
    app.hk.queryCategorySamples.mockResolvedValue(sIosSamples() as never);
    await app.open();
    await expectSList(app);
    await app.rntl.waitFor(() => expect(app.store.getState().syncing).toBe(false));
    const reading = deferred<unknown[]>();
    app.hk.queryCategorySamples.mockReturnValueOnce(reading.promise as never);

    if (trigger === '前面復帰') {
      await app.emit('background');
      await app.emit('active');
    } else {
      await pull(app);
    }

    await app.rntl.waitFor(() => expect(app.hk.queryCategorySamples).toHaveBeenCalledTimes(2));
    await expectSList(app);
    expect(app.screen.queryByText('読み込み中')).toBeNull();
    await app.rntl.act(async () => {
      reading.resolve(sIosSamples());
      await flushPromises();
    });
  },
);

// T167
it('ready で DB に睡眠があって同期中なら、行が出たまま上部に同期中の表示が出る', async () => {
  const app = load();
  seedS(mockTestDb.sqlite);
  const reading = deferred<unknown[]>();
  app.hk.queryCategorySamples.mockReturnValueOnce(reading.promise as never);

  await app.open();

  expect(await app.screen.findByTestId('sleep-record-syncing')).toBeOnTheScreen();
  await expectSList(app);
  await app.rntl.act(async () => {
    reading.resolve(sIosSamples());
    await flushPromises();
  });
});

// 04 の T026（設計書 docs/features/04_visual-design.md の I14-6）：グラフは下のタブ「推移」で開くので、
// 一覧に「週・月の推移」ボタンを出さない。02 の T025・T026・T027・T047（ボタンが出る・出ない・並び）はこれに置き換えた
const CHART_ENTRY = '週・月の推移';

/** 「週・月の推移」がボタンとしても文字としても出ていない */
function expectNoChartEntry(app: ReturnType<typeof load>) {
  expect(app.screen.queryByRole('button', { name: CHART_ENTRY })).toBeNull();
  expect(app.screen.queryByText(CHART_ENTRY)).toBeNull();
}

describe('04 の T026 一覧に「週・月の推移」ボタンが出ない', () => {
  it('連携状態の取得中（読み込み中）', async () => {
    const app = load();
    const status = deferred<number>();
    app.hk.getRequestStatusForAuthorization.mockReturnValueOnce(status.promise as never);

    await app.open();

    expect(await app.screen.findByText('読み込み中')).toBeOnTheScreen();
    expectNoChartEntry(app);
    status.resolve(1);
  });

  it('連携の案内あり（iOS の notDetermined）', async () => {
    const app = load();
    app.hk.getRequestStatusForAuthorization.mockResolvedValue(1 as never); // shouldRequest

    await app.open();

    expect(
      await app.screen.findByRole('button', { name: 'ヘルスケアと連携する' }),
    ).toBeOnTheScreen();
    expectNoChartEntry(app);
  });

  it('ready で睡眠0件', async () => {
    const app = load();

    await app.open();

    expect(await app.screen.findByText(/^睡眠データがありません。/)).toBeOnTheScreen();
    expectNoChartEntry(app);
  });

  it('ready でシード S', async () => {
    const app = load();
    seedS(mockTestDb.sqlite);
    app.hk.queryCategorySamples.mockResolvedValue(sIosSamples() as never);

    await app.open();

    expect(await app.screen.findByText('11月25日（水）')).toBeOnTheScreen();
    expectNoChartEntry(app);
  });

  it('一覧の読み取りの失敗', async () => {
    const app = load();
    app.hk.getRequestStatusForAuthorization.mockResolvedValue(1 as never); // shouldRequest
    await app.store.getState().refreshAccess();
    mockTestDb.close();
    const { createElement } = require('react') as typeof import('react');
    const { SleepRecordListScreen } =
      require('@/features/sleep-record/sleep-record-list-screen') as typeof import('@/features/sleep-record/sleep-record-list-screen');
    const { render } =
      require('@testing-library/react-native') as typeof import('@testing-library/react-native');

    await render(createElement(SleepRecordListScreen));

    expect(await app.screen.findByText('睡眠データを読み込めませんでした')).toBeOnTheScreen();
    expect(app.screen.getByRole('button', { name: '再試行' })).toBeOnTheScreen();
    expectNoChartEntry(app);
    mockTestDb.reopen();
  });
});

// ---- 03 スマートアラーム：一覧の上の枠（設計書 docs/features/03_smart-alarm.md の I4） ----
const ALARM_ENTRY = 'アラーム 未設定';

// 03 の T090（04 で「週・月の推移」を消したので、案内のボタンより上にあることを確かめる形に直した）
it('アラームの入口が案内のボタンより上に出る', async () => {
  const app = load('android');
  app.hc.getGrantedPermissions.mockResolvedValue([]);
  seedS(mockTestDb.sqlite);

  await app.open();

  await expectSList(app);
  const entry = await app.screen.findByRole('button', { name: ALARM_ENTRY });
  const buttons = app.screen.getAllByRole('button');
  expect(buttons.indexOf(entry)).toBeLessThan(
    buttons.indexOf(app.screen.getByRole('button', { name: 'ヘルスコネクトと連携する' })),
  );
});

// 03 の T091
it('一覧の「読み込み中」の間も、入口が「読み込み中」より上に出る', async () => {
  const app = load();
  const status = deferred<number>();
  app.hk.getRequestStatusForAuthorization.mockReturnValueOnce(status.promise as never);

  await app.open();

  expect(await app.screen.findByText('読み込み中')).toBeOnTheScreen();
  expect(await app.screen.findByRole('button', { name: ALARM_ENTRY })).toBeOnTheScreen();
  // 要素の順：画面の文字を出てくる順に並べると、入口の文字が「読み込み中」より前
  // （04 で入口の文字を小さな名前「アラーム」と値「未設定」に分けたので、小さな名前の位置で比べる）
  const texts = app.screen.queryAllByText(/.+/).map((t) => t.props.children);
  expect(texts.indexOf('アラーム')).toBeGreaterThanOrEqual(0);
  expect(texts.indexOf('アラーム')).toBeLessThan(texts.indexOf('読み込み中'));

  // 「読み込み中」から一覧に変わる前と後で、予定の読み取りの回数が増えない（入口が作り直されない）
  const reads = app.alarm.alarmMock().getAlarmOccurrencesAsync;
  await app.rntl.waitFor(() => expect(reads).toHaveBeenCalled());
  const before = reads.mock.calls.length;
  await app.rntl.act(async () => status.resolve(1));
  expect(await app.screen.findByTestId('sleep-record-list')).toBeOnTheScreen();
  expect(reads).toHaveBeenCalledTimes(before);
});

// 03 の T091
it('一覧の読み取りに失敗しても、入口が出る', async () => {
  const app = load();
  app.hk.getRequestStatusForAuthorization.mockResolvedValue(1 as never); // shouldRequest
  await app.store.getState().refreshAccess();
  mockTestDb.close();
  const { createElement } = require('react') as typeof import('react');
  const { SleepRecordListScreen } =
    require('@/features/sleep-record/sleep-record-list-screen') as typeof import('@/features/sleep-record/sleep-record-list-screen');
  const { SmartAlarmEntry } =
    require('@/features/smart-alarm/smart-alarm-entry') as typeof import('@/features/smart-alarm/smart-alarm-entry');
  const { render } =
    require('@testing-library/react-native') as typeof import('@testing-library/react-native');

  await render(createElement(SleepRecordListScreen, { header: createElement(SmartAlarmEntry) }));

  expect(await app.screen.findByText('睡眠データを読み込めませんでした')).toBeOnTheScreen();
  expect(await app.screen.findByRole('button', { name: ALARM_ENTRY })).toBeOnTheScreen();
  mockTestDb.reopen();
});

// 03 の T091
it('連携状態の案内が出ているときも、入口が出る', async () => {
  const app = load('android');
  app.hc.getGrantedPermissions.mockResolvedValue([]);

  await app.open();

  expect(
    await app.screen.findByText('許可しなかった場合は、ヘルスコネクトの設定から許可してください'),
  ).toBeOnTheScreen();
  expect(await app.screen.findByRole('button', { name: ALARM_ENTRY })).toBeOnTheScreen();
});

// 03 の T097
it('一覧の部品を header なしで描画すると、今の表示のまま（入口は出ない）', async () => {
  const app = load();
  seedS(mockTestDb.sqlite);
  await app.store.getState().refreshAccess();
  const { createElement } = require('react') as typeof import('react');
  const { SleepRecordListScreen } =
    require('@/features/sleep-record/sleep-record-list-screen') as typeof import('@/features/sleep-record/sleep-record-list-screen');
  const { render } =
    require('@testing-library/react-native') as typeof import('@testing-library/react-native');

  await render(createElement(SleepRecordListScreen));

  await expectSList(app);
  expect(app.screen.queryByRole('button', { name: /^アラーム/ })).toBeNull();
});

// ---- 04 の 3.10.5 一覧の「昨夜」のカード（設計書 docs/features/04_visual-design.md の I17、テストリスト 手順16） ----
const LAST_NIGHT_S = '昨夜 7時間12分 23:14〜6:46';
const LAST_NIGHT_NOT_YET =
  '昨夜 今朝の睡眠はまだ届いていません。リングのアプリで同期したあと、下に引いて更新してください';

/** 昨夜のカード（出ていなければ `null`） */
const lastNight = (app: LoadedApp) => app.screen.queryByTestId('sleep-record-last-night');

/** カードの中の横棒の区間（区間は読み上げの対象外なので、隠れた要素も探す） */
const cardSegments = (app: LoadedApp) =>
  app.rntl
    .within(app.screen.getByTestId('sleep-record-last-night'))
    .queryAllByTestId(/^sleep-record-stage-segment-/, { includeHiddenElements: true })
    .map((node) => node.props.testID as string);

/** シード S を DB に入れ、ヘルスケアの偽物も同じ睡眠を返すようにして `/` を開く */
async function openWithS(app: LoadedApp) {
  seedS(mockTestDb.sqlite);
  app.hk.queryCategorySamples.mockResolvedValue(sIosSamples() as never);
  await app.open();
  await expectSList(app);
}

// T255
it('今朝の分があれば、昨夜のカードに主睡眠の時間・時刻と横棒が出て、内訳の文字は出ない', async () => {
  const app = load();
  await openWithS(app);

  const card = await app.screen.findByTestId('sleep-record-last-night');
  expect(card.props.accessibilityLabel).toBe(LAST_NIGHT_S);
  expect(card.props.accessibilityRole).toBe('button');
  expect(cardSegments(app)).toEqual([
    'sleep-record-stage-segment-deep',
    'sleep-record-stage-segment-light',
    'sleep-record-stage-segment-rem',
    'sleep-record-stage-segment-awake',
  ]);
  expect(
    app.rntl.within(card).queryByText(/深い|浅い|REM|覚醒/, { includeHiddenElements: true }),
  ).toBeNull();
});

const MIN = 60 * 1000;
const jst = (local: string) => new Date(`${local}:00+09:00`).getTime();

/**
 * テスト専用の睡眠を、テスト対象を通さず SQL で DB に入れる（01 の詳細のテストの `seedSession` と同じ形。ステージの長さはミリ秒）。
 * ヘルスケアの偽物は既定の空のままにする（同期で DB の睡眠は消えない。04 のテストリストの共通の前提）
 */
function seedSession(
  id: string,
  start: string,
  wakeDate: string,
  asleepMinutes: number,
  hasStages: boolean,
  stages: [string, number][],
) {
  let at = jst(start);
  const list = stages.map(([stage, ms]) => {
    const interval = { stage, startAt: at, endAt: at + ms };
    at = interval.endAt;
    return interval;
  });
  mockTestDb.sqlite
    .prepare(
      'INSERT INTO sleep_sessions (id, source_id, start_at, end_at, wake_date, asleep_minutes, has_stages) VALUES (?, ?, ?, ?, ?, ?, ?)',
    )
    .run(id, 'com.soxai', jst(start), at, wakeDate, asleepMinutes, hasStages ? 1 : 0);
  const insert = mockTestDb.sqlite.prepare(
    'INSERT INTO sleep_stages (session_id, stage, start_at, end_at) VALUES (?, ?, ?, ?)',
  );
  for (const s of list) insert.run(id, s.stage, s.startAt, s.endAt);
}

/** 一覧の画面の部品を、ルーターを通さず直接描画する（01 の T162 の形。同期の部品を通さない） */
async function renderListDirectly() {
  const { createElement } = require('react') as typeof import('react');
  const { SleepRecordListScreen } =
    require('@/features/sleep-record/sleep-record-list-screen') as typeof import('@/features/sleep-record/sleep-record-list-screen');
  const { render } =
    require('@testing-library/react-native') as typeof import('@testing-library/react-native');
  await render(createElement(SleepRecordListScreen));
}

// T256
it('昨夜のカードを押すと、今日の詳細 /sleep/2026-11-25 に移る', async () => {
  const app = load();
  await openWithS(app);

  await app.rntl.fireEvent.press(await app.screen.findByTestId('sleep-record-last-night'));

  expect(app.screen).toHavePathname('/sleep/2026-11-25');
  const detail = await app.screen.findByTestId('sleep-record-detail');
  expect(app.rntl.within(detail).getByText('11月25日（水）')).toBeOnTheScreen();
});

// T257
it('今朝の分がなければ「まだ届いていません」の押せないカードで、時間・時刻・横棒は出ない', async () => {
  jest.setSystemTime(new Date('2026-11-26T12:00:00+09:00'));
  const app = load();
  await openWithS(app);

  const card = await app.screen.findByTestId('sleep-record-last-night');
  expect(card.props.accessibilityLabel).toBe(LAST_NIGHT_NOT_YET);
  expect(card.props.accessibilityRole).toBeUndefined();
  const inCard = app.rntl.within(card);
  expect(inCard.queryByText('7時間12分')).toBeNull();
  expect(inCard.queryByText('23:14〜6:46')).toBeNull();
  expect(cardSegments(app)).toEqual([]);

  await app.rntl.fireEvent.press(card);
  expect(app.screen).toHavePathname('/');
});

// T258
it('ステージなしの主睡眠は、時間・時刻だけで横棒を出さない', async () => {
  const app = load();
  seedSession('plain', '2026-11-24T23:00', '2026-11-25', 420, false, [['unspecified', 420 * MIN]]);

  await app.open();

  const card = await app.screen.findByTestId('sleep-record-last-night');
  expect(card.props.accessibilityLabel).toBe('昨夜 7時間0分 23:00〜6:00');
  expect(cardSegments(app)).toEqual([]);
});

// T259
it('1分以上のステージがない主睡眠は、横棒を出さない', async () => {
  const app = load();
  seedSession('short-awake', '2026-11-24T23:00', '2026-11-25', 420, true, [['awake', 30 * 1000]]);
  // 就寝〜起床は 23:00〜6:00（ステージは 30秒だけなので、終わりの時刻を直す）
  mockTestDb.sqlite
    .prepare('UPDATE sleep_sessions SET end_at = ? WHERE id = ?')
    .run(jst('2026-11-25T06:00'), 'short-awake');

  await app.open();

  const card = await app.screen.findByTestId('sleep-record-last-night');
  expect(card.props.accessibilityLabel).toBe('昨夜 7時間0分 23:00〜6:00');
  expect(cardSegments(app)).toEqual([]);
});

// T260
it('カードの睡眠時間は主睡眠だけで、一覧の行は昼寝を含む合計', async () => {
  const app = load();
  await openWithS(app);

  const card = await app.screen.findByTestId('sleep-record-last-night');
  expect(card.props.accessibilityLabel).toBe(LAST_NIGHT_S);
  const list = app.screen.getByTestId('sleep-record-list');
  expect(app.rntl.within(list).getByText('7時間42分')).toBeOnTheScreen();
});

// T261
describe('睡眠が1件もないときは、昨夜のカードを出さない', () => {
  it('許可あり：データなしの案内', async () => {
    const app = load();

    await app.open();

    expect(
      await app.screen.findByText(
        '睡眠データがありません。許可していない場合は、設定 → ヘルスケア → データアクセスとデバイス → suimin-app で睡眠を許可してください。SOXAI アプリのヘルスケア連携も確認してください',
      ),
    ).toBeOnTheScreen();
    expect(lastNight(app)).toBeNull();
  });

  it('許可を求める前：連携のボタン', async () => {
    const app = load();
    app.hk.getRequestStatusForAuthorization.mockResolvedValue(1 as never); // shouldRequest

    await app.open();

    expect(await app.screen.findByText('ヘルスケアと連携する')).toBeOnTheScreen();
    expect(lastNight(app)).toBeNull();
  });
});

// T262
it('一覧の読み取りが失敗したら、カードを出さず今日の詳細も読まない。再試行でカードが出る', async () => {
  const app = load();
  seedS(mockTestDb.sqlite);
  await app.store.getState().refreshAccess();
  const { named } = captureLogs();
  mockTestDb.close();

  await renderListDirectly();

  expect(await app.screen.findByText('睡眠データを読み込めませんでした')).toBeOnTheScreen();
  expect(app.screen.getByRole('button', { name: '再試行' })).toBeOnTheScreen();
  expect(lastNight(app)).toBeNull();
  expect(named('sleepRecord.loadList').map((l) => l.level)).toEqual(['error']);
  expect(named('sleepRecord.loadDetail')).toEqual([]);

  mockTestDb.reopen();
  await app.rntl.fireEvent.press(app.screen.getByRole('button', { name: '再試行' }));

  const card = await app.screen.findByTestId('sleep-record-last-night');
  expect(card.props.accessibilityLabel).toBe(LAST_NIGHT_S);
});

// T263
it('今日の詳細の読み取りが失敗したら、読み取りの失敗にしてカードも行も出さない', async () => {
  const app = load();
  seedS(mockTestDb.sqlite);
  await app.store.getState().refreshAccess();
  const { named } = captureLogs();
  mockTestDb.sqlite.exec('DROP TABLE sleep_stages');

  await renderListDirectly();

  expect(await app.screen.findByText('睡眠データを読み込めませんでした')).toBeOnTheScreen();
  expect(app.screen.getByRole('button', { name: '再試行' })).toBeOnTheScreen();
  expect(lastNight(app)).toBeNull();
  expect(app.screen.queryAllByTestId('sleep-record-row')).toEqual([]);
  expect(named('sleepRecord.loadDetail').map((l) => l.level)).toEqual(['error']);
  expect(named('sleepRecord.loadList')).toEqual([]);
});

// T264
it('日付が変わってからタブに戻ると、昨夜のカードが新しい今日で読み直される', async () => {
  jest.setSystemTime(new Date('2026-11-25T23:59:00+09:00'));
  const app = load();
  await openWithS(app);
  expect((await app.screen.findByTestId('sleep-record-last-night')).props.accessibilityLabel).toBe(
    LAST_NIGHT_S,
  );
  const { router } = require('expo-router') as typeof import('expo-router');

  jest.setSystemTime(new Date('2026-11-26T00:00:00+09:00'));
  await app.rntl.act(async () => router.navigate('/chart'));
  await app.rntl.act(async () => router.navigate('/'));

  await app.rntl.waitFor(() =>
    expect(lastNight(app)?.props.accessibilityLabel).toBe(LAST_NIGHT_NOT_YET),
  );
});

// T265
it('今朝の分が同期で届いたら、下に引いて更新するとカードが変わる', async () => {
  jest.setSystemTime(new Date('2026-11-26T12:00:00+09:00'));
  const app = load();
  await openWithS(app);
  expect((await app.screen.findByTestId('sleep-record-last-night')).props.accessibilityLabel).toBe(
    LAST_NIGHT_NOT_YET,
  );
  // 帰属日 11/26 の睡眠（就寝 11/25 23:30、浅い 400分。シード S のサンプルと同じ形）
  app.hk.queryCategorySamples.mockResolvedValue([
    ...sIosSamples(),
    {
      uuid: 'x-main-26-0',
      value: 3,
      startDate: new Date(jst('2026-11-25T23:30')),
      endDate: new Date(jst('2026-11-25T23:30') + 400 * MIN),
      sourceRevision: { source: { name: 'SOXAI', bundleIdentifier: 'com.soxai' } },
    },
  ] as never);

  await pull(app);

  await app.rntl.waitFor(() =>
    expect(lastNight(app)?.props.accessibilityLabel).toBe('昨夜 6時間40分 23:30〜6:10'),
  );
});

// T266
it('昨夜のカードが出ない状態から出る状態に変わっても、アラームの入口は作り直されない', async () => {
  const app = load();
  const samples = deferred<unknown>();
  app.hk.queryCategorySamples.mockReturnValue(samples.promise as never);

  await app.open();

  expect(await app.screen.findByTestId('smart-alarm-entry')).toBeOnTheScreen();
  expect(lastNight(app)).toBeNull();
  const reads = app.alarm.alarmMock().getAlarmOccurrencesAsync;
  await app.rntl.waitFor(() => expect(reads).toHaveBeenCalled());
  const before = reads.mock.calls.length;

  await app.rntl.act(async () => samples.resolve(sIosSamples()));

  await app.rntl.waitFor(() => expect(lastNight(app)?.props.accessibilityLabel).toBe(LAST_NIGHT_S));
  expect(before).toBe(1);
  expect(reads).toHaveBeenCalledTimes(1);
});

// T268（3.10.9 で受け入れた動き。前夜の分が届かず今日の昼寝だけがあると、昼寝が昨夜として出る）
it('今日の睡眠が昼寝だけなら、その昼寝が昨夜として出る', async () => {
  const app = load();
  seedSession('nap-only', '2026-11-25T13:00', '2026-11-25', 30, true, [['light', 30 * MIN]]);

  await app.open();

  const card = await app.screen.findByTestId('sleep-record-last-night');
  expect(card.props.accessibilityLabel).toBe('昨夜 30分 13:00〜13:30');
});
