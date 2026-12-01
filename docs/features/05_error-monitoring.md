# エラー監視（Sentry）

## 1. 概要
- アプリで起きたエラーを Sentry（外部のエラー監視サービス）へ送り、端末を手元に持っていなくても失敗の種類・場所・前後の出来事を調べられるようにする
- 送るのは次の3つ
  - 未処理の例外（JS）
  - ネイティブのクラッシュ
  - `logger.error` で記録した失敗（ヘルスケア・アラーム・DB の失敗の多くは画面で受け止めて「失敗しました」と出すため、未処理の例外にならない）
- 睡眠データ（就寝・起床時刻、睡眠ステージなど）は送らない。エラーの文言・エラーの持つ値・パンくず（エラーの前の出来事の記録）・追加の情報は、端末の中で伏せてから送る（伏せる範囲は 3.2・3.3）
- 送り先が設定されていない（DSN がない）ときは Sentry を起動せず、今までどおり端末のログだけを出す

## 2. 背景
- CLAUDE.md の「外部サービス連携（要対応）」：Sentry MCP サーバーを接続し、`sentry-debug-issue` スキルで失敗を調べられるようにする。その前提として、アプリへの SDK の組み込みが要る
- 要件定義書の非機能要件は「データは端末内にのみ保存し、外部サーバーへ送信しない」で、Sentry の導入と矛盾していた
  - 2026-12-01 人間の判断で要件を改める：睡眠データは外部へ送らない。エラー情報（種類・場所・伏せた文言・件数などの要約）だけはエラー監視サービスへ送る
  - `docs/requirement.md` の非機能要件をこの設計書と一緒に直す（3.6）
- 01〜04 の機能は、E2E・実機での確認が済んでいない。実機で使い始めたときに、起きた失敗を手元で再現しなくても調べられるようにしておく

## 3. 詳細設計

### 3.1 人間が決めたこと（2026-12-01、選択肢と長所・短所を示して質問した）
| 項目 | 決めたこと | 選ばなかった案 |
| --- | --- | --- |
| 要件との矛盾 | 要件を改め、エラー情報の要約だけ送る | Sentry をやめる／実機ビルドができるまで保留 |
| 送る環境 | Expo Go（画面確認モード）・開発ビルド・リリースのすべて。`environment` で区別する（名前は 3.2） | リリースビルドだけ |
| 送る範囲 | 未処理の例外＋ネイティブのクラッシュ＋`logger.error` | 未処理の例外とクラッシュだけ |
| エラーの文言 | 伏せて送る | 文言を送らない（種類・スタック・処理の名前だけ） |
| アカウント | 既存の Sentry の組織（slug `ffda9e6b919a`、US リージョン）に React Native のプロジェクト（slug `react-native`）を作る（人間が作成済み） | 新規作成 |
| セッション | 送らない（`enableAutoSessionTracking: false`。自分で提案し人間が了承） | 送る（クラッシュしなかった割合が分かる） |
| 端末の情報 | SDK の既定で送り、端末名（iOS の「〇〇の iPhone」など）だけ消す。要件の文言を「端末とアプリの情報（機種・OS・言語・タイムゾーンなど）」に広げる | OS・機種・アプリの版だけ残す |
| 送った時刻 | 許す。イベント・パンくずの時刻は送った事実に付くもので、睡眠データそのものではないと扱う（アラームの後の処理のエラーの時刻は起床時刻に近いことを承知のうえ） | アラームの処理のエラーは送らない |
| ネイティブ側のパンくずが届いていたとき | 実機の確認（3.7）で見つけたら、止める設定を足す修正をこの設計書の修正履歴に残して行う。止められなければ改めて相談する。ネイティブのクラッシュに端末名が届いていたときも同じ扱いにする（`beforeSend` を通らず消せないため。自分で決めた） | 前もってネイティブの送信を止める（`enableNative: false`） |

設計の初版で自分で決め、2026-12-01 人間が了承したこと：パンくずは `logger` のものだけ・文言の伏せ方・`Sentry.wrap` を使わない・Sentry を呼ぶのは `src/lib/error-report.ts` だけ・送る処理の失敗は記録も伝播もしない・`_layout.tsx` は import 1行で起動・要件とルールの変更を同じブランチで・DSN がなければ起動しない。

### 3.2 用語と業務ルール
- **DSN**：Sentry の送り先を表す URL。Sentry の仕様上、アプリに埋め込む公開の値で、秘密値ではない
- **environment**：どの実行環境から送ったか
  - `expo-go`：Expo Go（画面確認モード）。EAS のビルドの「preview」（プロファイル・環境）と取り違えないよう、`preview` という名前は使わない。EAS の preview でビルドしたものはリリースビルドなので `production` で届く
  - `development`：開発ビルド（`__DEV__` が真）
  - `production`：リリースビルド
- **パンくず（breadcrumb）**：エラーの前に起きた出来事の記録。エラーと一緒に送られる

#### 送るもの・送らないもの
| 種類 | 扱い | 理由 |
| --- | --- | --- |
| エラーの種類（`TypeError` など）・スタック | 送る | 原因を調べるのに要る。コードの場所だけで睡眠データを含まない |
| エラーの文言 | 伏せて送る（下記） | Drizzle の失敗の文言は、失敗した SQL と値（`params: ...`＝睡眠の時刻）を含む |
| エラーが持つほかの値（`DrizzleQueryError` の `params`・`query`、03 の `CancelAfterScheduleError` の `at` など） | 送らない | 睡眠の時刻・アラームの時刻を持つ。送る前に、種類・文言・スタック・原因（`cause`）だけの新しいエラーに作り直す（下記） |
| `logger` の処理の名前（`name`）と要約（件数・ID・所要時間など） | 送る（文字列の値は伏せる） | `src/lib/logger.ts` の `mask` が文字列・数値・真偽値以外を `[omitted]` にしている。睡眠データを渡さないのは今までどおり呼ぶ側の決まり（logging.md）。`mask` は文字列を素通しするため、文字列の値にも文言と同じ伏せ方をかける（二重の守り）。パンくずは足す時点で伏せる（ネイティブを有効にすると、JS で足したパンくずはネイティブ側へ写り、`beforeSend` を通らないネイティブのクラッシュにも付くため。3.3） |
| 追加の情報（`extra`）のうち `logger` 以外が入れたもの（Error でない値を投げたときに SDK が入れる中身など） | 伏せる | 未処理の例外・未処理の Promise の失敗は `logger` を通らず、元の値のまま SDK に渡る。Error でない値（睡眠データのオブジェクトなど）を投げると、その中身が追加の情報に入りうる（3.3） |
| 端末の情報（機種・OS の版・言語・タイムゾーン・画面・メモリなど。SDK の既定の `contexts`）・アプリの版 | 送る（SDK の既定）。ただし端末名（`contexts.device.name`）は消す | 端末ごとの不具合を切り分けるのに要る。睡眠データを含まない。端末名は持ち主の名前が入りうる（人間の判断） |
| イベント・パンくずの時刻 | 送る（伏せられない） | 人間の判断（3.1）。睡眠データそのものではない |
| IP アドレス・ユーザーの情報 | 送らない（`sendDefaultPii: false`、`beforeSend` で `user`・`request` を消し、`user` は `{ ip_address: '0.0.0.0' }` だけにする（下の位置の行）） | 要らない。アカウントのないアプリで、ユーザーの ID も持たない |
| 接続元 IP から Sentry のサーバーが出す位置（`user.geo` の国・都市） | 送らない。送るイベントの `user` を `{ ip_address: '0.0.0.0' }` にする（`beforeSend` の最後に `error-report.ts` が付ける）。ネイティブのクラッシュにも効かせるため、起動時に `Sentry.setUser({ ip_address: '0.0.0.0' })` を1回呼んでスコープに置く。あわせて Sentry のプロジェクト設定「Prevent Storing of IP Addresses」をオンにする（`0.0.0.0` も保存しない） | 実機の確認（3.7）で、IP は保存されていないのに国・都市が付いていると分かった。要らない（人間の判断、2026-12-01）。`user`（`ip_address`）がないと、JavaScript の系統は互換のため「接続元から推定する」扱いになり、位置が付く（ドキュメント）。実測（2026-12-01、Expo Go）：プロジェクト設定だけでは止まらない、`ip_address: null` でも止まらない、`'0.0.0.0'` で止まる（React Native のドキュメントが勧める形） |
| セッション（起動のたびの利用状況。release health） | 送らない（`enableAutoSessionTracking: false`） | エラーが起きなくても起動のたびに送られ、改めた要件の「エラーが起きたときに送る情報」に入らない。クラッシュしなかった割合は今回要らない（人間が了承） |
| console のパンくず | 送らない | ライブラリの警告など、中身を制御できない文字列が入る。`logger` のパンくずは別に足す（下記） |
| タップのパンくず | 送らない | 押した部品のラベルが入りうる。一覧のラベルには睡眠の時刻（例「就寝 23:10」）が入る |
| 通信（xhr・fetch）のパンくず | 送らない | このアプリは外部と通信しない。Sentry 自身の送信のパンくずも要らない |
| 画面の移動・アプリの状態（前面・背面）・端末の出来事のパンくず | 送らない | URL に起床日（`/sleep/2026-11-25`）が入る。起床日だけでは睡眠データではないが、記録がある日を示すため送らない。ほかは調べるのに要らない |
| 画面の録画（Session Replay）・スクリーンショット・画面の構造 | 送らない（無効） | 画面に睡眠データが出ている |
| 性能計測（tracing・profiling）・Sentry のログ機能（`enableLogs`） | 使わない（無効） | 今回の目的（失敗を調べる）に要らない。送るデータを増やさない |

#### エラーの文言を伏せる決まり（純粋関数）
- 実装時に確かめた事実（2026-12-01、drizzle-orm 0.45）：このアプリの DB の呼び出し（expo-sqlite・テストの better-sqlite3 の同期の `.run()` など）では、Drizzle はエラーを `DrizzleQueryError` で包まず、SQLite のエラー（`CHECK constraint failed: ...` など。SQL の値を含まない）をそのまま投げる。`DrizzleQueryError`（文言に `params:` を含む）で包むのは非同期・キャッシュの経路（`sqlite-core/session.js` の `queryWithCache`）だけ。根拠は Drizzle のソース（`expo-sqlite/session.js`・`better-sqlite3/session.js` は `queryWithCache` を使わない）と、better-sqlite3 での実測（T080）。expo-sqlite のエラーの文言そのものは実機で確かめる（3.7）。下の `params:` の決まりと作り直しは、その経路や今後の変更（ライブラリの更新・別の呼び出し方）に備える守りとして残す
次の順に置き換える。1つの文言のどこに出ても、何回出ても置き換える。
1. `params:` から後ろをすべて削り、`params: [omitted]` にする（Drizzle の「Failed query: ... params: ...」）
2. 日付・時刻らしき部分を `[date]` に置き換える
   - ISO 形式の日時・日付（例 `2026-11-25T23:10:00.000Z`、`2026-11-25T23:10:00+09:00`、`2026-11-25T23:10`、`2026-11-25`）。秒・ミリ秒・`Z`・時差（`+09:00`）まで含めて1つの `[date]` にする
   - `/` 区切りの日付（例 `2026/11/25`、`2026/1/5`）と、年のない月日（例 `11/25`、`1/5`。数字1〜2桁の `/` 区切り）
   - 年のない月日・時刻は、前後が数字でないときだけ当てる（`12/345`・`123:45` のように片側が3桁以上の数字の一部は伏せない。`1[date]5` のような途中の置き換えを作らない）
   - 時刻 `H:MM`・`HH:MM`・`HH:MM:SS`（例 `7:05`、`23:10`、`23:10:05`）。時・分の範囲（`24:00`・`99:99`）は見ない。当てすぎても調べる手がかりが少し減るだけで、伏せ漏れより安全なため
   - `/` 区切りの月日の後ろに4桁の年が続く形（`11/25/2026`。英語の `toLocaleString` の形）は、年まで1つの `[date]` にする。年が4桁でないときは月日だけを伏せる（`11/25/20261` → `[date]/20261`。自分で決めた）
   - 英語の月名の日付（`Date.prototype.toString()`・`toDateString()`・`toUTCString()` の形）：`Nov 25`・`Nov 25 2026`・`Nov 25, 2026`・`25 Nov 2026`。前に曜日（`Wed`・`Wed,`・`Wednesday`）があれば曜日ごと1つの `[date]` にする。月名は英語の略称（`Jan`〜`Dec`、`Sept`）と正式名（`November` など）で、大文字始まり。単語の一部（`Decimal`・`Mayday`・`xMay`）は当てない（前後が英数字のときは当てない）。日は1〜2桁、年は4桁で、日の前後が数字のときは当てない（`Nov 123`・`125 Nov 2026` は伏せない）。年が4桁でない（後ろに数字が続く）ときは年を含めず月日だけ伏せる（`Nov 25 20261` → `[date] 20261`）。日が先で年のない形（`25 Nov`）も伏せる。すべて大文字（`NOV 25`）は伏せない（日付の関数はこの形を作らないため。自分で決めた）。日のない形（`Nov 2026`）は伏せない（特定の夜を示さないため。自分で決めた）。時刻の部分は下の時刻の決まりで伏せる（例 `Wed Nov 25 2026 23:10:00 GMT+0900 (Japan Standard Time)` → `[date] [date] GMT+0900 (Japan Standard Time)`）
   - 日本語の日付・時刻・長さ：`2026年11月25日`・`11月25日`、`23時10分`・`23時`、`7時間32分`・`7時間`・`32分` を `[date]` にする（睡眠の時刻・睡眠時間の書き方）。`年` は4桁、`月`・`日`・`時` は1〜2桁で、前が数字のときは当てない（`123時`・`123月5日`・`11月123日` は伏せない）。`年` が4桁でないときは月日だけを伏せる（`26年11月25日` → `26年[date]`。自分で決めた）。`時間`・`分` は長さなので桁数を問わず伏せる（`123分` も伏せる）。当てすぎ（`5分おき` の `5分` など）は許す（自分で決めた）
