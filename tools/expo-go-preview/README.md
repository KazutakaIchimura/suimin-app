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

## エラー監視（Sentry）を確かめる

設計書 `docs/features/05_error-monitoring.md` の 3.7 のうち、Expo Go で確かめられるもの。結果は同じ設計書の「レビュー記録」に TODO として残す。

1. `.env.local` に `EXPO_PUBLIC_SENTRY_DSN=<DSN>` を書く（コミットしない。`.env.example` を参照）。書いていなければ Sentry は起動しない
2. わざとエラーを起こす変更を一時的に足す（**コミットしない**。確かめたら `git checkout` で戻す）。例：
   - 未処理の例外：どこかのボタンの処理の先頭に `throw new Error('sentry check 2026-11-25T23:10:00.000Z 1764107400000')`
   - `logger.error`：同じところで `logger.error('preview.check', { count: 1, note: '23:10', err: new Error('sentry check 23:10') })`
3. `npm run preview:go` で開き、その操作をする
4. Sentry（組織 `ffda9e6b919a`・プロジェクト `react-native`）の Issues に、environment `expo-go` で届くかを見る。届いたら次を目で確かめる
   - 文言の日時・時刻・長い数字が `[date]`・`[number]` になっている
   - パンくずは分類 `log` だけで、文言・値が伏せてある。タップ・画面の移動・console のパンくずがない
   - 端末名（Device の Name）・IP アドレス・ユーザーがない
   - Releases にセッションの数が出ていない
- Expo Go で Sentry が動くかはドキュメントに書かれていない。届かなければ、そのことをレビュー記録に残す（ネイティブのクラッシュ・ソースマップは開発ビルド・リリースビルドで確かめる）
