// 設計書 05 のテストリスト（T078）：Jest の準備（tests/setup/error-report-mocks.js）で DSN の環境変数を消しているので、
// 起動の1行を読み込んでも Sentry は起動しない。
// DSN のない環境（CI など）では必ず通り、何も守らない。DSN を設定したシェルで `--no-cache` を付けて走らせたときにだけ、
// Babel の変換が環境変数を値へ置き換えていない（消す準備が効いている）ことを確かめられる（T079）
type SentryMock = Record<'init', jest.Mock>;

describe('error-report-init', () => {
  // T078
  it('Jest では、起動の1行を読み込んでも init が呼ばれない', () => {
    let sentry!: SentryMock;
    jest.isolateModules(() => {
      sentry = jest.requireMock('@sentry/react-native');
      jest.requireActual('@/lib/error-report-init');
    });
    expect(sentry.init).not.toHaveBeenCalled();
  });
});