3. 10桁以上の数字の並びを `[number]` に置き換える（エポックミリ秒・秒の時刻）
- 9桁以下の数字は残す（例「Unknown Health Connect SDK status: 3」の `3`）
- 当てすぎは許す：requestId（UUID）の中の数字の並び・`H:MM` に見える部分なども伏せうる。調べる手がかりが少し減るだけで、伏せ漏れより安全なため
- 文言が文字列でない・空のときは、そのまま返す（何も足さない）
- 伏せる途中の例外の扱いは、呼ぶ側（`scrubEvent`・`toSendableError`・パンくずの伏せ方）で決める（`scrubMessage` は文字列に正規表現をかけるだけで、例外の経路を持たない）

#### 送るエラーの作り直し（純粋関数）
- `logger.error` から送るエラーは、そのまま渡さず、次の値だけを写した新しい `Error` に作り直す
  - `name`（種類）・`message`（文言。伏せる前の値。伏せるのは `beforeSend`）
  - `stack`：1行ずつ見て、スタックの行（先頭の空白を除いて `at ` で始まり、`(<場所>:<行>:<列>)` で終わる行か、`at <場所>:<行>:<列>` だけの行。`<場所>` は `/` か `.` を含む（`index.bundle`・`/path/file.js`・`http://...`）。`at 07:30:00`・`at 2026-11-25T23:10:00` のように場所が `/`・`.` を含まない行はスタックの行とみなさない）はそのまま写し、それ以外の行（Hermes のスタックの1行目の `<種類>: <文言>` と、文言が改行を含むときの続きの行。文言に `params:` が入りうる）には文言と同じ伏せ方をかける。スタックの行を伏せないのは、行:列 の `12:34` を時刻として伏せてしまわないため
  - 文言の続きの行がたまたまスタックの行の形（`at ... :12:34)`）になっていると伏せ漏れになる。このアプリの文言にこの形はないので許す
  - `cause` があれば、同じ作り直しを3段まで行って付ける（Drizzle の `DrizzleQueryError` の原因＝SQLite の「NOT NULL constraint failed」などは調べる手がかりになる）。4段目からは付けない
- 作り直すのは Error の形のもの（`logger` と同じく、`name` と `message` がどちらも文字列）。それ以外（文字列・数値・ただのオブジェクト・`null`）は、中身を写さず `name`（`logger` の処理の名前）を文言にした `Error` を作る
  - 理由：`captureException` は、渡したエラーのほかの値や、Error でないオブジェクトの中身を送りうる。作り直せば、送られるのは上の値だけになる
- 元のエラーが `stack` を持たないとき、および Error でない値から作ったとき（`fallbackName` の `Error`）は、`stack` を消す（`new Error()` が自動で持つ、送る処理の中を指すスタックを送らない。原因の場所と取り違えないため）
- `stack` は代入ではなく、自分のキーとして定義する（`Object.defineProperty`）。消すときは `delete` のあと、まだ値が読めれば `undefined` を自分のキーとして定義する（Hermes では `stack` を `Error.prototype` のアクセサで出している可能性があり、そのとき `delete` が効かず、代入が例外になりうるため。Jest（Node）では見分けられないので 3.7 で確かめる）
- 作り直す途中で例外が起きたとき（`name`・`message`・`stack`・`cause` を読むと例外を投げる値・Proxy など）は、例外を投げず、`fallbackName` を文言にした `Error` を返す（中身を写さない）
- Sentry の `extraErrorDataIntegration`（エラーのほかの値を集める）は足さない（React Native の既定の一覧にない。ドキュメントで確認）

#### `logger` から送る決まり
- `logger.error(name, fields)`：
  - 端末のログに出すのは今までどおり（出力の形は変えない）
  - `fields.err` が `undefined` でも `null` でもなければ、作り直したエラー（上記）を「処理済みのエラー」として送る
  - `fields.err` がない・`undefined`・`null` のときは、`name` を文言にしたメッセージとして送る（例：`smartAlarm.processHandoff` の `opened: false`）
  - どちらも、`name` をタグ（`log.name`）に、`err` 以外の要約（`logger` の `mask` を通したもの）を追加の情報に付ける
- `logger.info` / `logger.warn`：Sentry へは送らず、パンくず（分類 `log`、`name` と `mask` を通した要約）として足すだけ。後で起きたエラーと一緒に送られる。パンくずのレベルは `info` → `info`、`warn` → `warning`（Sentry のレベル名）
- 同じエラーを `logger.error` で記録して投げ直し、それが未処理の例外にもなったときは、SDK の重複除去（`dedupeIntegration`、既定で有効）に任せる（作り直したエラーとは別物になるので、2件になることがある。許す）
- 送る先（下記の「送り先」）が例外を投げても、`logger` は例外を投げない（呼び出し元の元のエラーを別のエラーに置き換えないため。今の `format` と同じ）
- 送り先へ渡す要約を作る途中で例外が起きたとき（`fields` の値を読むと例外を投げるなど）は、要約を `{ logFailed: true }` にして送る（`error` ならエラー・メッセージは送る。`info`・`warn` ならパンくずを足す。端末のログの `logFailed` と同じ考え方）
- `fields.err` そのものを読むと例外を投げるときは、エラーを取り出せないので、送り先の `message` に `name` と `{ logFailed: true }` を渡す
- 送り先が登録されていない（DSN がない・テスト）ときは、送る処理は何もしない

#### 送り先の登録（`logger` を Sentry から切り離す）
- `logger.ts` は Sentry を import しない。代わりに「送り先」（`error`・`message`・`breadcrumb` の3つの関数を持つもの）を1つ登録できるようにする（`setLogReporter(reporter)`）。登録がなければ送らない
- 起動の部品（`error-report-start.ts`）が、Sentry を起動できたときだけ `error-report.ts` の関数を送り先として登録する
- 理由：サービス層は `logger` を import している。`logger` が Sentry（中で `react-native` を読む）を直接 import すると、サービス層が間接に `react-native` に依存する（architecture.md「サービス層・リポジトリ層は `react-native` を import しない」の趣旨に反する）。登録の形なら `logger` は今までどおり React・React Native に依存しない

#### 起動
- Sentry は、DSN（環境変数 `EXPO_PUBLIC_SENTRY_DSN`）があるときだけ起動する。前後の空白を除くと空になるときも起動しない（`.env.local` の書き損じで、起動したことになるのに何も届かない状態を作らない）。`init` には前後の空白を除いた値を渡す。ないときは `Sentry.init` を呼ばない（`enabled: false` でも負荷が残るとドキュメントにあるため）
- 起動はアプリの最初の描画より前（`src/app/_layout.tsx` の読み込み時）に1回だけ行う。`startErrorReport` が2回呼ばれたときは、1回目に起動できた（`initErrorReport` が真を返した）なら2回目以降は何もしない（Sentry を起動し直さない）。1回目に起動しなかったときは、2回目も同じ決まりで起動を試みる（実際の呼び出しは1回だけ）
- `init` が途中まで進んで（グローバルの受け口を入れてから）例外を投げると、次の試みで二重に起動しうる。実際の呼び出しは `error-report-init.ts` の1回だけなので起きない前提とする。`startErrorReport` を2か所以上から呼ぶようにするなら見直す
- `release`・`dist` は SDK・設定プラグインの既定に任せる（EAS Build で自動で付く）

### 3.3 Sentry の設定（`Sentry.init` に渡すもの）
名前と既定値は Sentry のドキュメント（React Native の Options・Default Integrations・Filtering、2026-12-01 確認）による。

| 設定 | 値 | 理由 |
| --- | --- | --- |
| `dsn` | `EXPO_PUBLIC_SENTRY_DSN` | 3.2「起動」 |
| `environment` | `expo-go` / `development` / `production`（3.2） | 環境を区別する（人間の判断） |
| `sendDefaultPii` | `false`（既定） | IP アドレス・ユーザーの情報を送らない |
| `integrations` | 既定の一覧から名前が `Breadcrumbs` のものを外し、`Sentry.breadcrumbsIntegration({ console: false, xhr: false, fetch: false, sentry: false })` を足す（関数で既定の一覧を受け取って返す形） | console・通信のパンくずを送らない（React Native の `breadcrumbsIntegration` のキーは `console`・`fetch`・`xhr`・`sentry`） |
| `enableAutoBreadcrumbTracking`・`enableNetworkBreadcrumbs`（iOS） | `false` | ネイティブ側の端末の出来事・通信のパンくずを送らない |
| `enableNetworkEventBreadcrumbs`・`enableActivityLifecycleBreadcrumbs`・`enableAppLifecycleBreadcrumbs`・`enableSystemEventBreadcrumbs`・`enableAppComponentBreadcrumbs`（Android） | `false` | 同上。iOS・Android のこれらの設定は React Native の Options のページに載っている（JS の `init` に渡す設定として）。効いているかは 3.7 で確かめる |
| `beforeBreadcrumb` | 分類が `log`（`logger` が足したもの）以外は捨て、`log` は `message`・`data` を伏せて返す（`filterBreadcrumb`） | 上の設定の取りこぼしを防ぐ二重の守り。ネイティブ側のパンくずに効くかはドキュメントに記載なし。伏せて返したものがネイティブ側へ写る。伏せる処理が例外を投げたら `null` を返して捨てる |
| `beforeSend` | 文言・追加の情報・パンくずの値を伏せる。分類 `log` 以外のパンくずを消す。`user`・`request` を消す（下記）。伏せたあと、`error-report.ts` が `user: { ip_address: '0.0.0.0' }` を付けて返す（3.2 の位置の行。`scrubEvent` は Sentry の仕様に依存しない純粋関数のまま） | 送る前に端末の中で伏せる。ネイティブ側のタップ・画面の移動のパンくずを止める設定名がドキュメントにないため、ここで消す。伏せる処理が例外を投げたら `null` を返して送らない（SDK は `beforeSend` が例外を投げると、その理由を `beforeSend` を通らない別のイベントとして送り、端末名などが伏せずに届くため。`@sentry/core` の `client.js` の `_processEvent`） |
| `enableAutoSessionTracking` | `false` | 3.2 の表（セッションを送らない） |
| `attachScreenshot` / `attachViewHierarchy` | `false` を明示して渡す（既定も `false`） | 画面に睡眠データが出ている。既定が変わっても送らないよう明示する |
| `tracesSampleRate` / `profilesSampleRate` / `replaysSessionSampleRate` / `replaysOnErrorSampleRate` | 指定しない（無効） | 3.2 |
| `enableLogs` | `false` を明示して渡す | 3.2 |

`beforeSend` で行うこと（`scrubEvent`）：
- 文言：`event.message`・`event.exception.values[].value`（エラーの文言。原因のエラーも `values` に並ぶ）・パンくずの `message` を伏せる。文字列でない値は `[omitted]` にする。キーがない（値が `undefined`）ときは足さない（`filterBreadcrumb` も同じ扱い）
- パンくず：`event.breadcrumbs` のうち分類が `log` でないものを消す。残したものは `message` を伏せ、`data` の値を下の「値の伏せ方」で伏せる
- 追加の情報：`event.extra` の値を「値の伏せ方」で伏せる（SDK が Error でない値の中身を入れたもの（`__serialized__` など）は、オブジェクトなので `[omitted]` になる）
- `event.user`・`event.request` を消す
- 値の伏せ方：文字列は文言と同じ伏せ方。数値は、絶対値が `1e9` 以上（整数部が10桁以上。エポック秒・ミリ秒の時刻。`Infinity` も含む）なら `[number]`、それ以外の数値（`NaN` を含む）・真偽値・`null` はそのまま（文言の10桁以上の数字と同じ扱いにそろえる）。それ以外（オブジェクト・配列など）は `[omitted]`。値が `undefined`（キーがない）ものはそのまま（`[omitted]` を足さない）。パンくずの `data`・イベントの `extra` そのものが、ふつうのオブジェクトでない（文字列・数値・`null`・配列など）ときは、全体を `[omitted]` にする（中身の形が分からないため。配列の要素に時刻が入りうる）。`data`・`extra` のキーがない・値が `undefined` のときはそのまま（足さない・`[omitted]` にしない）
- 形の違う項目：`exception`・`contexts`・`contexts.device` がふつうのオブジェクトでない、`exception.values`・`breadcrumbs` が配列でないときは、その項目を `[omitted]` にする（中身の形が分からないので伏せずに残さない。`extra`・`data` と同じ扱い）。値が `undefined` のときはそのまま。`exception.values` の要素がふつうのオブジェクトでなければ、その要素を `[omitted]` にする。`breadcrumbs` の要素がふつうのオブジェクトでなければ消す。SDK はふつうこの形を渡さないが、伏せずに残す経路をなくす
- `scrubEvent`・`filterBreadcrumb`・`scrubValues` は受け取ったものを書き換えず、新しいオブジェクトを返す（純粋関数。同じイベントを2回通しても結果が変わらないようにする）
- 伏せる項目以外（パンくずの `level`・`timestamp`、イベントの `level`・`timestamp`・`tags`・ほかの `contexts` など）はそのまま写す
- 伏せる途中で例外が起きた項目は `[omitted]` にする（伏せずに残さない）
- 「ふつうのオブジェクト」は、`null` でも配列でもないオブジェクト（`Date`・クラスのインスタンス・`Object.create(null)` を含む）。写すのは自分のキーだけ（`Date` は自分のキーを持たないので `{}` になる）（自分で決めた）
- `scrubEvent` の中で、パンくずの要素の `category` を読むと例外を投げるときは、項目単位の例外として `breadcrumbs` 全体を `[omitted]` にする（自分で決めた）
- 受け取ったものそのものを読めないときは例外を投げる：`scrubEvent` はイベントのキーの一覧を取ると例外を投げるとき、`filterBreadcrumb` は渡したパンくずの `category` を読むと例外を投げるとき（`scrubEvent` の中のパンくずの要素は上のとおり項目単位で `[omitted]`）。そのとき `beforeSend`・`beforeBreadcrumb` は `null` を返す（上の表。自分で決めた）
- `contexts.device.name`（端末名）を消す。ほかの `contexts`（端末・アプリの情報。SDK が作る）とタグ（`log.name` などの処理の名前）は伏せない

