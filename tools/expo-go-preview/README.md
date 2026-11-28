# Expo Go の画面確認モード

iPhone の Expo Go（App Store 版、SDK 58）で、アプリの画面だけを確かめるための仕組み。
このアプリはヘルスケア（HealthKit・ヘルスコネクト）とアラーム（react-native-alarm-scheduler）のネイティブのライブラリを使うので、そのままでは Expo Go で開けない。
`EXPO_GO_PREVIEW=1` を付けて開発サーバーを起動したときだけ、`metro.config.js` がこの3つを、このフォルダの偽物に差し替える。

- `src/` は何も変えない。付けずに起動したとき（開発ビルド・本番のバンドル）は、偽物は入らない
- 見本の睡眠：直近20日、毎晩 23:00 ごろ就寝、覚醒10分ほどのあと浅い・深い・レムを繰り返す（`fake-healthkit.ts`）。実績に切り替わった使う値が出る
- アラーム：予約・解除の表示は動くが、鳴らない（`fake-alarm-scheduler.ts`。アプリを閉じると消える）。スヌーズ・許可の案内は確かめられない
- 時刻ピッカー・DB（expo-sqlite）・グラフ（Skia）は Expo Go に入っている本物を使う

## 使い方

```sh
# 1度だけ：トンネル（開発コンテナから iPhone につなぐ）の部品と、Expo のアカウントでのログイン
npm i -g @expo/ngrok
npx expo login

# 起動（トンネル越しに Expo Go で開く）
npm run preview:go
```

- iPhone の Expo Go に、上と同じ Expo のアカウントでログインしておくと、Expo Go の画面に開発サーバーが出る（または表示された QR コードをカメラで読む）
- 画面の構成は実機で触って直す前提（設計書 `docs/features/03_smart-alarm.md`）。気づいたことは PR のコメントへ
- Expo Go で開けないときは、`npx expo install --check` で版のずれを確かめる（Expo Go に入っている版と合わないと開けない）
