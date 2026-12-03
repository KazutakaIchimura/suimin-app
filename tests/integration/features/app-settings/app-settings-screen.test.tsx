// 配色の設定（設計書 docs/features/04_visual-design.md の 3.10.6・I16、テストリスト 手順17 の T275〜T284）
// RNTL の自動の後片付けを止める（各テストで読み込み直すため、afterEach で cleanup を呼ぶ）
process.env.RNTL_SKIP_AUTO_CLEANUP = 'true';

/* eslint-disable import/first */
import fs from 'node:fs';
import path from 'node:path';

import { captureLogs } from '../../helpers/capture-logs';
import { cleanupApp, loadApp, warmUpApp, type LoadedApp } from '../../helpers/load-app';
import { seedS, sIosSamples } from '../../helpers/seed-s';
import { createTestDb, type TestDb } from '../../helpers/test-db';
/* eslint-enable import/first */

// 外部I/Oの境界だけを差し替える：ヘルスケアのネイティブライブラリ、`@/lib/db`（テスト用DB）
jest.mock('@kingstinct/react-native-healthkit', () =>
  jest.requireActual('../../helpers/health-mocks').createHealthKitMock(),
);
jest.mock('react-native-health-connect', () =>
  jest.requireActual('../../helpers/health-mocks').createHealthConnectMock(),
);
let mockTestDb: TestDb;
jest.mock('@/lib/db', () => ({ getDb: () => mockTestDb.db }));
// T284 だけ、適用できない壊れた SQL のマイグレーションに差し替える（DB への入力データ。ほかのテストでは本物）
let mockMigrations: unknown;
jest.mock('@/drizzle/migrations', () => ({
  __esModule: true,
  get default() {
    return mockMigrations;
  },
}));

// 各テストで expo-router ごと読み込み直すため、1件にかかる時間の上限を既定（5秒）より上げる
jest.setTimeout(15000);

beforeAll(() => warmUpApp(), 120000);

const realMigrations = jest.requireActual('@/drizzle/migrations').default as {
  journal: { entries: { when: number }[] };
};

/** `drizzle/` の app_settings のマイグレーションの SQL（テーブルを作り直すのに使う） */
const createAppSettingsSql = (() => {
  const dir = path.resolve(__dirname, '../../../../drizzle');
  const file = fs
    .readdirSync(dir)
    .filter((name) => name.endsWith('.sql'))
    .map((name) => fs.readFileSync(path.join(dir, name), 'utf8'))
    .find((sql) => sql.includes('CREATE TABLE `app_settings`'));
  if (file === undefined) throw new Error('app_settings のマイグレーションがない');
  return file;
})();

const AUTO = '端末の設定に合わせる';
const DARK = '常にダーク';
const LIGHT = '常にライト';
const LOAD_FAILED = '設定を読み込めなかったため、端末の設定に合わせています';
const SAVE_FAILED = '設定を保存できませんでした';

