// 配色の設定のテーブルの値域（設計書 docs/features/04_visual-design.md の 3.10.6、テストリスト 手順17 の T270〜T272）
import { createTestDb, type TestDb } from '../../helpers/test-db';

let testDb: TestDb;

beforeEach(() => {
  testDb = createTestDb();
});

afterEach(() => {
  testDb.destroy();
});

const insert = (id: number, value: string | null) =>
  testDb.sqlite.prepare('INSERT INTO app_settings (id, color_scheme) VALUES (?, ?)').run(id, value);

const rows = () => testDb.sqlite.prepare('SELECT id, color_scheme FROM app_settings').all();

// T270
it.each(['auto', 'dark', 'light'])('%s は入る', (value) => {
  insert(1, value);

  expect(rows()).toEqual([{ id: 1, color_scheme: value }]);
});

// T271
it.each([
  ['sepia', /CHECK constraint failed/],
  ['Dark', /CHECK constraint failed/],
  ['', /CHECK constraint failed/],
  [null, /NOT NULL constraint failed/],
] as const)('%p は入らない', (value, message) => {
  expect(() => insert(1, value)).toThrow(message);
  expect(rows()).toEqual([]);
});

// T272 (a)
it.each([2, 0])('id %i の行は入らない（1行だけ）', (id) => {
  expect(() => insert(id, 'dark')).toThrow(/CHECK constraint failed/);
  expect(rows()).toEqual([]);
});

// T272 (b)
it('id 1 の行は2つ目を入れられない', () => {
  insert(1, 'dark');

  expect(() => insert(1, 'light')).toThrow(/UNIQUE constraint failed|PRIMARY KEY/);
  expect(rows()).toEqual([{ id: 1, color_scheme: 'dark' }]);
});
