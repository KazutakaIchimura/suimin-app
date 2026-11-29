const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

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
  config.resolver.resolveRequest = (context, moduleName, platform) => {
    if (fakes[moduleName]) {
      return {
        type: 'sourceFile',
        filePath: path.join(__dirname, 'tools/expo-go-preview', fakes[moduleName]),
      };
    }
    return context.resolveRequest(context, moduleName, platform);
  };
}

module.exports = config;