beforeEach(() => {
  mockMigrations = realMigrations;
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  jest.setSystemTime(new Date('2026-11-25T12:00:00+09:00'));
  mockTestDb = createTestDb();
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

/**
 * アプリを読み込み直し、読み込み直した `react-native` の `Appearance.setColorScheme` に spy を付ける（差し替えず、呼ばれた引数を記録する）。
 * シード S を DB に入れ、ヘルスケアの偽物も同じ睡眠を返す
 */
function load() {
  const app = loadApp();
  const { Appearance } = require('react-native') as typeof import('react-native');
  const setColorScheme = jest.spyOn(Appearance, 'setColorScheme');
  seedS(mockTestDb.sqlite);
  app.hk.queryCategorySamples.mockResolvedValue(sIosSamples() as never);
  return { app, setColorScheme };
}

/** 設定の画面の中（一度開いたタブの画面は残るため、外枠で絞る） */
const settings = (app: LoadedApp) => app.rntl.within(app.screen.getByTestId('app-settings-screen'));

const button = (app: LoadedApp, name: string) => settings(app).getByRole('button', { name });

/** 選んでいるボタンの名前 */
const selectedNames = (app: LoadedApp) =>
  [AUTO, DARK, LIGHT].filter((name) => button(app, name).props.accessibilityState?.selected);

const rows = () => mockTestDb.sqlite.prepare('SELECT * FROM app_settings').all();

async function openSettings(app: LoadedApp) {
  const { router } = require('expo-router') as typeof import('expo-router');
  await app.rntl.act(async () => router.navigate('/settings'));
  return app.screen.findByTestId('app-settings-screen');
}

async function press(app: LoadedApp, name: string) {
  await app.rntl.fireEvent.press(button(app, name));
}

// T275
it('行がなければ起動時に端末の設定に合わせ、設定の画面で「端末の設定に合わせる」が選ばれている', async () => {
  const { app, setColorScheme } = load();
  const { named } = captureLogs();

  await app.open();
  expect(await app.screen.findByTestId('sleep-record-list')).toBeOnTheScreen();
  expect(app.screen.queryByTestId('app-settings-screen')).toBeNull();
  await openSettings(app);

  expect(setColorScheme.mock.calls).toEqual([['auto']]);
  expect(selectedNames(app)).toEqual([AUTO]);
  expect(named('appSettings.loadColorScheme')).toEqual([]);
  expect(settings(app).getByText('画面の色')).toBeOnTheScreen();
  expect(
    settings(app).getByText('暗い部屋で見るときは『常にダーク』がまぶしくありません'),
  ).toBeOnTheScreen();
});

// T276
it('押すたびに DB の1行と配色の適用が押した値になり、押したボタンだけが選ばれる', async () => {
  const { app, setColorScheme } = load();
  const { named } = captureLogs();
  await app.open();
  await openSettings(app);

  const steps: [string, string][] = [
    [DARK, 'dark'],
    [LIGHT, 'light'],
    [AUTO, 'auto'],
  ];
  const expectedCalls = [['auto']];
  for (const [name, value] of steps) {
    await press(app, name);
    expectedCalls.push([value]);

    expect(rows()).toEqual([{ id: 1, color_scheme: value }]);
    expect(setColorScheme.mock.calls).toEqual(expectedCalls);
    expect(selectedNames(app)).toEqual([name]);
  }
  expect(named('appSettings.saveColorScheme')).toEqual([]);
});

// T277
it.each([
  ['dark', DARK],
  ['light', LIGHT],
  ['auto', AUTO],
] as const)('保存してある %s を、一覧と入口が動き始める前に適用する', async (value, name) => {
  const { app, setColorScheme } = load();
  mockTestDb.sqlite.prepare('INSERT INTO app_settings (id, color_scheme) VALUES (1, ?)').run(value);
  // 適用した時点で、子（一覧・入口）がまだ動いていないことを、境界の記録の数で確かめる
  const reads = app.alarm.alarmMock().getAlarmOccurrencesAsync;
  const sessionSelects: string[] = [];
  const prepare = mockTestDb.sqlite.prepare.bind(mockTestDb.sqlite);
  jest.spyOn(mockTestDb.sqlite, 'prepare').mockImplementation(((sql: string) => {
    if (/^\s*select/i.test(sql) && sql.includes('sleep_sessions')) sessionSelects.push(sql);
    return prepare(sql);
  }) as typeof mockTestDb.sqlite.prepare);
  const atApply: [number, number][] = [];
  setColorScheme.mockImplementation(() => {
    atApply.push([reads.mock.calls.length, sessionSelects.length]);
  });

  await app.open();

  expect(await app.screen.findByTestId('sleep-record-list')).toBeOnTheScreen();
  expect(setColorScheme.mock.calls).toEqual([[value]]);
  expect(atApply).toEqual([[0, 0]]);
  await openSettings(app);
  expect(selectedNames(app)).toEqual([name]);
});

// T278
it('保存に失敗したら失敗のカードが出て選択は変わらず、テーブルを直して押し直すと保存される', async () => {
  const { app, setColorScheme } = load();
  const { named } = captureLogs();
  await app.open();
  await openSettings(app);
  mockTestDb.sqlite.exec('DROP TABLE app_settings');

  await press(app, DARK);

  expect(settings(app).getByText(SAVE_FAILED)).toBeOnTheScreen();
  expect(selectedNames(app)).toEqual([AUTO]);
  expect(setColorScheme.mock.calls).toEqual([['auto']]);
  const saveLogs = named('appSettings.saveColorScheme');
  expect(saveLogs.map((l) => l.level)).toEqual(['error']);
  expect(saveLogs[0].entry.err).toBeTruthy();
  expect(typeof saveLogs[0].entry.requestId).toBe('string');
  expect(settings(app).queryByText(LOAD_FAILED)).toBeNull();

  mockTestDb.sqlite.exec(createAppSettingsSql);
  await press(app, DARK);

  expect(settings(app).queryByText(SAVE_FAILED)).toBeNull();
  expect(selectedNames(app)).toEqual([DARK]);
  expect(setColorScheme.mock.calls).toEqual([['auto'], ['dark']]);
  expect(rows()).toEqual([{ id: 1, color_scheme: 'dark' }]);
  expect(named('appSettings.saveColorScheme').map((l) => l.level)).toEqual(['error']);
});

// T279
it('起動時の読み込みに失敗しても起動は止まらず端末の設定に合わせ、選び直して保存できたら案内が消える', async () => {
  const { app, setColorScheme } = load();
  const { named } = captureLogs();
  mockTestDb.sqlite.exec('DROP TABLE app_settings');

  await app.open();

  const list = await app.screen.findByTestId('sleep-record-list');
  expect(await app.rntl.within(list).findByText('11月25日（水）')).toBeOnTheScreen();
  expect(setColorScheme.mock.calls).toEqual([['auto']]);
  const loadLogs = named('appSettings.loadColorScheme');
  expect(loadLogs.map((l) => l.level)).toEqual(['error']);
  expect(loadLogs[0].entry.err).toBeTruthy();
  expect(typeof loadLogs[0].entry.requestId).toBe('string');

  await openSettings(app);
  expect(settings(app).getByText(LOAD_FAILED)).toBeOnTheScreen();
  expect(selectedNames(app)).toEqual([AUTO]);

  mockTestDb.sqlite.exec(createAppSettingsSql);
  await press(app, DARK);

  expect(settings(app).queryByText(LOAD_FAILED)).toBeNull();
  expect(selectedNames(app)).toEqual([DARK]);
  expect(setColorScheme.mock.calls).toEqual([['auto'], ['dark']]);
  expect(named('appSettings.saveColorScheme')).toEqual([]);
  expect(rows()).toEqual([{ id: 1, color_scheme: 'dark' }]);
});

// T280
it('読み込みにも保存にも失敗したら、両方の表示が出て選択は変わらない', async () => {
  const { app, setColorScheme } = load();
  const { named } = captureLogs();
  mockTestDb.sqlite.exec('DROP TABLE app_settings');
  await app.open();
  await openSettings(app);

  await press(app, DARK);

  expect(settings(app).getByText(LOAD_FAILED)).toBeOnTheScreen();
  expect(settings(app).getByText(SAVE_FAILED)).toBeOnTheScreen();
  expect(selectedNames(app)).toEqual([AUTO]);
  expect(setColorScheme.mock.calls).toEqual([['auto']]);
  expect(named('appSettings.loadColorScheme').map((l) => l.level)).toEqual(['error']);
  expect(named('appSettings.saveColorScheme').map((l) => l.level)).toEqual(['error']);
});

// T281
it('今と同じ値を押しても保存し直す（失敗したら失敗のカード、直して押せば消える）', async () => {
  const { app, setColorScheme } = load();
  const { named } = captureLogs();
  mockTestDb.sqlite.prepare("INSERT INTO app_settings (id, color_scheme) VALUES (1, 'dark')").run();
  await app.open();
  await openSettings(app);

  await press(app, DARK);
  expect(rows()).toEqual([{ id: 1, color_scheme: 'dark' }]);
  expect(settings(app).queryByText(SAVE_FAILED)).toBeNull();
  expect(named('appSettings.saveColorScheme')).toEqual([]);
  expect(selectedNames(app)).toEqual([DARK]);
  expect(setColorScheme.mock.calls).toEqual([['dark']]);

  mockTestDb.sqlite.exec('DROP TABLE app_settings');
  await press(app, DARK);
  expect(settings(app).getByText(SAVE_FAILED)).toBeOnTheScreen();
  expect(selectedNames(app)).toEqual([DARK]);
  expect(named('appSettings.saveColorScheme').map((l) => l.level)).toEqual(['error']);
  expect(settings(app).queryByText(LOAD_FAILED)).toBeNull();

  mockTestDb.sqlite.exec(createAppSettingsSql);
  await press(app, DARK);
  expect(settings(app).queryByText(SAVE_FAILED)).toBeNull();
  expect(selectedNames(app)).toEqual([DARK]);
  expect(rows()).toEqual([{ id: 1, color_scheme: 'dark' }]);
});

// T282
it('別のタブへ行って戻っても、選んだ値が選ばれたまま', async () => {
  const { app } = load();
  await app.open();
  await openSettings(app);
  await press(app, DARK);
  const { router } = require('expo-router') as typeof import('expo-router');

  await app.rntl.act(async () => router.navigate('/'));
  await openSettings(app);

  expect(selectedNames(app)).toEqual([DARK]);
});

// T284（今の作りでも通る。DB の準備の失敗では設定を読まず、OS の配色のままにすることを守る）
it('マイグレーションが失敗したら、設定を読まず配色も適用しない', async () => {
  const { app, setColorScheme } = load();
  const { named } = captureLogs();
  const lastWhen = Math.max(...realMigrations.journal.entries.map((e) => e.when));
  mockMigrations = {
    journal: { entries: [{ idx: 0, when: lastWhen + 1, tag: '0001_broken', breakpoints: true }] },
    migrations: { m0000: 'CREATE TABL broken (a);' },
  };

  await app.open();

  expect(await app.screen.findByText('データベースの準備に失敗しました')).toBeOnTheScreen();
  expect(setColorScheme).not.toHaveBeenCalled();
  expect(named('appSettings.loadColorScheme')).toEqual([]);
});