ネイティブのクラッシュは `beforeSend` を通らない（ドキュメント）。そのため、ネイティブのクラッシュに付きうるものは、送る前ではなく作る時点で伏せる：`logger` のパンくずは足す時点で伏せ（`addLogBreadcrumb`・`beforeBreadcrumb`）、タグ・追加の情報はスコープに置かず1回の送信だけに付ける（3.4 の `reportError`・`reportMessage`）。ネイティブのクラッシュの文言はライブラリ・OS が作るもので、睡眠データが入る経路はない（JS の値を文言に入れて落とすコードはない）と判断する（自分で決めた）。ただしネイティブのクラッシュに付くパンくずは `beforeSend` で消せないため、上のネイティブ側の設定で止まっているかを実機で確かめる（3.7）。

`Sentry.wrap(RootLayout)` は使わない。
- `wrap` はタップの記録（`TouchEventBoundary`）を足し、押した部品のラベルを送るため
- 未処理の例外は `wrap` なしでも、SDK の既定の `reactNativeErrorHandlersIntegration` が受ける
- 描画中のエラーは、React Native の全体のエラーの受け口に届く（実機で確認：3.7）

### 3.4 ファイル構成と責務

#### 設定・依存
- `package.json`：`npx expo install @sentry/react-native` で追加する。このとき `app.json` の `plugins` に `@sentry/react-native` が自動で足されることがある（ドキュメント）。足されたら、手順1で下の形（`@sentry/react-native/expo` と組織・プロジェクトの設定）に直す
- `app.json`：`plugins` に `["@sentry/react-native/expo", { "url": "https://sentry.io/", "organization": "ffda9e6b919a", "project": "react-native" }]` を足す（slug は秘密値ではない）
- `metro.config.js`：`getDefaultConfig` を `@sentry/react-native/metro` の `getSentryExpoConfig(__dirname)` に置き換える（スタックを元のコードの位置に戻す Debug ID を付けるため）。sql の読み込み・blockList は今のまま残す
  - `getSentryExpoConfig` は自分の `resolver.resolveRequest` を設定する（`@sentry/react-native` 8.28.1 のソースで確認。オプションなしでいつも効くのは、`@sentry/core` の中のサーバー専用部品（`mcp-server`・`integrations/http` など）を iOS・Android で空のモジュールに解決するもの。画面の録画・意見の送信の部品を空にするのは `includeWebReplay: false`・`includeWebFeedback: false` を渡したときだけで、今回は渡さない（使わない部品がバンドルに入るだけで、起動しないので送らない））。画面確認モードの差し替えは、今は `context.resolveRequest` だけを呼んでいるので、Sentry の `resolveRequest` を消してしまう。差し替えは「前に設定されていた `resolveRequest` があればそれを、なければ `context.resolveRequest` を呼ぶ」形に直す。前の `resolveRequest` には受け取った引数をそのまますべて渡す（Sentry の resolver は4つ目の引数 `oldMetroModuleName` も使うため）
- `.env.example`（新規・コミットする）：`EXPO_PUBLIC_SENTRY_DSN=` の行と、値は `.env.local` に書くことの説明
- 人間がする設定（コードの外）：
  - Sentry のプロジェクト作成（済み）
  - 手元：`.env.local` に `EXPO_PUBLIC_SENTRY_DSN=...`（済み。`.gitignore` の `.env.*` で除外済み）
  - EAS：`EXPO_PUBLIC_SENTRY_DSN`（公開の値なので `plaintext`）と `SENTRY_AUTH_TOKEN`（ソースマップの送信用、秘密値なので `sensitive`）を `eas env:create` で各環境に設定する

#### 共通処理（`src/lib/`）
エラー監視はどの機能にも属さない基盤なので `src/lib/` に置く。`@sentry/react-native` を import するのは `error-report.ts` だけにする（アラームのライブラリと同じく、差し替えられるようにする）。

| ファイル | 責務 |
| --- | --- |
| `src/lib/error-report-scrub.ts`（新規） | 送る前に伏せる純粋関数：`scrubMessage(text)`（3.2 の決まり）、`toSendableError(err, fallbackName)`（3.2 の作り直し）、`scrubEvent(event)`（3.3）、`filterBreadcrumb(breadcrumb)`（分類 `log` だけ残し、`message`・`data` を伏せて返す。ほかは `null`）、`scrubValues(record)`（追加の情報・パンくずの `data` の値の伏せ方。3.3）。Sentry の型に依存せず、使う項目だけの型を自分で持つ |
| `src/lib/error-report.ts`（新規） | Sentry の窓口：`initErrorReport({ dsn, environment })`（3.3 の設定で起動し、`init` が成功したあとに `Sentry.setUser({ ip_address: '0.0.0.0' })` を呼び（`init` の前はスコープをネイティブ側へ写す仕組みがまだない見込み。ネイティブのクラッシュに効くかは 3.7 で確かめ、結果と順の根拠をレビュー記録に残す）、起動できたら真を返す。`dsn` が空なら起動せず偽。`setUser` が例外を投げても起動は真のまま（`beforeSend` が付けるので JS のイベントは守られる）。起動しないとき（`dsn` が空・空白だけ、`init` が例外を投げた）は `setUser` を呼ばない（自分で決めた））、`reportError(name, err, extra)`（`toSendableError` で作り直し、`captureException(err, { tags: { 'log.name': name }, extra })` で1回の送信だけにタグと伏せた追加の情報を付ける。スコープ（`setTag`・`setExtra`）は使わない。後の別のイベントやネイティブのクラッシュに残さないため）、`reportMessage(name, extra)`（`captureMessage(name, { level: 'error', tags, extra })`。`logger.error` なので失敗として扱われるよう `error` のレベルにする）、`addLogBreadcrumb(level, name, data)`（`filterBreadcrumb` で伏せてから `addBreadcrumb` に分類 `log`・`level`（`info`／`warning`）・`message: name`・`data`）。どれも例外を投げない |
| `src/lib/error-report-start.ts`（新規） | 環境を決めて Sentry を起動し、`logger` に送り先を登録する：`errorReportEnvironmentOf({ isExpoGo, isDev })`（純粋関数、3.2）と `startErrorReport({ dsn, isExpoGo, isDev })`（環境を決めて `initErrorReport` を呼び、起動できたら `setLogReporter` で `error-report.ts` の関数を登録する）。読み込んだだけでは何もしない |
| `src/lib/error-report-init.ts`（新規） | 起動の1行だけ：環境変数（`process.env.EXPO_PUBLIC_SENTRY_DSN`）・Expo Go か（`expo` の `isRunningInExpoGo()`）・`__DEV__` を読み、`startErrorReport` を1回呼ぶ（モジュールは1回しか評価されない） |
| `src/lib/logger.ts`（変更） | `setLogReporter(reporter \| null)` を足す。`error` で送り先の `error`／`message`、`info`・`warn` で `breadcrumb` を呼ぶ。渡す要約は今の `mask` を通したもの。端末のログの出力は変えない。Sentry・React・React Native を import しない |

- 依存の向き：`error-report-init.ts` → `error-report-start.ts` → `error-report.ts` → `error-report-scrub.ts`、`error-report-start.ts` → `logger.ts`。`logger.ts` は `error-report*` を import しない。`error-report.ts` は `logger` を import しない（Sentry の失敗のログを出すと、`logger` → Sentry → `logger` の繰り返しになりうるため）
- 送る処理（`error-report.ts` の関数と、`logger` の中の送り先の呼び出し）の失敗は、記録も伝播もしない。logging.md の規則3の例外として、logging.md に明記する（3.6）
- `error-report-init.ts` は `__DEV__` と `expo` を読むため受け口に近いが、どの機能にも属さない起動時の初期化なので `src/lib/` に置く（architecture.md の「どの機能にも属さない起動時の初期化は `src/lib/` の部品に置く」）
- 環境変数を読む1行（`error-report-init.ts`）と、環境を決めて起動する処理（`error-report-start.ts`）をファイルで分けるのは、次の2つのため
  - テストで環境変数を差し替えずに起動の決まりを確かめる（Expo の Babel 変換が `process.env.EXPO_PUBLIC_*` を変換時に値へ置き換えうるため、テストの中で `process.env` を変えても効かないことがある）
  - Jest の準備で環境変数 `EXPO_PUBLIC_SENTRY_DSN` を消し、`.env.local` やシェルに DSN があってもなくても、どの端末でも Sentry が起動しない状態でテストを走らせる（下記「テスト」）。アプリのモジュール（`error-report-init.ts`）は差し替えない（testing.md「アプリ内のロジックは差し替えない」）

#### 画面ルート（`src/app/`）
- `src/app/_layout.tsx`：先頭に `import '@/lib/error-report-init';` を1行足す。処理は書かない（import だけ）
  - Sentry は最初の描画より前に起動したいため、部品の描画（`useEffect`）では遅い。architecture.md に例外として明記する（3.6）

#### テスト
- `tests/setup/error-report-mocks.js`（新規）：`@sentry/react-native` を、呼ばれた引数を記録するだけの偽物に差し替える（外部へ送るライブラリなので境界。testing.md）。`jest.config.js` の `setupFiles` に足す
  - 偽物が持つもの：`init`・`captureException`・`captureMessage`・`addBreadcrumb`・`breadcrumbsIntegration`（受け取った設定を持つ印を返す）・`setUser`（位置の推定を止める値を確かめるため）・`setTag`・`setExtra`（呼ばれないことを確かめるため。U7-3・U7-7。偽物にないと、呼んだときの例外を送る処理が飲み込み、確かめが空振りする）
  - 偽物は `beforeSend`・`beforeBreadcrumb` を呼ばない。テストでは `init` に渡された関数を取り出して呼ぶ
  - 同じファイルで `process.env.EXPO_PUBLIC_SENTRY_DSN` を消す（環境変数は OS から来る値なので境界。`_layout.tsx` を描く既存のテストで、端末の環境によって Sentry が起動したりしなかったりしないようにする）
  - Babel の変換が変換時に環境変数を値へ置き換えるなら、この消し方は効かない。手順1で「Jest で `error-report-init.ts` を読み込んでも `init` が呼ばれない」ことを、DSN を設定したシェルで `--no-cache` を付けて確かめる（変換のキャッシュが環境変数の変化を見ないことがあるため。効かないときは作業を止めて相談する）
- 伏せる関数・作り直す関数は本物を通す（偽物にしない）
- `error-report.ts` と `logger.ts` は「起動したか」「送り先」をモジュールに持つ。テストごとに、`jest.isolateModules` で読み直す（`error-report.ts`）か、`setLogReporter(null)` で戻す（`logger.ts`）。テストのためだけの関数は作らない

### 3.5 ログ
- 新しいログは出さない。`error-report.ts` は失敗してもログを出さない（3.4）
- 起動したかどうかは Sentry の画面に届くかで確かめる（3.7）

### 3.6 ドキュメントの更新
- `docs/requirement.md` の非機能要件：
  - 今：「データは端末内にのみ保存し、外部サーバーへ送信しない（睡眠データは健康情報のため）」
  - 改め：「睡眠データは端末内にのみ保存し、外部サーバーへ送信しない（健康情報のため）。不具合の調査のため、エラーが起きたときだけ、エラー情報（エラーの種類・発生場所・睡眠データを伏せた文言、エラーの前の処理の記録（処理の名前と件数などの要約）、端末とアプリの情報（機種・OS・言語・タイムゾーン・アプリの版など。端末名は除く）、エラーと処理の記録の時刻）をエラー監視サービス（Sentry）へ送る」
- `CLAUDE.md`：
  - 技術スタックに「エラー監視：Sentry（`@sentry/react-native`）。呼ぶのは `src/lib/error-report.ts` だけ」を足す
  - 「外部サービス連携（要対応）」の Sentry の項目のうち「SDK の組み込み」を済みにする。MCP サーバーの接続は人間の作業として残し、接続が済んだら項目ごと消す
- `.claude/rules/logging.md`：
  - 「`logger.error` はエラー監視（Sentry）へも送り、`info`・`warn` はパンくずとして足す。睡眠データを渡さない決まりは、Sentry へ送る値にもそのまま効く」を足す
  - 規則3の例外：「エラー監視へ送る処理（`src/lib/error-report.ts`、送る前に伏せる `src/lib/error-report-scrub.ts`、`logger` の中の送り先の呼び出し）の失敗は、記録も伝播もしない。伏せる処理は失敗したら伏せる側（`[omitted]`・`fallbackName` のエラー）に倒す。送る処理がアプリの動作に関係せず、ログを出すと送信が繰り返しうるため」を足す
- `.claude/rules/testing.md`：「骨抜き禁止」の境界に「外部へ送るライブラリ（例：エラー監視の `@sentry/react-native`）。Jest では呼ばれた引数を記録するだけの偽物に差し替えてよい。送る前に伏せる処理は本物を通し、届くことは実機で確かめる」を足す（02 で victory-native を足したのと同じ扱い）
- `.claude/rules/architecture.md`：「`_layout.tsx` は描画するだけ」の例外として、「最初の描画より前に動かす必要がある起動の部品（例：エラー監視の起動 `@/lib/error-report-init`）は、副作用のための import 1行で読み込んでよい。処理は `src/lib/` の部品に書き、`_layout.tsx` には import だけを書く」を足す
- これらはアプリの機能に関わる要件・ルールの変更なので、この設計書と同じブランチでコミットする（chore に分けない）
- コードを書く前（実装順の手順0）に直す。コードが今の要件・ルールに反した状態を作らないため

