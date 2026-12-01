// エラー監視（Sentry）の SDK を、Jest では呼ばれた引数を記録するだけの偽物に差し替える
// （.claude/rules/testing.md の境界「外部へ送るライブラリ」・設計書 docs/features/05_error-monitoring.md の 3.4）。
// 偽物は beforeSend・beforeBreadcrumb を呼ばない。テストは init に渡された関数を取り出して呼ぶ

// 環境変数は OS から来る値なので境界。端末の .env.local やシェルに DSN があっても、テストでは Sentry を起動しない
delete process.env.EXPO_PUBLIC_SENTRY_DSN;

jest.mock('@sentry/react-native', () => ({
  init: jest.fn(),
  captureException: jest.fn(),
  captureMessage: jest.fn(),
  addBreadcrumb: jest.fn(),
  setUser: jest.fn(),
  setTag: jest.fn(),
  setExtra: jest.fn(),
  // 受け取った設定を持つ印を返す（テストは init の integrations の戻り値にこれが入っていることを見る）
  breadcrumbsIntegration: jest.fn((options) => ({ name: 'Breadcrumbs', mockOptions: options })),
}));
