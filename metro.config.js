const path = require('path');
const { getSentryExpoConfig } = require('@sentry/react-native/metro');

// Expo の既定の設定に、Sentry の設定（スタックを元のコードの位置に戻す Debug ID、iOS・Android で使わない部品を空にする
// resolveRequest）を足したもの（設計書 docs/features/05_error-monitoring.md の 3.4）
const config = getSentryExpoConfig(__dirname);

// drizzle-kit が生成するマイグレーション（.sql）を読み込めるようにする
config.resolver.sourceExts.push('sql');

// E2E のシードアプリは別の Expo プロジェクトなので、本体のバンドルの対象にしない
config.resolver.blockList = [/tests\/e2e\/seed\/seeder-app\/.*/];

// Expo Go の画面確認モード（tools/expo-go-preview/README.md）。
// `EXPO_GO_PREVIEW=1` を付けて起動したときだけ、Expo Go に入っていないネイティブのライブラリを偽物に差し替える。
// 付けなければ何も変えない（開発ビルド・本番のバンドルには入らない）
if (process.env.EXPO_GO_PREVIEW === '1') {
  const fakes = {
    '@kingstinct/react-native-healthkit': 'fake-healthkit.ts',
    'react-native-health-connect': 'fake-health-connect.ts',
    'react-native-alarm-scheduler': 'fake-alarm-scheduler.ts',
  };
  // 前に設定されていた resolveRequest（Sentry が iOS・Android で使わない部品を空にするもの）を消さず、呼び継ぐ。
  // 引数はそのまますべて渡す（Sentry の resolver は4つ目の引数も使う）
  const previousResolveRequest = config.resolver.resolveRequest;
  config.resolver.resolveRequest = (context, moduleName, ...rest) => {
    if (fakes[moduleName]) {
      return {
        type: 'sourceFile',
        filePath: path.join(__dirname, 'tools/expo-go-preview', fakes[moduleName]),
      };
    }
    return previousResolveRequest
      ? previousResolveRequest(context, moduleName, ...rest)
      : context.resolveRequest(context, moduleName, ...rest);
  };
}

module.exports = config;