### 3.7 実機で確かめること（ドキュメントにない・Jest で確かめられない）
この節そのものを確認の一覧とする。Expo Go で確かめる手順（わざとエラーを起こす方法など）だけ `tools/expo-go-preview/README.md` に書く。確かめた結果と残った課題は、この設計書の「レビュー記録」に TODO として1行ずつ残す。
- Expo Go（画面確認モード）で Sentry が起動し、JS のエラーが `expo-go` で届くか（ドキュメントに記載なし）
- 開発ビルド・リリースビルドで、未処理の例外・`logger.error`・ネイティブのクラッシュが届き、スタックが元のコードの位置で読めるか（ソースマップ）
- 届いたイベントに、睡眠の時刻・一覧のラベル・URL の起床日・端末名が入っていないか（パンくず・文言・追加の情報・端末の情報を Sentry の画面で目で見る）。特にネイティブのクラッシュ（`beforeSend` を通らない）に付くもの：ネイティブ側のパンくず、JS で足した `logger` のパンくず（伏せてあるか）、端末名、タグ・追加の情報が残っていないか。届いていたら 3.1 の判断に従う
- セッションが送られていないか（Sentry の Releases の画面にセッションの数が出ないか）
- Error でない値（文字列など）を `logger.error` に渡したとき、届いたイベントのエラーにスタックが付いていないか（Hermes で `stack` を消せているか。3.2）。Error を渡したとき、種類・文言・スタックが残っているか（`stack` の定義し直しが Hermes で例外にならず、`fallbackName` に倒れていないか）
- Sentry のプロジェクト設定で、サーバー側の守り（Security & Privacy の「Data Scrubber」と「Prevent Storing of IP Addresses」）が有効か。IP の設定をオンにしたあと、届いたイベントに `user.geo`（接続元 IP から出す国・都市）が付かないか。ネイティブのクラッシュ（`beforeSend` を通らない。起動時の `setUser` だけで守る）にも付かないか（開発ビルド・リリースビルドで確かめる）
- 描画中のエラー（`wrap` なし）が届くか
- DB の失敗（制約違反など。確かめるための一時的な変更で起こし、コミットしない）が届き、expo-sqlite のエラーの文言・追加の情報に睡眠の時刻が入っていないか（3.2 の事実を expo-sqlite で確かめる）
- Sentry のプロジェクト設定で、レート制限と Spike Protection が有効か（DSN はアプリの中に入り、抜き出せば偽のイベントを投げ込めるため。割り当て量を使い切られて本物のエラーが届かなくなるのを防ぐ）
- `SENTRY_AUTH_TOKEN` がない EAS Build が失敗しないか（失敗するなら `SENTRY_DISABLE_AUTO_UPLOAD=true` を足すか決める）
- 画面確認モード（`npm run preview:go`）で、偽物への差し替えが今までどおり効くか

## 4. テスト影響範囲
- `tests/unit/lib/logger.test.ts`（既存）：端末のログの出力は変えないので、そのまま通ること。送り先のテストは同じファイルに足す
- すべての既存テスト：`jest.config.js` の `setupFiles` に Sentry の偽物と DSN の環境変数を消す準備を足す。`_layout.tsx` を描くテスト（`tests/integration/app/`）でも Sentry は起動せず、送り先も登録されないので、結果は変わらない（`.env.local` の有無に関わらない）
- E2E（`tests/e2e/`）：フローは変わらない。EAS の development 環境に DSN を入れると、E2E の実行中に起きたエラーも `development` として届く。区別はしない（スコープ外）
- `metro.config.js` の変更：Jest は使わない。`npx expo export` で確かめる（7）
- 画面確認モード（`npm run preview:go`）：metro の設定を変えるので、差し替えが今までどおり効くことを `EXPO_GO_PREVIEW=1 npx expo export` で確かめる（7）

## 5. 新規テストケース
- 認可のテストはない（アカウントがなく、端末の中に本人のデータしかないため）

### 単体（`tests/unit/`）
- U1〜U4 は `tests/unit/lib/error-report-scrub.test.ts`
- U1 `scrubMessage`
  - U1-1 `params:` から後ろを `params: [omitted]` にする（Drizzle の「Failed query」の文言そのもの）
  - U1-2 ISO の日時・日付を `[date]` にする（文中・複数・行頭・行末）
  - U1-3 `/` 区切りの日付（`2026/11/25`・`2026/1/5`・`11/25`・`1/5`）と、時刻（`7:05`・`23:10`・`23:10:05`・`24:00`）を `[date]` にする。`123/456` のような3桁以上の `/` 区切りは伏せない（境界）
  - U1-4 10桁以上の数字を `[number]` にし、9桁以下は残す（境界：9桁・10桁）
  - U1-5 何も当たらない文言はそのまま（「Unknown Health Connect SDK status: 3」）
  - U1-6 空文字・文字列でない値はそのまま返す
  - U1-7 英語の月名の日付（曜日つき・年つき・日が先）、`/` 区切りの月日に続く4桁の年、日本語の日付・時刻・長さを `[date]` にする
  - U1-8 単語の一部の月名（`Decimal 5`・`Mayday 5`）、月名のない曜日（`Monday 5`）、前が数字の `123時` は伏せない（境界）
- U2 `toSendableError`
  - U2-1 Error の形のもの → `name`・`message`・`stack` だけを持つ新しい `Error`。元のエラーのほかの値（`params`・`query`・`at`）は持たない
  - U2-2 `instanceof Error` でないが `name`・`message` を持つオブジェクト（中に睡眠の時刻を持たせる）→ U2-1 と同じく写した値だけ。ほかの値は持たない
  - U2-3 `cause` を3段まで作り直して付け、4段目は付けない（境界：3段・4段）。`cause` が Error の形でなければ付けない
  - U2-4 文字列・数値・ただのオブジェクト（睡眠データ）・`null` → `fallbackName` を文言にした `Error`。中身を持たない
  - U2-5 `stack` の1行目（`Error: Failed query: ... params: 1764107400000`）と文言の続きの行は伏せ、スタックの行（`    at fn (index.bundle:12:34)`・`    at index.bundle:12:34`）はそのまま。場所が `/`・`.` を含まない `at 07:30:00`・`at 2026-11-25T23:10:00` の行は伏せる
  - U2-6 `name`・`message`・`stack`・`cause` のどれかを読むと例外を投げる値（getter・Proxy）→ 例外を投げず、`fallbackName` を文言にした `Error` を返す
  - U2-7 元のエラーが `stack` を持たない・Error でない値から作った → 返す `Error` は `stack` を持たない
- U3 `scrubEvent`
  - U3-1 `message`・すべての `exception.values[].value`・残したパンくずの `message` を伏せる。文字列でない `value` は `[omitted]`
  - U3-2 分類が `log` でないパンくず（`console`・`touch`・`navigation`・分類なし）を消す
  - U3-3 残したパンくずの `data` と `extra` の値：文字列は伏せ（ISO の日時を持つ文字列）、数値（U3-3a の大きな数値を除く）・真偽値・`null` は残し、オブジェクト・配列は `[omitted]`
  - U3-3a 数値の値：絶対値が `1e9` 以上（`1764107400000`・`1764107400`・`1000000000`・負の値・`Infinity`）は `[number]`、`999999999`・`3`・`NaN` は残す（境界：9桁・10桁）
  - U3-4 `extra.__serialized__` に睡眠データのオブジェクト（未処理の Promise の失敗で SDK が入れる形）を持つイベント → 中身が残らない
  - U3-5 `user`・`request`・`contexts.device.name` を消し、ほかの `contexts`（`device.model`・`os`）・タグは残す
  - U3-6 ない項目（`exception` なし・`breadcrumbs` なし・`extra` なし・`contexts` なし・`contexts.device` なし）でも例外を投げない
  - U3-7 伏せる途中で例外が起きた項目は `[omitted]` にする（`exception.values` の要素に、`value` を読むと例外を投げる getter を `Object.defineProperty` で付けて起こす）。ほかの項目は伏せた形で返る
  - U3-8 形の違う項目（`exception`・`contexts`・`contexts.device` がオブジェクトでない、`exception.values`・`breadcrumbs` が配列でない、`exception.values` の要素がオブジェクトでない。配列も「ふつうのオブジェクトでない」に入る）は `[omitted]`。`breadcrumbs` の要素がふつうのオブジェクトでなければ消す。値が `undefined` の `exception`・`breadcrumbs`・`contexts`・`extra`・パンくずの `data` はそのまま（`[omitted]` にしない）
- U4 `filterBreadcrumb`・`scrubValues`
  - U4-1 分類 `log` は残し、`console`・`touch`・`navigation`・`xhr`・分類なしは `null`
  - U4-2 残した `log` のパンくずの `message` と `data` の文字列（ISO の日時）は伏せ、数値（絶対値が `1e9` 以上は `[number]`。U3-3a と同じ）・真偽値・`null` は残し、オブジェクトは `[omitted]`
  - U4-3 `data` の値を読むと例外を投げる → その値は `[omitted]`、例外を投げない
- U5 `errorReportEnvironmentOf`（`tests/unit/lib/error-report-start.test.ts`）：Expo Go → `expo-go`（`isDev` に関わらず）、Expo Go でなく開発 → `development`、それ以外 → `production`
- U6 `logger` の送り先（`tests/unit/lib/logger.test.ts` に足す。送り先はテストで作る記録用の関数）
  - U6-1 `error` に `err`（Error）→ 送り先の `error` に `name`・その `err`・`err` 以外の `mask` を通した要約が渡る
  - U6-2 `error` に Error の形でない `err`（文字列・睡眠データのオブジェクト）→ 送り先の `error` に渡る（作り直しは `error-report.ts` 側。U7-3）
  - U6-3 `error` に `err` なし・`err: undefined`・`err: null` → 送り先の `message` に `name` と要約が渡る
  - U6-4 `info`・`warn` → 送り先の `breadcrumb` に `level`（`info`・`warn`）・`name`・要約が渡る。睡眠データのオブジェクトは `[omitted]`。`error`・`message` は呼ばれない
  - U6-5 送り先が例外を投げても、`logger` は例外を投げず、端末のログは出る
  - U6-6 送り先がない（`setLogReporter(null)`）ときは何も呼ばず、端末のログの出力（JSON）は今までと同じ
  - U6-7 要約を作る途中で例外が起きる（`fields` に、読むと例外を投げる getter を持つ値）→ `logger` は例外を投げず、送り先の `error` に `name`・`err`・要約 `{ logFailed: true }` が渡る
- U7 `error-report.ts`（`tests/unit/lib/error-report.test.ts`。Sentry は偽物。テストごとに `jest.isolateModules` で読み直す）
  - U7-1 `dsn` が空・未設定・空白だけなら `init` を呼ばず偽を返し、`reportError`・`reportMessage`・`addLogBreadcrumb` は何もしない。前後に空白のある `dsn` は空白を除いて `init` に渡す
  - U7-2 `dsn` があれば 3.3 の設定で `init` を呼び真を返す（`sendDefaultPii: false`、`environment`、`enableAutoSessionTracking: false`、`enableLogs: false`、ネイティブのパンくずの設定、tracing・replay のサンプル率を渡さない）。`integrations` の関数に既定の一覧を渡すと、`Breadcrumbs` が外れ、3.3 の設定の `breadcrumbsIntegration` が入る
  - U7-3 `reportError` は `captureException` に作り直したエラーを渡す（`params` を持つ Drizzle の形のエラーを渡し、届いたものに `params` がない）。2つ目の引数にタグ `log.name` と伏せた追加の情報が付く。偽物の `setTag`・`setExtra` は呼ばれない
  - U7-4 `init` に渡した `beforeSend`・`beforeBreadcrumb` が、`scrubEvent`・`filterBreadcrumb` と同じ結果を返す（`beforeSend` は、それに `user: { ip_address: '0.0.0.0' }` を足したもの）
  - U7-10 起動時に `setUser({ ip_address: '0.0.0.0' })` を1回呼ぶ。`beforeSend` は、`user` のないイベント・`user` に IP やほかの値を持つイベントのどちらでも、`user` を `{ ip_address: '0.0.0.0' }` にして返す。`setUser` が例外を投げても `initErrorReport` は真を返す
  - U7-5 `init` が例外を投げても、`initErrorReport` は例外を投げず偽を返し、以後の送る関数は何もしない
  - U7-6 起動後に `captureException` などが例外を投げても、送る関数は例外を投げない。`reportError` に、作り直す途中で例外が起きる値（U2-6）を渡しても例外を投げず、`fallbackName` の `Error` を送る
  - U7-7 `reportMessage` は `captureMessage` に文言 `name`・`level: 'error'`・タグ `log.name`・伏せた追加の情報を渡す。`setTag`・`setExtra` は呼ばれない
  - U7-9 `init` に渡した `beforeSend`・`beforeBreadcrumb` は、伏せる処理が例外を投げたとき（キーの一覧を取ると例外を投げる Proxy・`category` を読むと例外を投げるパンくず）、例外を投げず `null` を返す
  - U7-8 `addLogBreadcrumb` は `addBreadcrumb` に分類 `log`・`level`（`info` → `info`、`warn` → `warning`）・`message: name`・伏せた `data`（ISO の日時の文字列が `[date]`、エポックミリ秒の数値が `[number]`）を渡す。渡したパンくずを `init` に渡された `beforeBreadcrumb` に通すと残る（分類の付け忘れで `logger` のパンくずがすべて捨てられるのを防ぐ）

- U8 起動と送り先の登録（`tests/unit/lib/error-report-start.test.ts`。Sentry は偽物、`jest.isolateModules` で読み直す。DB も受け口層も通らないモジュールのつなぎなので単体に置く）
  - U8-1 `startErrorReport({ dsn: 'https://...', isExpoGo: false, isDev: true })` → `environment: 'development'` で `init` が1回呼ばれる。そのあと `logger.error` で偽の `captureException` が呼ばれ、`err` のない `logger.error` で偽の `captureMessage` が呼ばれ、`logger.info` で分類 `log` のパンくずが足され、それを `init` に渡された `beforeBreadcrumb` に通すと残る
  - U8-2 `dsn` が空 → `init` を呼ばず、`logger.error` で偽の `captureException` も呼ばれない（端末のログは出る）
  - U8-3 `isExpoGo: true` → `environment: 'expo-go'`
  - U8-4 起動できたあと2回目を呼ぶと、`init` は1回だけ。1回目が `dsn` 空で起動しなかったあと、2回目に `dsn` ありで呼ぶと起動する
  - U8-5 `init` が例外を投げる → `startErrorReport` は例外を投げず、送り先は登録されない（そのあと `logger.error` で `captureException` が呼ばれない。端末のログは出る）
- U9 Jest の準備（`tests/unit/lib/error-report-init.test.ts`）：`error-report-init.ts` を `jest.isolateModules` で読み込んでも `init` が呼ばれない（DSN の環境変数を消す準備が効いていること。手順1の確認をテストに残す）。DSN のない環境（CI など）では必ず通り何も守らないので、テストの説明にそう書く。DSN を設定したシェルで `--no-cache` を付けて走らせたときにだけ意味を持つ

### 中間（`tests/integration/`）
- I1 DB の失敗が、元のエラーのほかの値を写さずに送られる（`tests/integration/lib/error-report.test.ts`。対象は `error-report.ts` を本物の DB の失敗で通すこと）
  - 前提：テスト用 SQLite に本物のマイグレーションを当てる（既存の中間テストと同じ作り）。`startErrorReport` で DSN を設定して起動する
  - 操作：`sleep_sessions` に CHECK 制約（`end_at > start_at`）に違反する行（睡眠の時刻のエポックミリ秒を持つ）を、アプリと同じ同期の `.run()` で書き込む。投げられた SQLite のエラー（同期の呼び出しでは `DrizzleQueryError` で包まれない。3.2）を `logger.error('sleepRecord.sync', { requestId, err })` に渡す
  - 期待：偽の `captureException` に渡ったエラーは元と別の `Error` で、種類・文言を写し、元のほかの値（`code`）を持たない。`beforeSend` に通した文言が `CHECK constraint failed: sleep_sessions_end_after_start` を含む（伏せる処理が調べる手がかりを壊さない）。睡眠の時刻・日付が残らないことは、今の SQLite のエラーの文言に値が入らず空振りになるので確かめない（単体の T010・T020・T022・T063 で確かめる）
  - `DrizzleQueryError`（文言の `params:`・`params` を持つエラー）を伏せることは、単体の T010・T020・T022・T063 で確かめる

### E2E
- なし。Sentry へ届くことは Jest でも Maestro でも確かめられないため、3.7 で人間が Sentry の画面で確かめる

### テストの対象外
- Sentry のサーバーへ実際に届くこと・ソースマップ・ネイティブのクラッシュ・ネイティブ側のパンくず（3.7）
- `_layout.tsx` の import の1行と、`error-report-init.ts` が DSN を設定したときに起動すること（Jest では DSN を消しているため。起動の決まりは U8 で `startErrorReport` を直接呼んで確かめ、実機で届くかは 3.7）

## 6. 実装順
0. ドキュメントの更新（3.6）：requirement.md・CLAUDE.md・logging.md・architecture.md。設計書の plan 合格のコミットに含める
1. 設定：`@sentry/react-native` を入れる、`tests/setup/error-report-mocks.js`（Sentry の偽物と DSN の環境変数を消す準備）、`jest.config.js`、`.env.example`。既存テストがすべて通ること
2. 伏せる関数・作り直す関数（U1〜U4）：Red → Green
3. `logger` の送り先（U6）：Red → Green
4. Sentry の窓口（U7）：Red → Green
5. 起動と送り先の登録（U5・U8）：`error-report-start.ts` がない状態で Red → Green。そのあと U9 を書き（`error-report-init.ts` がない状態で Red）、`error-report-init.ts` と `_layout.tsx` の import を足して Green。既存テストがすべて通ること
6. DB の失敗の流れ（I1）：手順2〜5で部品ができているため、書いた時点で通る見込み。Red を確かめるため、先に I1 を書いて `toSendableError` の作り直しを一時的に外したときに落ちることを確かめてから戻す（testing.md「先に RED を確認する」）
7. `app.json`・`metro.config.js`（7 の `npx expo export` で確かめる）。T091 の Red の確かめ方に従い、`getSentryExpoConfig` への置き換え → 差し替えを直す前の書き出しで落ちることを確かめる → 差し替えを直す、の順
8. 3.7 の確認手順を `tools/expo-go-preview/README.md` に
9. 人間が Expo Go（画面確認モード）で、わざとエラーを起こして Sentry に届くか・中身に睡眠データがないかを確かめる（確かめるための一時的なボタンなどはコミットしない）
10. impl レビュー1ラウンド目の P2 の直し（U7-10（位置の推定を止める。実機の確認で分かったもの）、U1-7・U1-8・U2-5・U3-3a・U3-8・U7-1・U7-9 の追加分、T069・T071・T080 の確かめ方の直し）：テストリストの追加分を test レビューにかけてから、1件ずつ Red → Green

## 7. コミット前テスト実行
- `npm test`
- `npm run lint`
- `npx tsc --noEmit`
- `npx expo export --platform android`・`--platform ios`（metro の設定の変更を確かめる）
- T091 の2つの `npx expo export --source-maps`（画面確認モードの差し替えが残っていること・Sentry の `resolveRequest` が効いていること）
- `npx drizzle-kit generate` で差分が出ないこと（テーブルは変えない）

## 8. スコープ外
- 性能計測（tracing・profiling）・画面の録画・Sentry のログ機能・ユーザーの意見（feedback）・セッション（release health）
- アプリの中で送るのをやめる設定（同意の画面）。利用者が開発者本人だけのため
- Apple のプライバシーマニフェスト・ストアのプライバシーの申告（ストア公開をしないため）
- Expo の更新（EAS Update）のソースマップ送信（EAS Update を使っていないため）
- Sentry MCP サーバーの接続（人間の作業。接続後に CLAUDE.md の項目を消す）
- テーブルの変更（なし）
- 送る量の上限・間引き（Sentry の無料枠を超えそうになったら考える。同じエラーは Sentry 側で1つの課題にまとまる）
- E2E の実行中に起きたエラーを、手で使ったときのエラーと区別すること

## テストリスト
<!-- tdd スキル手順1で記入する。1項目に「種別（単体/中間/E2E）・前提・操作・期待結果・対応する新規テストケース」 -->

共通の値（テストの中で独自の値を作らず、これを使う）
- 睡眠の時刻（エポックミリ秒）：`1764107400000`（13桁）／ISO：`2026-11-25T23:10:00.000Z`／起床日：`2026-11-25`
- Drizzle の文言：`Failed query: insert into "sleep_sessions" ("id", "start_at", "end_at") values (?, ?, ?)\nparams: s1,1764107400000,1764107400000`
- 睡眠データのオブジェクト：`{ startAt: 1764107400000, endAt: 1764136200000, stages: [{ stage: 'deep' }] }`
- DSN：`https://public@o1.ingest.us.sentry.io/1`（テスト用の形だけの値）
- イベントを作る関数（呼ぶたびに新しいオブジェクトを返す。テストの中で同じものを使い回さない）
  - `eventWithDates()`：`message`・`exception.values` 2件の `value`・分類 `log` のパンくずの `message` に ISO の日時、分類 `console` のパンくず1件、`extra: { s: ISO, n: 3 }`、`user: { ip_address: '1.2.3.4' }`、`contexts: { device: { name: '太郎の iPhone', model: 'iPhone17,1' } }`、`level: 'error'`、`timestamp: 1`
  - `logBreadcrumb()`：`{ category: 'log', level: 'info', timestamp: 1, message: 'x 2026-11-25', data: { s: '23:10', n: 1, b: false, z: null, o: {} } }`

### 手順1 設定（回帰）
- T001 回帰（単体・中間）／前提：`@sentry/react-native` を入れ、`tests/setup/error-report-mocks.js` を `setupFiles` に足す／操作：`npm test`／期待：既存のテストがすべて通る（件数は手順1の前と同じ）／4 テスト影響範囲
- T002 回帰（静的解析）／前提：手順1の変更後（`npx expo install` が `app.json` の `plugins` に `@sentry/react-native` を自動で足していたら、手順1で設計書 3.4 の形に直したあと）／操作：`npx tsc --noEmit`・`npm run lint`／期待：エラーなし／7

### 手順2 伏せる関数・作り直す関数（単体）：`tests/unit/lib/error-report-scrub.test.ts`
- T010 単体／操作：`scrubMessage(Drizzle の文言)`／期待：`Failed query: insert into "sleep_sessions" ("id", "start_at", "end_at") values (?, ?, ?)\nparams: [omitted]`（`params:` の後ろが行をまたいでも全部消える）／U1-1
- T011 単体／操作：`scrubMessage('at 2026-11-25T23:10:00.000Z and 2026-11-26')`・`scrubMessage('a 2026-11-25T23:10:00+09:00 b 2026-11-25T23:10')`（期待 `'a [date] b [date]'`）、行頭 `'2026-11-25 failed'`、行末 `'failed on 2026-11-25'`／期待：それぞれ `at [date] and [date]`・`[date] failed`・`failed on [date]`／U1-2
- T012 単体／操作：`scrubMessage('a 2026/11/25 b 2026/1/5 c 11/25 d 1/5')`／期待：`'a [date] b [date] c [date] d [date]'`（年まで1つにまとめる）／U1-3
- T013 単体／操作：`scrubMessage('7:05 23:10 23:10:05 24:00')`／期待：`'[date] [date] [date] [date]'`（秒まで1つにまとめる。範囲を見ない）／U1-3
- T014 単体（境界）／操作：`scrubMessage('ids 123/456')`・`'a 12/345'`・`'line 123:45'`・`'v 12:345'`／期待：どれもそのまま（片側でも3桁以上の数字の一部は伏せない）。対照として `'a 12/34'` → `'a [date]'`、`'v 12:34'` → `'v [date]'`／U1-3
- T015 単体（境界）／操作：`scrubMessage('n=123456789 m=1234567890')`／期待：`n=123456789 m=[number]`（9桁は残し、10桁は伏せる）／U1-4
- T016 単体／操作：`scrubMessage('Unknown Health Connect SDK status: 3')`／期待：同じ文字列／U1-5
- T017 単体／操作：`scrubMessage('')`・`scrubMessage(undefined)`・`scrubMessage(42)`・`scrubMessage({ a: 1 })`／期待：渡した値そのもの（同じ参照）／U1-6
- T018 単体（手順10）／操作と期待（入力 → 返り値）：`'Wed Nov 25 2026 23:10:00 GMT+0900 (Japan Standard Time)'` → `'[date] [date] GMT+0900 (Japan Standard Time)'`／`'Wed, 25 Nov 2026 14:10:00 GMT'` → `'[date] [date] GMT'`／`'x Wed Nov 25 2026 y'` → `'x [date] y'`／`'Nov 25, 2026'` → `'[date]'`／`'on November 25'` → `'on [date]'`／`'Sept 5'` → `'[date]'`／`'Sep 5'` → `'[date]'`／`'Wednesday, November 25, 2026'` → `'[date]'`／`'Nov 25 2026'` → `'[date]'`／`'25 Nov 2026'` → `'[date]'`（曜日なし）／`'11/25/2026, 11:10:00 PM'` → `'[date], [date] PM'`／`'1/5/2026'` → `'[date]'`／U1-7
- T018a 単体（手順10）／操作：`scrubMessage('2026年11月25日 23時10分 7時間32分 11月25日 23時 7時 7時間 32分 a 123分 b 123時間')`／期待：`'[date] [date] [date] [date] [date] [date] [date] [date] a [date] b [date]'`（`時間`・`分` は桁数を問わない）／U1-7
- T019 単体（境界・手順10）／操作：`scrubMessage('Decimal 5')`・`'Mayday 5'`・`'Monday 5'`・`'nov 25'`（小文字始まり）・`'Nov 2026'`（日がない）・`'Nov 123'`・`'xMay 5'`・`'ErrorNov 25'`（月名の前に英字）・`'NOV 25'`（すべて大文字）・`'125 Nov 2026'`・`'a 123時'`・`'a 123月5日'`・`'a 11月123日'`／期待：どれもそのまま。`'x May 5'` → `'x [date]'`（対照）・`'Nov 25 20261'` → `'[date] 20261'`・`'25 Nov'` → `'[date]'`・`'11/25/20261'` → `'[date]/20261'`。`'26年11月25日'` → `'26年[date]'`・`'12026年11月25日'` → `'12026年[date]'`（年が4桁でなければ月日だけ）。対照として `'May 5'` → `'[date]'`、`'a 12時'` → `'a [date]'`／U1-8
- T020 単体／前提：`Error('boom')` の `stack` を固定の文字列 `'Error: boom\n    at fn (index.bundle:12:34)'` にし、`params: [1764107400000]`・`query: 'insert ...'`・`at: 1764107400000` を足す／操作：`toSendableError(err, 'x.y')`／期待：戻り値は `Error`、`name`・`message`・`stack` が元と同じ値、`r.name === 'Error'`、`Object.hasOwn(r, k)` が `params`・`query`・`at`・`cause` のどれも偽、元のオブジェクトとは別物／U2-1
- T021 単体／前提：`{ name: 'NativeError', message: 'failed', stack: 'NativeError: failed\n    at f (a.js:1:2)', startAt: 1764107400000 }`（`instanceof Error` でない）／操作：`toSendableError`／期待：`name`・`message`・`stack` が元と同じ `Error`、`r.name === 'NativeError'`、`Object.hasOwn(r, 'startAt')`・`Object.hasOwn(r, 'cause')` が偽／U2-2
- T022 単体（境界）／前提：各段に `params: [1764107400000]` と固定の `stack`（`'Error: eN\n    at fn (index.bundle:12:34)'`）を持たせたエラー。(a) 3段のつながり e0→e1→e2→e3、(b) 4段のつながり e0→e1→e2→e3→e4／操作：それぞれ `toSendableError(e0)`／期待：(a) `cause`・`cause.cause`・`cause.cause.cause` があり、各段は元と同じ `name`・`message`・`stack` を持ち、`params` を持たない。(b) `cause.cause.cause` まではあり、`cause.cause.cause.cause` は `undefined`／U2-3
- T023 単体／前提：`cause` が文字列 `'x'`・睡眠データのオブジェクト／操作：`toSendableError`／期待：`cause` を持たない／U2-3
- T023a 単体（境界）／前提：`cause` が自分自身を指すエラー（`e.cause = e`）／操作：`toSendableError(e)`／期待：例外を投げず、`cause.cause.cause` まではあり、`cause.cause.cause.cause` は `undefined`（上限で止まる）／U2-3
- T024 単体／操作：`toSendableError` に `'text'`・`42`・睡眠データのオブジェクト・`null`、`fallbackName: 'sleepRecord.sync'`／期待：`message` が `'sleepRecord.sync'` の `Error`、`r.cause` が `undefined`、`r.stack` が `undefined`、`Object.hasOwn(r, 'cause')`・`Object.hasOwn(r, 'stack')` が偽（`stack` を自分のキーとして持たない）／U2-4
- T024a 単体（境界）／操作：`toSendableError({ name: 'X', message: 1764107400000 }, 'x.y')`・`toSendableError({ name: 1, message: 'failed', startAt: 1764107400000 }, 'x.y')`（片方だけ文字列）／期待：どちらも `message` が `'x.y'` の `Error`、`stack`・`cause` は `undefined`、`Object.hasOwn(r, 'startAt')` が偽／U2-4
- T025 単体／前提：`stack` が `Error: Failed query: x\nparams: 1764107400000\n    at fn (index.bundle:12:34)\n    at index.bundle:12:34` のエラー／操作：`toSendableError`／期待：`stack` は `Error: Failed query: x\nparams: [omitted]\n    at fn (index.bundle:12:34)\n    at index.bundle:12:34`（スタックの行の `12:34` は残る）／U2-5
- T025a 単体／前提：`stack` が `'Error: x\n    at 2026-11-25T23:10\n    at fn (native)\n    at fn (index.bundle:12:34)'`／操作：`toSendableError`／期待：`stack` は `'Error: x\n    at [date]\n    at fn (native)\n    at fn (index.bundle:12:34)'`（`at ` で始まっても `:<行>:<列>` で終わらない行は伏せる側。`(native)` の行は伏せても当たるものがなくそのまま）／U2-5
- T025b 単体（手順10）／前提：`stack` が `'Error: x\n    at 07:30:00\n    at 2026-11-25T23:10:00\n    at fn (x:12:34)\n    at fn (index.bundle:12:34)\n    at /app/main.js:12:34\n    at anonymous (address at /app/index.bundle:12:34)\n    at http://localhost:8081/index.bundle?platform=ios:12:34'`／操作：`toSendableError`／期待：`stack` は `'Error: x\n    at [date]\n    at [date]\n    at fn (x:[date])\n    at fn (index.bundle:12:34)\n    at /app/main.js:12:34\n    at anonymous (address at /app/index.bundle:12:34)\n    at http://localhost:8081/index.bundle?platform=ios:12:34'`（場所が `/`・`.` を含まない行は、括弧の有無によらず伏せる側。スタックの行は `:<行>:<列>`（`12:34`。誤って伏せると `[date]` になる）を残す）。あわせて `stack` が `'Error: x\nat fn (index.bundle:12:34)'`（先頭に空白のない行）→ そのまま／U2-5
- T026 単体／前提：`name`・`message`・`stack`・`cause` のそれぞれ1つだけを、読むと例外を投げる getter にしたエラー（4通り）と、すべての読み取りで例外を投げる Proxy／操作：`toSendableError(v, 'x.y')`／期待：例外を投げず、`message` が `'x.y'` の `Error`。`r.stack`・`r.cause` は `undefined`（`cause` の getter だけが投げる場合も、先に読めた `stack` を写さない）／U2-6
- T027 単体／前提：`stack` を `undefined` にしたエラー、および `'text'`／操作：`toSendableError`／期待：戻り値の `stack` が `undefined`（送る処理の中を指すスタックを持たない）／U2-7
- T030 単体／前提：`message`・`exception.values` 2件の `value`・分類 `log` のパンくずの `message` に ISO の日時を持つイベント／操作：`scrubEvent`／期待：どれも `[date]` に置き換わる／U3-1
- T031 単体／前提：`exception.values[0].value`・`message`・分類 `log` のパンくずの `message` が、どれも `{ startAt: 1764107400000 }`（文字列でない）／操作：`scrubEvent`／期待：3つとも `'[omitted]'`／U3-1
- T032 単体／前提：分類 `console`・`touch`・`navigation`・分類なし・`log` のパンくず5件／操作：`scrubEvent`／期待：`log` の1件だけ残る／U3-2
- T033 単体／前提：`log` のパンくずの `data` と `extra` に `{ s: '2026-11-25T23:10:00.000Z', n: 3, b: true, z: null, o: { a: 1 }, arr: [1] }`／操作：`scrubEvent`／期待：`{ s: '[date]', n: 3, b: true, z: null, o: '[omitted]', arr: '[omitted]' }`／U3-3
- T033a 単体（境界・手順10）／操作：`scrubValues({ ms: 1764107400000, sec: 1764107400, b10: 1000000000, b9: 999999999, neg: -1764107400000, negB10: -1000000000, negB9: -999999999, inf: Infinity, negInf: -Infinity, n: 3, nan: NaN })`／期待：`toEqual({ ms: '[number]', sec: '[number]', b10: '[number]', b9: 999999999, neg: '[number]', negB10: '[number]', negB9: -999999999, inf: '[number]', negInf: '[number]', n: 3, nan: NaN })`（絶対値で判定する）。同じ値を `log` のパンくずの `data` と `extra` に入れて `scrubEvent` を通しても同じ結果／U3-3a
- T034 単体／前提：`extra.__serialized__` に睡眠データのオブジェクト／操作：`scrubEvent`／期待：`extra.__serialized__` が `'[omitted]'`、`1764107400000` が結果の `JSON.stringify` に出ない／U3-4
- T035 単体／前提：`user: { ip_address: '1.2.3.4' }`・`request: { url: 'x' }`・`contexts: { device: { name: '太郎の iPhone', model: 'iPhone17,1' }, os: { name: 'iOS' } }`・`tags: { 'log.name': 'a.b' }`／操作：`scrubEvent`／期待：`user`・`request`・`contexts.device.name` がない。`contexts.device.model`・`contexts.os`・`tags` は同じ値で残る／U3-5
- T036 単体／前提と期待（入力 → 返り値。どれも例外を投げない）：`{}` → `{}`／`{ contexts: {} }` → `{ contexts: {} }`／`{ contexts: { os: {} } }` → `{ contexts: { os: {} } }`／`{ exception: {} }` → `{ exception: {} }`／`{ exception: { values: [] } }` → 同じ／`{ exception: { values: [{ type: 'Error' }] } }`（`value` なし）→ 同じ（`value` を足さない）／`{ breadcrumbs: [] }` → 同じ／`{ breadcrumbs: [{ category: 'log', message: 'a' }] }`（`data` なし）→ 同じ／`{ breadcrumbs: [{ category: 'log', data: 'x' }] }`（`data` がオブジェクトでない）→ `data` が `'[omitted]'`／`data: null`・`data: [1764107400000]` → `'[omitted]'`／`{ extra: '2026-11-25T23:10:00.000Z' }`・`{ extra: [1764107400000] }`・`{ extra: null }` → `extra` が `'[omitted]'`／`{ breadcrumbs: [{ category: 'log', data: {} }] }`（`message` なし）→ 同じ（`message` を足さない）／U3-6
- T036a 単体（手順10）／前提と期待（入力 → 返り値。どれも例外を投げない）：`{ exception: 'x' }` → `{ exception: '[omitted]' }`／`{ exception: null }` → `{ exception: '[omitted]' }`／`{ exception: { values: { 0: { value: '2026-11-25T23:10:00.000Z' } } } }` → `{ exception: { values: '[omitted]' } }`／`{ exception: { values: ['2026-11-25T23:10:00.000Z', { value: '2026-11-25T23:10:00.000Z' }] } }` → `{ exception: { values: ['[omitted]', { value: '[date]' }] } }`／`{ breadcrumbs: { a: { category: 'console', message: '23:10' } } }` → `{ breadcrumbs: '[omitted]' }`／`{ contexts: 'x' }` → `{ contexts: '[omitted]' }`／`{ contexts: { device: 'x' } }` → `{ contexts: { device: '[omitted]' } }`／配列（ふつうのオブジェクトでない）：`{ exception: [] }` → `{ exception: '[omitted]' }`・`{ contexts: ['2026-11-25'] }` → `{ contexts: '[omitted]' }`・`{ contexts: { device: [] } }` → `{ contexts: { device: '[omitted]' } }`／パンくずの要素：`{ breadcrumbs: ['23:10', null, 1764107400000, [1], { category: 'log', message: 'a' }] }` → `{ breadcrumbs: [{ category: 'log', message: 'a' }] }`／`null`：`{ breadcrumbs: null }` → `{ breadcrumbs: '[omitted]' }`・`{ contexts: null }` → `{ contexts: '[omitted]' }`・`{ contexts: { device: null } }` → `{ contexts: { device: '[omitted]' } }`・`{ exception: { values: null } }` → `{ exception: { values: '[omitted]' } }`・`{ exception: { values: [null] } }` → `{ exception: { values: ['[omitted]'] } }`／`category` を読むと例外を投げるパンくずを含む `{ breadcrumbs: [それ, { category: 'log', message: 'a' }] }` → `{ breadcrumbs: '[omitted]' }`（項目単位）／`{ contexts: { device: Object.create(null) に name: 'x'・model: 'm' を足したもの } }` → `contexts.device` が `{ model: 'm' }` と `toEqual`（`name` が消え、`[omitted]` にならない）／`{ extra: new Date(1764107400000) }` → `{ extra: {} }`（自分のキーだけを写す。`1764107400000`・`2026` が結果の `JSON.stringify` に出ない）／U3-8
- T036b 単体（手順10）／操作：`scrubEvent({ exception: undefined, breadcrumbs: undefined, contexts: undefined, extra: undefined })`・`scrubEvent({ contexts: { device: undefined }, exception: { values: undefined } })`・`scrubEvent({ breadcrumbs: [{ category: 'log', data: undefined }] })`・`filterBreadcrumb({ category: 'log', data: undefined })`／期待：返り値の `exception`・`breadcrumbs`・`contexts`・`extra`・`contexts.device`・`exception.values`・パンくずの `data` は `undefined`（`[omitted]` にならない）／U3-8・3.3
- T037 単体／前提：`eventWithDates()` で作ったイベント `e` と、その `JSON.stringify` の写し／操作：`scrubEvent(e)`／期待：返り値は `e` と別のオブジェクトで、`e` の `JSON.stringify` は写しと同じ（受け取ったものを書き換えない）。返り値の `level`・`timestamp`、残した `log` のパンくずの `level`・`timestamp` は `e` と同じ。`scrubEvent(e)` を2回呼んだ結果は `toEqual` で等しい／3.3（純粋関数）
- T038 単体／前提：`exception.values` の1件目に、`value` を読むと例外を投げる getter（`Object.defineProperty`）。2件目は ISO の日時を持つ文字列。`message` も ISO の日時／操作：`scrubEvent`／期待：1件目の `value` が `[omitted]`、2件目と `message` は `[date]`、例外を投げない／U3-7
- T040 単体／操作：`filterBreadcrumb` に分類 `console`・`touch`・`navigation`・`xhr`・分類なし／期待：すべて `null`／U4-1
- T041 単体／操作：`filterBreadcrumb(logBreadcrumb())`／期待：`{ category: 'log', level: 'info', timestamp: 1, message: 'x [date]', data: { s: '[date]', n: 1, b: false, z: null, o: '[omitted]' } }`（`level`・`timestamp` も残る）。渡したものは書き換わらない／U4-2
- T041c 単体（手順10）／操作：`filterBreadcrumb({ category: 'log', data: { ms: 1764107400000, b9: 999999999 } })`／期待：`data` が `{ ms: '[number]', b9: 999999999 }`／U4-2
- T041a 単体／操作：`filterBreadcrumb({ category: 'log', message: { startAt: 1764107400000 } })`／期待：`message` が `'[omitted]'`（`scrubEvent` と同じ扱い）／U4-2
- T041b 単体／操作：`scrubValues({ a: undefined, n: 1, s: '23:10' })`。渡したオブジェクトの写しを取っておく／期待：返り値は `{ a: undefined, n: 1, s: '[date]' }` と `toEqual`（`a` に `[omitted]` を足さない）。渡したものは写しと同じ（書き換えない）／U4-2・3.3
- T042 単体／前提：`data` の1つの値が、読むと例外を投げる getter／操作：`filterBreadcrumb`・`scrubValues`／期待：例外を投げず、その値は `[omitted]`、ほかの値は伏せた形／U4-3

### 手順3 logger の送り先（単体）：`tests/unit/lib/logger.test.ts`（既存に足す）
前提（共通）：`setLogReporter` に記録用の送り先（`error`・`message`・`breadcrumb` を `jest.fn()`）を登録し、`afterEach` で `setLogReporter(null)` に戻す。console は既存のテストと同じく受け止める
- T050 単体／操作：`logger.error('a.b', { requestId: 'r1', count: 2, raw: 睡眠データのオブジェクト, err: new Error('boom') })`／期待：送り先の `error` が1回、引数 `('a.b', そのエラー（同じ参照）, { requestId: 'r1', count: 2, raw: '[omitted]' })`。`message`・`breadcrumb` は呼ばれない／U6-1
- T051 単体／操作：`logger.error('a.b', { err: 'text' })` と `logger.error('a.b', { err: 睡眠データのオブジェクト })`／期待：送り先の `error` に `'text'`・そのオブジェクトが渡る（作り直しはしない）。要約に `err` は入らない／U6-2
- T051a 単体（境界）／操作：`logger.error('a.b', { err: 0 })`・`{ err: '' }`・`{ err: false }`／期待：送り先の `error` が `('a.b', 0, {})`・`('a.b', '', {})`・`('a.b', false, {})`。`message` は呼ばれない（`undefined`・`null` 以外は偽の値でもエラーとして送る）／U6-2・U6-3
- T052 単体／操作：`logger.error('a.b', { opened: false })`・`logger.error('a.b', { err: undefined })`・`logger.error('a.b', { err: null })`／期待：送り先の `message` がそれぞれ `('a.b', { opened: false })`・`('a.b', {})`・`('a.b', {})`（`err` は要約に入らない）。`error` は呼ばれない／U6-3
- T053 単体／操作：`logger.info('a.b', { count: 1, raw: 睡眠データのオブジェクト })`・`logger.warn('a.b', { count: 1 })`／期待：送り先の `breadcrumb` が `('info', 'a.b', { count: 1, raw: '[omitted]' })`・`('warn', 'a.b', { count: 1 })`。`error`・`message` は呼ばれない／U6-4
- T054 単体／前提：送り先の3つの関数がすべて例外を投げる／操作：`logger.error`（`err` あり・なし）・`info`・`warn`／期待：どれも例外を投げない。`console.error`（`error`）・`console.info`・`console.warn` の引数を JSON として読むと `name: 'a.b'`（`err` ありは `err.message: 'boom'`）。送り先の `error`・`message`・`breadcrumb` がそれぞれ呼ばれている（例外を投げる経路を通った）／U6-5
- T055 単体（回帰）／前提：記録用の送り先を登録してから `setLogReporter(null)` で外す／操作：`logger.error`（`err` あり・なし）・`info`・`warn`／期待：外した送り先の `jest.fn()` はどれも呼ばれない。console の出力：`logger.error('a.b', { err: new Error('boom') })` → `console.error` の引数を JSON として読むと `name: 'a.b'`・`err.type: 'Error'`・`err.message: 'boom'`・`err.stack` が文字列。`logger.error('a.b', { count: 1 })` → `console.error` に `'{"name":"a.b","count":1}'`。`logger.info('a.b', { count: 1 })`・`logger.warn('a.b', { count: 1 })` → `console.info`・`console.warn` に同じ文字列（既存のテストもそのまま通る）／U6-6
- T056 単体／前提：`fields` に、読むと例外を投げる getter を持つキー `bad`／操作と期待（どれも例外を投げず、console には今までどおり `logFailed: true` の JSON）：
  - `err: new Error('boom')` もある `logger.error` → 送り先の `error` が `('a.b', そのエラー, { logFailed: true })`
  - `err` なしの `logger.error` → 送り先の `message` が `('a.b', { logFailed: true })`
  - `logger.info`・`logger.warn` → 送り先の `breadcrumb` が `('info', 'a.b', { logFailed: true })`・`('warn', 'a.b', { logFailed: true })`
  ／U6-7
- T057 単体／前提：`err` を読むと例外を投げる getter にした `fields`／操作：`logger.error('a.b', fields)`／期待：例外を投げず、送り先の `message` が `('a.b', { logFailed: true })`。`error` は呼ばれない／3.2（err を読めないとき）

### 手順4 Sentry の窓口（単体）：`tests/unit/lib/error-report.test.ts`
前提（共通）：`@sentry/react-native` は `tests/setup/error-report-mocks.js` の偽物。テストごとに `jest.isolateModules` で `error-report.ts` を読み直し、偽物の記録を消す
- T060 単体／操作：`initErrorReport({ dsn: '', environment: 'development' })`・`dsn: undefined`（「未設定」はこれで代表させる。型で `dsn` のキーは省けない）、そのあと `reportError`・`reportMessage`・`addLogBreadcrumb`／期待：戻り値は偽、偽物の `init`・`setUser`・`captureException`・`captureMessage`・`addBreadcrumb` は呼ばれない／U7-1
- T060a 単体（境界・手順10）／操作：`initErrorReport({ dsn: '  ', environment: 'development' })`・`dsn: '\n'`、そのあと `reportError`・`reportMessage`・`addLogBreadcrumb`／期待：戻り値は偽、`init`・`setUser`・`captureException`・`captureMessage`・`addBreadcrumb` は呼ばれない／U7-1
- T060b 単体（手順10）／操作：`initErrorReport({ dsn: '  ' + DSN + '\n', environment: 'development' })`／期待：戻り値は真、`init` の `dsn` が `DSN`（前後の空白を除いた値）／U7-1
- T061 単体／操作：`initErrorReport({ dsn: DSN, environment: 'development' })`／期待：戻り値は真。`init` が1回、引数に `dsn: DSN`・`environment: 'development'`・`sendDefaultPii: false`・`enableAutoSessionTracking: false`・`enableLogs: false`・`attachScreenshot: false`・`attachViewHierarchy: false`（明示して渡す）・`enableAutoBreadcrumbTracking: false`・`enableNetworkBreadcrumbs: false`・`enableNetworkEventBreadcrumbs: false`・`enableActivityLifecycleBreadcrumbs: false`・`enableAppLifecycleBreadcrumbs: false`・`enableSystemEventBreadcrumbs: false`・`enableAppComponentBreadcrumbs: false`。`tracesSampleRate`・`profilesSampleRate`・`replaysSessionSampleRate`・`replaysOnErrorSampleRate` のキーを持たない／U7-2
- T062 単体／前提：このテストの中で `initErrorReport({ dsn: DSN, environment: 'development' })` を呼び、偽物の `init` に渡された `integrations`（関数）を取り出す／操作：`[{ name: 'Breadcrumbs' }, { name: 'Dedupe' }]` を渡す／期待：偽物の `breadcrumbsIntegration` が `{ console: false, xhr: false, fetch: false, sentry: false }` で1回呼ばれ、返す一覧は `toEqual([{ name: 'Dedupe' }, その戻り値])`（`Breadcrumbs` を外し、ほかの部品を足さない）／U7-2
- T063 単体／前提：起動済み。`params`・`query` を持つ Drizzle の形のエラー（`name: 'DrizzleQueryError'`、文言は Drizzle の文言）／操作：`reportError('sleepRecord.sync', err, { requestId: 'r1', note: '2026-11-25' })`／期待：`captureException` が1回、1つ目の引数は元と別の `Error` で、`name` が `'DrizzleQueryError'`、`message` が元と同じ（伏せるのは `beforeSend`）、`params`・`query` を持たない。2つ目の引数が `{ tags: { 'log.name': 'sleepRecord.sync' }, extra: { requestId: 'r1', note: '[date]' } }`。偽物の `setTag`・`setExtra` は呼ばれない／U7-3
- T064 単体／前提：起動済み、`init` に渡された `beforeSend`・`beforeBreadcrumb`／操作：`beforeSend(eventWithDates(), {})`、`beforeBreadcrumb(logBreadcrumb())`、`beforeBreadcrumb({ category: 'console', message: 'x' })`／期待：`beforeSend` の結果は `exception.values[0].value === '[date]'`・`message === '[date]'`・パンくずは `log` の1件だけ・`user` が `{ ip_address: '0.0.0.0' }` と `toEqual`（`eventWithDates()` が持っていた `user` の値は残らない）・`contexts.device.name` がない。`scrubEvent(eventWithDates())`（別に作ったもの）に `user: { ip_address: '0.0.0.0' }` を足したものと `toEqual`（手順10で直した）。`beforeBreadcrumb` の結果は `filterBreadcrumb(logBreadcrumb())` と `toEqual`、`console` は `null`／U7-4
- T064b 単体（手順10）／前提：起動済み、`init` に渡された `beforeSend`／操作：`beforeSend({}, {})`・`beforeSend({ user: { ip_address: '1.2.3.4', id: 'u1' } }, {})`／期待：どちらも `user` が `{ ip_address: '0.0.0.0' }` と `toEqual`（ないときも付け、あるときは置き換える）。渡したイベントは書き換わらない（2つ目の `user` は `{ ip_address: '1.2.3.4', id: 'u1' }` のまま、1つ目は `user` を持たないまま）／U7-10
- T061a 単体（手順10）／操作：`initErrorReport({ dsn: DSN, environment: 'development' })`／期待：偽物の `setUser` が `{ ip_address: '0.0.0.0' }` で1回、`init` のあとに呼ばれる（`init`・`setUser` の呼ばれた順を `mock.invocationCallOrder` で比べる）／U7-10
- T061b 単体（手順10）／前提：偽物の `setUser` が例外を投げる／操作：`initErrorReport({ dsn: DSN, environment: 'development' })`、そのあと `init` に渡された `beforeSend` に `{ user: { ip_address: '1.2.3.4' } }` と `{}` を渡し、`reportError('a.b', new Error('boom'), {})` を呼ぶ／期待：例外を投げず戻り値は真。`beforeSend` の結果の `user` がどちらも `{ ip_address: '0.0.0.0' }`（`setUser` が失敗しても `beforeSend` が守る）。偽物の `setUser` が1回呼ばれている（例外を投げる経路を通った）。`captureException` が1回呼ばれる／U7-10
- T064a 単体（手順10）／前提：起動済み、`init` に渡された `beforeSend`・`beforeBreadcrumb`／操作：`beforeSend(ownKeys で例外を投げる Proxy, {})`・`beforeBreadcrumb(category を読むと例外を投げる getter を持つオブジェクト, {})`／期待：どちらも例外を投げず `null`。前提の確認として、同じ入力で `scrubEvent(proxy)`・`filterBreadcrumb(obj)` は例外を投げる（`null` が例外を受け止めた結果であることを示す。3.3）／U7-9
- T065 単体／前提：偽物の `init` が例外を投げる／操作：`initErrorReport({ dsn: DSN, ... })`、そのあと送る3つの関数／期待：例外を投げず偽を返す。`setUser`・`captureException`・`captureMessage`・`addBreadcrumb` は呼ばれない／U7-5
- T066 単体／前提：起動済み、偽物の `captureException`・`captureMessage`・`addBreadcrumb` が例外を投げる／操作：送る3つの関数／期待：どれも例外を投げない。偽物の3つがそれぞれ1回呼ばれている（例外を投げる経路を通った）／U7-6
- T067 単体／前提：起動済み、すべての読み取りで例外を投げる Proxy／操作：`reportError('x.y', proxy, {})`／期待：例外を投げず、`captureException` の1つ目の引数が `message` `'x.y'` の `Error` で、`stack`・`cause` は `undefined`／U7-6
- T068 単体／前提：起動済み／操作：`reportMessage('smartAlarm.processHandoff', { requestId: 'r1', opened: false, at: '23:10' })`／期待：`captureMessage` が `('smartAlarm.processHandoff', { level: 'error', tags: { 'log.name': 'smartAlarm.processHandoff' }, extra: { requestId: 'r1', opened: false, at: '[date]' } })`。`setTag`・`setExtra` は呼ばれない／U7-7
- T069 単体／前提：起動済み／操作：`addLogBreadcrumb('info', 'a.b', { count: 1, s: '2026-11-25T23:10:00.000Z', startAt: 1764107400000 })`・`addLogBreadcrumb('warn', 'a.b', {})`／期待：`addBreadcrumb` に `{ category: 'log', level: 'info', message: 'a.b', data: { count: 1, s: '[date]', startAt: '[number]' } }`・`{ category: 'log', level: 'warning', message: 'a.b', data: {} }`。それぞれを `init` に渡された `beforeBreadcrumb` に通すと、渡したものと `toEqual`（`null` にならず、伏せ済みなので変わらない）／U7-8

### 手順5 起動と送り先の登録（単体）：`tests/unit/lib/error-report-start.test.ts`
前提（共通）：Sentry は偽物。テストごとに `jest.isolateModules` で `error-report-start.ts`・`error-report.ts`・`logger.ts` を読み直す（送り先の登録・起動済みの状態を持ち越さない）
- T070 単体／操作：`errorReportEnvironmentOf` に `{ isExpoGo: true, isDev: true }`・`{ isExpoGo: true, isDev: false }`・`{ isExpoGo: false, isDev: true }`・`{ isExpoGo: false, isDev: false }`／期待：`expo-go`・`expo-go`・`development`・`production`／U5
- T071 単体／操作：`startErrorReport({ dsn: DSN, isExpoGo: false, isDev: true })`、そのあと同じモジュールの `logger.error('a.b', { err: new Error('boom') })`・`logger.info('a.b', { count: 1 })`・`logger.warn('a.b', { count: 2 })`・`logger.error('a.b', { opened: false })`（手順10で足した）／期待：`init` が1回（`environment: 'development'`）。`captureException` が1回（1つ目の引数は `logger.error` に渡したエラーと別物で `message` が `'boom'`、2つ目の引数は `{ tags: { 'log.name': 'a.b' }, extra: {} }` と `toEqual`（`err` が要約に入らない））。`addBreadcrumb` の引数が `{ category: 'log', level: 'info', message: 'a.b', data: { count: 1 } }`・`{ category: 'log', level: 'warning', message: 'a.b', data: { count: 2 } }` と `toEqual`、それぞれを `init` に渡された `beforeBreadcrumb` に通すと、渡したものと `toEqual`。`captureMessage` が `('a.b', { level: 'error', tags: { 'log.name': 'a.b' }, extra: { opened: false } })` で1回（送り先の `message` のつなぎ）／U8-1
- T072 単体／操作：`startErrorReport({ dsn: '', isExpoGo: false, isDev: true })`、そのあと `logger.error('a.b', { err: new Error('boom') })`／期待：`init`・`captureException` は呼ばれない。`console.error` の引数を JSON として読むと `name: 'a.b'`・`err.message: 'boom'`／U8-2
- T073 単体／操作：`startErrorReport({ dsn: DSN, isExpoGo: true, isDev: false })`／期待：`init` の `environment` が `'expo-go'`／U8-3
- T074 単体／操作：`startErrorReport({ dsn: DSN, ... })` を2回／期待：`init` は1回だけ／U8-4
- T075 単体／操作：`startErrorReport({ dsn: '', ... })` のあと `startErrorReport({ dsn: DSN, ... })`／期待：`init` が1回（2回目で起動）。そのあと `logger.error` で `captureException` が呼ばれる／U8-4
- T076 単体／前提：偽物の `init` が例外を投げる／操作：`startErrorReport({ dsn: DSN, ... })`、そのあと `logger.error('a.b', { err: new Error('boom') })`／期待：例外を投げない。`captureException` は呼ばれない。`console.error` の引数を JSON として読むと `name: 'a.b'`・`err.message: 'boom'`／U8-5
- T077 単体／前提：偽物の `init` が1回目だけ例外を投げる／操作：`startErrorReport({ dsn: DSN, ... })` を2回、そのあと `logger.error`／期待：`init` が2回呼ばれ（1回目に起動しなかったので2回目も試みる）、2回目で起動して `captureException` が呼ばれる／3.2（起動）・U8-4
- T078 単体：`tests/unit/lib/error-report-init.test.ts`／前提：`tests/setup/error-report-mocks.js` の準備（DSN の環境変数を消す）／操作：`jest.isolateModules` で `@/lib/error-report-init` を読み込む／期待：偽物の `init` が呼ばれない。テストの説明に「DSN のない環境では必ず通る。DSN を設定したシェルで `--no-cache` を付けて走らせたときに、変換時の環境変数の置き換えが起きていないことを確かめる」と書く／U9
- T079 確認手順（一度だけの手作業。残るテストではない）／前提：シェルで `EXPO_PUBLIC_SENTRY_DSN=<DSN>` を設定／操作：`npx jest --no-cache tests/unit/lib/error-report-init.test.ts`／期待：通る（通らなければ作業を止めて相談する。設計書 3.4）。結果は設計書の「レビュー記録」に1行残す／U9

### 手順6 DB の失敗の流れ（中間）：`tests/integration/lib/error-report.test.ts`
- T080 中間／前提：`createTestDb()`（本物のマイグレーション）。同じ `jest.isolateModules` の中で、偽の `@sentry/react-native`・`logger`・`error-report-start` を取り出し（登録した送り先と `logger.error` を同じモジュールにし、送り先を持ち越さない）、`startErrorReport({ dsn: DSN, isExpoGo: false, isDev: true })` で起動。`afterEach` で DB を消す／操作：Drizzle で `sleep_sessions` に `{ id: 's1', sourceId: 's1', startAt: 1764107400000, endAt: 1764107400000, wakeDate: '2026-11-25', asleepMinutes: 480, hasStages: 0 }`（ほかの制約は満たし、CHECK `end_at > start_at` にだけ違反）の行をアプリと同じ同期の `.run()` で書き込み、投げられたエラーを `logger.error('sleepRecord.sync', { requestId: 'r1', err })` に渡す／期待：
  - 投げられたエラーは SQLite のエラー（`code: 'SQLITE_CONSTRAINT_CHECK'` を持つ）で、文言に `CHECK constraint failed: sleep_sessions_end_after_start` を含む（前提の確認。同期の呼び出しでは `DrizzleQueryError` で包まれない。3.2）
  - `captureException` の1つ目の引数は元と別の `Error` で、`name` が `'SqliteError'`、文言は元と同じ、`Object.hasOwn(r, 'code')` が偽（元のエラーのほかの値を写さない。I1 が守るのはここ）。2つ目の引数は `{ tags: { 'log.name': 'sleepRecord.sync' }, extra: { requestId: 'r1' } }`
  - `{ exception: { values: [{ value: 送ったエラーの文言 }] } }` を `init` に渡された `beforeSend` に通した結果の文言が `CHECK constraint failed: sleep_sessions_end_after_start` を含む（伏せる処理が SQLite のエラーの文言を壊さず、調べる手がかりが残る）。睡眠の時刻・日付が出ないことは、今の SQLite のエラーの文言に値が入らず空振りになるので、ここでは確かめない（手順10で直した。impl レビュー1ラウンド目の指摘）
  - `DrizzleQueryError`（`params:` を含む文言・`params` を持つエラー）を伏せることは、単体の T010・T020・T022・T063 で確かめる
  - Red の確かめ方：`toSendableError` の作り直しを一時的に外して（元のエラーを返す）落ちることを確かめてから戻す（設計書 6 の手順6。落ちるのは2つ目の期待）
  ／I1

### 手順7 設定（回帰）
- T090 回帰／操作：`npx expo export --platform android`・`--platform ios`／期待：成功（`getSentryExpoConfig`・`app.json` のプラグイン）／7
- T091 回帰／前提：tree shaking を有効にする設定（`EXPO_UNSTABLE_TREE_SHAKING` など）を付けない。出力先 `dist/preview`・`dist/normal` を先に消す（前の実行の出力を混ぜない。`dist/` は `.gitignore` 済み）／操作：`EXPO_GO_PREVIEW=1 npx expo export --platform ios --source-maps --output-dir dist/preview` と、`npx expo export --platform ios --source-maps --output-dir dist/normal`／期待：どちらも成功する。それぞれの出力のソースマップ（`**/*.map`）の `sources` の各要素を、部分一致で照らし合わせて次を確かめる（`sources` は絶対パスで出ることがあり、`@sentry/*` は esm・cjs のどちらが選ばれるか決め打ちしないため、前方一致・完全一致・特定の build のパスにしない。バイトコードのバンドルにはパスが残らないので、ソースマップで見る。7・3.4。差し替えが Sentry の `resolveRequest` とつながっていること）
  - 画面確認モード：`tools/expo-go-preview/fake-alarm-scheduler.ts`・`tools/expo-go-preview/fake-healthkit.ts` が入っている。`node_modules/react-native-alarm-scheduler/`・`node_modules/@kingstinct/react-native-healthkit/` は入っていない
  - 通常（対照）：`node_modules/react-native-alarm-scheduler/`・`node_modules/@kingstinct/react-native-healthkit/` が入っている。`tools/expo-go-preview/` は入っていない（「入っていない」の確かめが空振りでないことを示す）
  - 両方：`node_modules/@sentry/core/build/` を含む要素がある（対照。サーバー専用部品を読み込む元の `@sentry/core` がバンドルにある）のに、`node_modules/@sentry/core/build/` と `/integrations/mcp-server/` の両方を含む要素はない（Sentry の `resolveRequest` が iOS で空にしている証拠）
  - 照合のしかた：`node -e` で出力先の `**/*.map` をすべて読み、`sources` を1つの一覧に集め、各条件の文字列を部分一致で含む要素の数を出す（ある＝1以上、ない＝0）。コミットするスクリプトにはしない
  - 前の `resolveRequest` に引数をすべて（4つ目の `oldMetroModuleName` も）渡すことは、`@sentry/core` の `mcp-server` が `moduleName` だけで判定に当たるため T091 では見分けられない。impl レビューでコードを見て確かめる（見る形：画面確認モードの差し替えの関数が、受け取った引数を `(...rest)` などで欠けずに前の `resolveRequest` へ渡し、前の `resolveRequest` がないときだけ `context.resolveRequest` を呼ぶ）
  - Red の確かめ方：手順7で先に `getSentryExpoConfig` だけに置き換え、画面確認モードの差し替えを直す前（`context.resolveRequest` だけを呼ぶ状態）で `EXPO_GO_PREVIEW=1` の書き出しをする。そこで `node_modules/@sentry/core/build/` と `/integrations/mcp-server/` の両方を含む要素が「ある」（＝この確かめが落ちる）ことを確かめてから差し替えを直す（空振りでないことを示す）
  - iOS だけで確かめ、Android・`fake-health-connect.ts` は見ない：画面確認モードの差し替えと Sentry の `resolveRequest` のつなぎ方は1つの関数で、OS によらないため（差し替えの一覧の残りも同じ関数を通る）
  - 根拠（`@sentry/react-native` 8.28.1 時点。版を上げたら見直す）：`dist/js/tools/metroconfig.js` の `getSentryExpoConfig` は、オプションによらず `withSentryExcludeServerOnlyResolver` を掛ける。これは `@sentry/core` から読み込まれる `/(mcp-server|integrations/(http|...)|...)/` に当たるモジュールを iOS・Android で空にし、前の `resolveRequest` を呼び継ぐ
- T092 回帰／操作：`npx drizzle-kit generate`／期待：差分なし／7
- T093 回帰（依存の向き）／操作：`grep -rln "@sentry/react-native" src` と `grep -n "error-report" src/lib/logger.ts`／期待：1つ目は `src/lib/error-report.ts` だけ。2つ目は何も出ない（`logger.ts` は `error-report*` を import しない）。あわせて `grep -nE "from '(react|react-native)'" src/lib/logger.ts` と `grep -n "import.*logger" src/lib/error-report.ts` が何も出ない／3.4

### 手順9 実機（人間。Jest・E2E の対象外）
- T100 実機（Expo Go）／操作：設計書 3.7 の一覧／期待：3.7 のとおり。結果はレビュー記録に TODO として残す／3.7

## レビュー記録
<!-- ai-review スキルが合格時に1行ずつ追記する（例：- 2026-11-18 plan 合格（1ラウンド）） -->
- 2026-12-01 plan 合格（4ラウンド、人間の判断。P0/P1：1/5 → 0/3 → 1/4 → 0/3、各ラウンドの P1・P2 は修正済み。手順0の要件・ルールの更新を同じコミットに含める）
- 2026-12-01 test 合格（3ラウンド、人間の判断。P0/P1：1/5 → 0/5 → 0/3、各ラウンドの P1・P2 は修正済み）
- TODO（済み）：T091 の「Sentry が空にする部品」は手順1でソースを確かめて書き足し（オプションなしでいつも効く `@sentry/core` のサーバー専用部品 `mcp-server`）、test レビューを再実行する
- 2026-12-01 test 合格（実装中の追加・変更分：T091・T080・I1。T091 は3回の再レビューのあと、I1 の直しを含めて P0・P1 0。P2 は反映済み）
- 2026-12-01 T100 実機（Expo Go・iPhone、Sentry MCP で確認）：未処理の例外（fatal）と logger.error（error）が environment `expo-go` で届いた。文言・extra・パンくずの日時と大きな数値は伏せてあった。パンくずは log だけ。端末名・IP・セッションは無し。スタックにはソースコードの前後の行（開発時に Metro から取る。コードだけ）と Expo の起動ごとの session_id（UUID）が付く → 許す
- 2026-12-01 Sentry MCP の接続・認証が済んだ（人間が `/mcp` で確認）ため、3.6 のとおり CLAUDE.md の「外部サービス連携（要対応）」の項目を消した
- 2026-12-01 impl 1ラウンド目：P0 0・P1 0・P2 15・要確認 2。人間の判断で P2 をすべて直す（3.2・3.3・3.4・3.7・5・6・テストリストの手順10）。要確認のうち logging.md 規則3の例外に `error-report-scrub.ts` を足す（人間の判断）。T078 が DSN のない環境で必ず通る点は test レビューで了承済みのため、そのまま
- 2026-12-01 test 合格（手順10の追加・変更分。3ラウンド、人間の判断。P0/P1：0/3 → 0/3 → 0/1、各ラウンドの P1・P2・要確認は修正済み。要確認は自分で決めて 3.2・3.3 に記載）
- 2026-12-01 test 合格（位置の直しの追加・変更分：T060・T060a・T061a・T061b・T064・T064b・T065。2ラウンド。P0/P1：1/2 → 0/0、P2 は反映済み）
- 2026-12-01 位置（geo）：プロジェクト設定「Prevent Storing of IP Addresses」をオンにしても `user.geo`（JP/Tokyo）が届いた（REACT-NATIVE-3・4）。一時的な変更で `user.ip_address: null` → 届いた、`'0.0.0.0'` → 届かない（REACT-NATIVE-5、`user` が null）を確かめ、`'0.0.0.0'` にする形を 3.2・3.3・3.4・U7-10 に足した（人間の判断は「null で上書き、効かなければ 0.0.0.0」）
- 2026-12-01 事実：`err` のない `logger.error`（`captureMessage`）は、SDK がスタックを付けるため、Sentry の課題の題名が一番上のアプリの関数名（`quietly$argument_0`）になる。文言は `message` に入る。睡眠データは入らないので許す
- 2026-12-01 T079：形だけの DSN（`https://public@o1.ingest.us.sentry.io/1`）を設定したシェルで `npx jest --no-cache tests/unit/lib/error-report-init.test.ts` を走らせ、通った（Babel の変換が環境変数を値に置き換えておらず、Jest の準備で DSN を消す仕組みが効いている）
- 2026-12-01 イベント・パンくずの時刻（`timestamp`）は送る（3.1・3.2 の人間の判断）。アラームの処理や起床後の同期の時刻は起床の時刻に近いが、睡眠データそのものではなく、調べるのに要るため受け入れる（impl 2ラウンド目の指摘を受けて理由を記録）
- 2026-12-01 impl 合格（2ラウンド、人間の判断。P0/P1：0/0 → 0/1。1ラウンド目の P2 15件は手順10ですべて直した。2ラウンド目の P1（T079 の記録）と、動きを変えない P2（中間テストの名前・時刻の理由の記録・3.7 にレート制限）は直した。残りの P2 は下の TODO）
- TODO（impl 2ラウンド目の P2）：伏せる処理の二重の守りを強めるか検討する（今のコードに漏れる経路はない）。(1) `scrubEvent` は消す項目の列挙なので、`logentry.message`・`logentry.params`・`exception.values[].type` にも伏せ方をかけるか、残すキーを列挙する方式に寄せる。(2) 伏せない書き方：`7h 32m`・`11pm`・`20261125`・`2026-1-5`・`25.11.2026`・全角数字（`２３時１０分`）・`Nov 25th`、`1e9` 未満の長さの数値。(3) スタックの中の `params:` の値が改行を含むと、2行目以降が残る（SDK はフレームの行だけを送るので実害は小さい）。(4) パンくずの `data` がオブジェクトでないときの `'[omitted]'`（文字列）を、ネイティブ側が安全に扱うか（消すか `{}` にする案）。(5) `error-report-init.ts` の起動の1行を try で包み、送らない側に倒す（今の `isRunningInExpoGo()` は例外を投げない）
- TODO（impl 2ラウンド目の P2・記録）：testing.md の「環境変数も境界」の行と、logging.md の例外の文言（「`[omitted]` など」）は 3.6 の文と少し違うが、意味は同じなのでそのまま。T078 は DSN のない環境では必ず通る（test レビューで了承済み。意味を持つのは T079 の手作業のときだけ）
- TODO：開発ビルド・リリースビルドで確かめる（ネイティブのクラッシュ・ネイティブのパンくず・端末名・ソースマップ・描画中のエラー・expo-sqlite の DB の失敗の文言・SENTRY_AUTH_TOKEN なしの EAS Build。3.7）

## 修正履歴
<!-- 既存機能の修正時に1行ずつ追記する（例：- 2026-12-01 ログイン失敗時のロック回数を5回に変更） -->
- 2026-12-01 実装中に、同期の DB 呼び出しでは Drizzle がエラーを DrizzleQueryError で包まないと分かったため、3.2 に事実を書き足し、I1・T080 を本物の SQLite のエラーで確かめる形に直した（伏せる処理は守りとして残す）。T091 の確かめる部品を、オプションなしでいつも効く `@sentry/core` の `mcp-server` に直した
- 2026-12-01 実機の確認（3.7）で、接続元 IP から Sentry のサーバーが出す位置（国・都市）が届くと分かったため、3.2 の表に「送らない（Sentry のプロジェクト設定で止める）」を足した（人間の判断）
- 2026-12-01 impl レビュー1ラウンド目の P2 を直すため、伏せ方（英語・日本語の日付、10桁以上の数値、スタックの行の判定、形の違う項目）、`beforeSend`・`beforeBreadcrumb` の失敗時は送らない、空白だけの DSN、Hermes の `stack` の扱い、3.7 の確認項目を足した。logging.md 規則3の例外に `error-report-scrub.ts` を足した
- 2026-12-01 実機の確認で、`user` がないと Sentry が接続元 IP から位置を推定すると分かったため、送るイベントと起動時のスコープの `user` を `{ ip_address: '0.0.0.0' }` にする形を足した（U7-10・T061a・T061b・T064b、T060・T060a・T064・T065 の期待を直した）
